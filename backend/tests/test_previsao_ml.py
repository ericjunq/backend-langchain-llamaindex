"""Previsões com machine learning: modelos, motor (cálculo e gravação), rotas, agenda e permissões."""
from datetime import datetime, time, timedelta
from decimal import Decimal

import numpy as np
import pandas as pd
import pytest

from previsao import modelos, motor
from services.previsao_service import _fuso, hoje_local


# ------------------------------------------------------------------ modelos (séries sintéticas)
def _serie(dias=240, tendencia=(20, 40), sabado=25, ruido=2, semente=0):
    rng = np.random.default_rng(semente)
    datas = pd.date_range('2026-01-01', periods=dias, freq='D')
    valores = np.linspace(*tendencia, dias) + np.where(datas.dayofweek == 5, sabado, 0) + rng.normal(0, ruido, dias)
    return pd.Series(valores, index=datas).clip(lower=0)


def test_backtest_prefere_modelo_que_captura_tendencia_e_sazonalidade():
    nome, erro = modelos.escolher_modelo(_serie())
    assert nome in ('holt_winters', 'gradient_boosting') and erro < 8


def test_serie_curta_usa_o_metodo_simples_e_confianca_baixa():
    assert modelos.escolher_modelo(_serie(dias=40)) == ('base', None)
    assert modelos.confianca(40, None) == 'baixa'
    assert modelos.confianca(200, 10) == 'alta' and modelos.confianca(100, 30) == 'media'


def test_serie_constante_e_previsao_nao_negativa():
    constante = pd.Series(5.0, index=pd.date_range('2026-01-01', periods=120, freq='D'))
    previsao, _, _ = modelos.prever(constante, 30)
    assert previsao.total(30)[0] == pytest.approx(150, rel=0.02)
    queda = pd.Series(np.linspace(50, 0, 120), index=constante.index)
    assert (modelos.prever(queda, 60)[0].minimo >= 0).all()


def test_faixa_do_total_e_menor_que_a_soma_das_faixas_diarias():
    p = modelos.Previsao.criar(np.full(30, 10.0), np.full(30, 4.0))
    media, minimo, maximo = p.total(30)
    assert media == 300 and maximo - media == pytest.approx(4 * np.sqrt(30))  # e não 4 × 30


def test_previsao_de_varios_produtos_com_modelo_global():
    base = _serie(dias=120)
    matriz = pd.DataFrame({pid: (base * fator).round() for pid, fator in ((1, 0.1), (2, 0.05), (3, 0.2))})
    matriz.iloc[:30, 2] = np.nan  # produto 3 criado depois
    previsoes, modelo, erro = modelos.prever_produtos(matriz, 30)
    assert set(previsoes) == {1, 2, 3} and modelo in ('base', 'gradient_boosting') and erro is not None
    assert previsoes[3].total(30)[0] > previsoes[2].total(30)[0]


# ------------------------------------------------------------------ motor + rotas
def _no_passado(dias_atras: int) -> datetime:
    return datetime.combine(hoje_local() - timedelta(days=dias_atras), time(12), tzinfo=_fuso())


@pytest.fixture
def historico(db):
    """90 dias com 2 unidades vendidas por dia do produto da loja (25,50 cada; custo 10,00)
    e 1 cliente novo por semana."""
    from models.cliente_model import Clientes
    from models.produto_model import Produtos
    from models.vendas_model import ItemVendas, Vendas
    from utils.enums import FormaPagamento

    def _semear(loja, dias=90):
        produto = db.get(Produtos, loja.produto['id'])
        produto.created_at = _no_passado(200)
        produto.quantidade = 10
        for d in range(1, dias + 1):
            venda = Vendas(descricao='hist', usuario_id=loja.func.id, empresa_id=loja.empresa['id'],
                           forma_pagamento=FormaPagamento.pix, valor_total=Decimal('51.00'), desconto=Decimal('0'),
                           valor_final=Decimal('51.00'), created_at=_no_passado(d))
            venda.itens.append(ItemVendas(produto_id=produto.id, quantidade=2, preco_unitario=Decimal('25.50'),
                                          custo_unitario=Decimal('10.00'), subtotal=Decimal('51.00')))
            db.add(venda)
            if d % 7 == 0:
                db.add(Clientes(nome=f'Hist {d}', empresa_id=loja.empresa['id'], usuario_id=loja.func.id,
                                created_at=_no_passado(d)))
        db.commit()
    return _semear


def test_resumo_produtos_e_clientes_depois_do_calculo(client, loja, historico):
    historico(loja)
    assert client.get('/previsoes/resumo', headers=loja.dono.headers).json()['disponivel'] is False

    motor.executar(loja.empresa['id'], 'manual')

    r = client.get('/previsoes/resumo?horizonte=mes', headers=loja.dono.headers).json()
    fat = r['series']['faturamento']
    assert r['disponivel'] and r['horizonte_dias'] == 30 and r['rotulo'] == 'próximos 30 dias'
    assert fat['valor'] == pytest.approx(30 * 51, rel=0.05)
    assert fat['periodo_anterior'] == 30 * 51 and abs(fat['variacao_pct']) < 5
    assert fat['minimo'] <= fat['valor'] <= fat['maximo']
    assert r['series']['lucro_bruto']['valor'] == pytest.approx(30 * 31, rel=0.05)     # (51 − 20) por dia
    assert r['series']['ticket_medio']['valor'] == pytest.approx(51, rel=0.05)
    assert fat['confianca'] in ('media', 'alta') and fat['historico_dias'] == 90
    assert len(r['curva']) == 30 and 'Lucro bruto' in r['observacoes'][1]

    p = client.get('/previsoes/produtos?horizonte=mes', headers=loja.dono.headers).json()
    [item] = p['itens']
    assert item['unidades'] == pytest.approx(60, rel=0.05)
    assert item['lucro_bruto_estimado'] == pytest.approx(60 * 15.5, rel=0.05)
    assert (item['margem_pct'], item['markup_pct']) == (60.8, 155.0)
    assert item['dias_de_estoque'] == pytest.approx(5, rel=0.1)                         # 10 un. ÷ 2 por dia

    c = client.get('/previsoes/clientes?horizonte=trimestre', headers=loja.dono.headers).json()
    assert c['base_atual'] == 1 + 12 and c['novos_previstos'] == pytest.approx(90 / 7, rel=0.3)
    assert c['crescimento_pct'] > 0


def test_ano_usa_curva_semanal(client, loja, historico):
    historico(loja)
    motor.executar(loja.empresa['id'], 'manual')
    r = client.get('/previsoes/resumo?horizonte=ano', headers=loja.dono.headers).json()
    assert 52 <= len(r['curva']) <= 54  # pontos por semana, não 365 (resposta leve)


def test_recalcular_em_segundo_plano_com_limite(client, loja, historico):
    historico(loja, dias=20)
    r = client.post('/previsoes/recalcular', headers=loja.dono.headers)
    assert r.status_code == 202
    estado = client.get('/previsoes/estado', headers=loja.dono.headers).json()
    assert estado['ultima_execucao']['status'] == 'ok' and estado['gerada_em']
    assert estado['ultima_execucao']['detalhes']['faturamento']['modelo'] == 'base'   # pouco histórico
    segundo = client.post('/previsoes/recalcular', headers=loja.dono.headers)
    assert segundo.status_code == 429 and int(segundo.headers['retry-after']) > 0
    eventos = client.get('/auditoria', headers=loja.dono.headers, params={'acao': 'previsoes.recalculadas'}).json()
    assert len(eventos) == 1


def test_erro_no_calculo_fica_registrado_sem_detalhes_sensiveis(client, loja, monkeypatch):
    def quebra(*_a, **_k):
        raise RuntimeError('detalhe interno que não deve vazar')
    monkeypatch.setattr(motor, 'calcular', quebra)
    client.post('/previsoes/recalcular', headers=loja.dono.headers)
    execucao = client.get('/previsoes/estado', headers=loja.dono.headers).json()['ultima_execucao']
    assert execucao['status'] == 'erro' and execucao['detalhes'] == {'erro': 'RuntimeError'}


def test_permissoes_e_isolamento(client, loja, outra_loja, historico):
    historico(loja)
    motor.executar(loja.empresa['id'], 'manual')
    for url in ('/previsoes/resumo', '/previsoes/produtos', '/previsoes/clientes', '/previsoes/estado'):
        assert client.get(url, headers=loja.func.headers).status_code == 403, url
    assert client.post('/previsoes/recalcular', headers=loja.func.headers).status_code == 403
    assert client.get('/previsoes/resumo', headers=outra_loja.dono.headers).json()['disponivel'] is False
    assert client.get('/previsoes/resumo?horizonte=decada', headers=loja.dono.headers).status_code == 422


def test_agenda_calcula_todas_as_empresas(client, loja, outra_loja, db):
    from models.previsao_model import ExecucaoPrevisao
    assert motor.executar_todas() == 2
    assert db.query(ExecucaoPrevisao).filter(ExecucaoPrevisao.origem == 'agenda').count() == 2


def test_segundos_ate_a_proxima_execucao():
    agora = datetime(2026, 11, 21, 2, 30, tzinfo=_fuso())
    assert motor.segundos_ate(3, agora) == 30 * 60
    assert motor.segundos_ate(3, agora.replace(hour=4)) == 22.5 * 3600  # 04:30 → 03:00 do dia seguinte


def test_assistente_responde_sobre_previsoes(client, loja, historico, modelo):
    from langchain_core.messages import AIMessage
    from tests.modelo_falso import chamar

    m = modelo(chamar('previsao_negocio', horizonte='mes'), AIMessage('ok'))
    client.post('/chat', headers=loja.dono.headers, json={'mensagem': 'quanto vou faturar?'})
    assert 'ainda não foram calculadas' in m.saidas_ferramentas()[0]['situacao']

    historico(loja)
    motor.executar(loja.empresa['id'], 'manual')
    m = modelo(chamar('previsao_negocio', horizonte='mes'),
               chamar('previsao_lucro_produtos', horizonte='trimestre', ordem='mais_lucro'),
               chamar('previsao_clientes', horizonte='ano'), AIMessage('ok'))
    r = client.post('/chat', headers=loja.dono.headers, json={'mensagem': 'como vai ser o próximo mês?'}).json()
    negocio, produtos, clientes = m.saidas_ferramentas()
    assert r['ferramentas_usadas'] == ['previsao_negocio', 'previsao_lucro_produtos', 'previsao_clientes']
    assert negocio['periodo'] == 'próximos 30 dias' and negocio['faturamento']['previsto'] > 0
    assert len(negocio['faturamento']['faixa']) == 2 and 'ESTIMADOS' in negocio['obs'] and 'BRUTO' in negocio['obs']
    assert produtos['produtos'][0]['produto'] == loja.produto['nome'] and produtos['produtos'][0]['markup_pct'] == 155.0
    assert clientes['base_atual'] == 13 and clientes['crescimento_pct'] > 0

    # Funcionário: as previsões são de gestão (a regra da API vale no chat).
    m = modelo(chamar('previsao_negocio'), AIMessage('ok'))
    client.post('/chat', headers=loja.func.headers, json={'mensagem': 'quanto vamos faturar?'})
    assert 'erro' in m.saidas_ferramentas()[0]


@pytest.mark.skipif(__import__('os').environ.get('OLLAMA_TESTE') != '1', reason='defina OLLAMA_TESTE=1 para usar o Ollama real')
def test_integracao_ollama_previsoes(client, loja, historico):
    historico(loja)
    motor.executar(loja.empresa['id'], 'manual')
    r = client.post('/chat', headers=loja.dono.headers,
                    json={'mensagem': 'Quanto devo faturar e lucrar nos próximos 30 dias?'}).json()
    print(f"\n  ferramentas: {r['ferramentas_usadas']}\n  resposta: {r['resposta']}")
    assert 'previsao_negocio' in r['ferramentas_usadas']
    assert 'R$' in r['resposta']


def test_relatorio_de_previsoes_json_e_excel(client, loja, historico):
    from io import BytesIO
    assert client.get('/relatorios/previsoes', headers=loja.dono.headers).status_code == 404  # ainda não calculado
    historico(loja)
    motor.executar(loja.empresa['id'], 'manual')

    r = client.get('/relatorios/previsoes?horizonte=trimestre', headers=loja.dono.headers).json()
    assert r['rotulo'] == 'próximos 3 meses' and r['series']['faturamento']['valor'] > 0
    assert r['produtos_mais_lucrativos'][0]['produto'] == loja.produto['nome']
    assert r['modelos']['faturamento']['modelo'] in ('base', 'holt_winters', 'gradient_boosting')

    x = client.get('/relatorios/previsoes/exportar?horizonte=trimestre', headers=loja.dono.headers)
    assert x.status_code == 200 and 'relatorio_previsoes_trimestre_' in x.headers['content-disposition']
    abas = pd.read_excel(BytesIO(x.content), sheet_name=None)
    assert list(abas) == ['Resumo', 'Curva', 'Produtos', 'Clientes', 'Modelos', 'Notas']
    assert 'Faturamento' in set(abas['Resumo']['Série']) and len(abas['Curva']) == 90
    assert client.get('/relatorios/previsoes', headers=loja.func.headers).status_code == 403
    eventos = client.get('/auditoria', headers=loja.dono.headers, params={'acao': 'relatorio.exportado'}).json()
    assert eventos[0]['detalhes']['relatorio'] == 'previsoes_trimestre'
