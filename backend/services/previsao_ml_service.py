"""Leitura das previsões prontas (tabela `previsoes`) para telas, relatórios e assistente.

Cada rota faz poucas consultas: as previsões já estão calculadas; aqui só se junta o que foi
previsto com o que aconteceu no período anterior equivalente (para comparar).
Valores em dinheiro são ESTIMATIVAS; "lucro" é lucro BRUTO (sem despesas da empresa).
"""
from datetime import datetime, time, timedelta, timezone
from typing import Optional
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from models.cliente_model import Clientes
from models.previsao_model import ExecucaoPrevisao, Previsao
from models.produto_model import Produtos
from models.usuario_model import Usuarios
from models.vendas_model import ItemVendas, Vendas
from previsao.modelos import confianca
from previsao.motor import HORIZONTES
from security.permissoes import GESTORES, exigir_cargo
from security.settings import settings
from services.previsao_service import hoje_local
from utils.enums import StatusVenda
import services.auditoria_service as auditoria

INTERVALO_MINIMO_RECALCULO = timedelta(minutes=10)
DIAS_REFERENCIA_LUCRO = 90
ROTULOS = {7: 'próximos 7 dias', 30: 'próximos 30 dias', 90: 'próximos 3 meses', 180: 'próximos 6 meses', 365: 'próximos 12 meses'}


def _dinheiro(v) -> float:
    return round(float(v or 0), 2)


def _variacao(previsto: float, anterior: float) -> Optional[float]:
    return round((previsto - anterior) / anterior * 100, 1) if anterior else None


def _janela_anterior(dias: int):
    """Os `dias` dias que acabaram ontem (para comparar com os próximos `dias` dias)."""
    fuso = ZoneInfo(settings.fuso_horario)
    hoje = hoje_local()
    return datetime.combine(hoje - timedelta(days=dias), time.min, tzinfo=fuso), datetime.combine(hoje, time.min, tzinfo=fuso)


def _execucao_mais_recente(db: Session, empresa_id: int) -> Optional[ExecucaoPrevisao]:
    return (db.query(ExecucaoPrevisao).filter(ExecucaoPrevisao.empresa_id == empresa_id)
            .order_by(ExecucaoPrevisao.iniciada_em.desc(), ExecucaoPrevisao.id.desc()).first())


# ------------------------------------------------------------------ estado e recálculo
def estado(db: Session, usuario: Usuarios) -> dict:
    exigir_cargo(usuario, *GESTORES)
    execucao = _execucao_mais_recente(db, usuario.empresa_id)
    gerada_em = db.query(func.max(Previsao.gerada_em)).filter(Previsao.empresa_id == usuario.empresa_id).scalar()
    return {
        'gerada_em': gerada_em,
        'ultima_execucao': None if execucao is None else {
            'id': execucao.id, 'origem': execucao.origem, 'status': execucao.status,
            'iniciada_em': execucao.iniciada_em, 'concluida_em': execucao.concluida_em, 'detalhes': execucao.detalhes,
        },
    }


def iniciar_recalculo(db: Session, usuario: Usuarios) -> int:
    """Cria a execução 'rodando' (o cálculo roda em segundo plano). Limite: 1 a cada 10 min."""
    exigir_cargo(usuario, *GESTORES)
    ultima = _execucao_mais_recente(db, usuario.empresa_id)
    agora = datetime.now(timezone.utc)
    if ultima:
        iniciada = ultima.iniciada_em if ultima.iniciada_em.tzinfo else ultima.iniciada_em.replace(tzinfo=timezone.utc)
        if ultima.status == 'rodando' and agora - iniciada < timedelta(minutes=30):
            raise HTTPException(status_code=409, detail='As previsões já estão sendo calculadas. Aguarde alguns instantes.')
        if agora - iniciada < INTERVALO_MINIMO_RECALCULO:
            espera = int((INTERVALO_MINIMO_RECALCULO - (agora - iniciada)).total_seconds()) + 1
            raise HTTPException(status_code=429, detail='As previsões foram calculadas há pouco. Tente de novo em alguns minutos.',
                                headers={'Retry-After': str(espera)})
    execucao = ExecucaoPrevisao(empresa_id=usuario.empresa_id, origem='manual', status='rodando')
    db.add(execucao)
    auditoria.registrar(db, 'previsoes.recalculadas', usuario=usuario, entidade='previsoes')
    db.commit()
    return execucao.id


# ------------------------------------------------------------------ resumo da empresa
def resumo(db: Session, usuario: Usuarios, horizonte: str) -> dict:
    exigir_cargo(usuario, *GESTORES)
    dias = HORIZONTES[horizonte]
    linhas = {p.serie: p for p in db.query(Previsao).filter(
        Previsao.empresa_id == usuario.empresa_id, Previsao.horizonte_dias == dias, Previsao.produto_id.is_(None))}
    if not linhas:
        return {'disponivel': False, 'horizonte': horizonte, 'horizonte_dias': dias}

    # O que aconteceu nos `dias` dias anteriores (para comparar): 2 consultas agregadas.
    de, ate = _janela_anterior(dias)
    filtros = [Vendas.empresa_id == usuario.empresa_id, Vendas.status == StatusVenda.concluida,
               Vendas.created_at >= de, Vendas.created_at < ate]
    fat_ant, vendas_ant = db.query(func.coalesce(func.sum(Vendas.valor_final), 0), func.count(Vendas.id)).filter(*filtros).one()
    lucro_ant = db.query(func.coalesce(func.sum(
        ItemVendas.subtotal - ItemVendas.subtotal * Vendas.desconto / func.nullif(Vendas.valor_total, 0)
        - ItemVendas.custo_unitario * ItemVendas.quantidade), 0)).join(Vendas, Vendas.id == ItemVendas.venda_id).filter(*filtros).scalar()
    clientes_ant = db.query(func.count(Clientes.id)).filter(
        Clientes.empresa_id == usuario.empresa_id, Clientes.created_at >= de, Clientes.created_at < ate).scalar()
    anteriores = {'faturamento': float(fat_ant), 'lucro_bruto': float(lucro_ant), 'vendas': float(vendas_ant),
                  'clientes_novos': float(clientes_ant)}

    series = {}
    for nome, p in linhas.items():
        valor = float(p.valor)
        series[nome] = {
            'valor': _dinheiro(valor), 'minimo': _dinheiro(p.minimo), 'maximo': _dinheiro(p.maximo),
            'periodo_anterior': _dinheiro(anteriores.get(nome)), 'variacao_pct': _variacao(valor, anteriores.get(nome, 0)),
            'modelo': p.modelo, 'erro_pct': None if p.erro_pct is None else float(p.erro_pct),
            'confianca': confianca(p.historico_dias, None if p.erro_pct is None else float(p.erro_pct)),
            'historico_dias': p.historico_dias,
        }
    fat, vendas = series.get('faturamento'), series.get('vendas')
    if fat and vendas:  # ticket médio = faturamento ÷ vendas (previsto e anterior)
        ticket = fat['valor'] / vendas['valor'] if vendas['valor'] else 0
        ticket_ant = anteriores['faturamento'] / anteriores['vendas'] if anteriores['vendas'] else 0
        series['ticket_medio'] = {'valor': _dinheiro(ticket), 'periodo_anterior': _dinheiro(ticket_ant),
                                  'variacao_pct': _variacao(ticket, ticket_ant), 'confianca': fat['confianca']}

    return {
        'disponivel': True, 'horizonte': horizonte, 'horizonte_dias': dias, 'rotulo': ROTULOS[dias],
        'gerada_em': next(iter(linhas.values())).gerada_em,
        'series': series,
        'curva': _curva(db, usuario.empresa_id, dias),
        'observacoes': ['Valores são estimativas com faixa provável de 80%.',
                        'Lucro bruto = vendas − custo das mercadorias (despesas como aluguel e salários não entram).'],
    }


def _curva(db: Session, empresa_id: int, dias: int) -> list:
    """Faturamento e lucro previstos dia a dia (até 90 dias) ou por semana (horizontes maiores)."""
    hoje = hoje_local()
    pontos = (db.query(Previsao.serie, Previsao.data, Previsao.valor, Previsao.minimo, Previsao.maximo)
              .filter(Previsao.empresa_id == empresa_id, Previsao.serie.in_(['faturamento', 'lucro_bruto']),
                      Previsao.data >= hoje, Previsao.data < hoje + timedelta(days=dias))
              .order_by(Previsao.data).all())
    por_data: dict = {}
    for serie, data, valor, minimo, maximo in pontos:
        chave = data if dias <= 90 else data - timedelta(days=data.weekday())  # agrupa por semana (segunda)
        ponto = por_data.setdefault(chave, {'data': chave, 'faturamento': 0.0, 'faturamento_min': 0.0,
                                            'faturamento_max': 0.0, 'lucro_bruto': 0.0})
        if serie == 'faturamento':
            ponto['faturamento'] += float(valor)
            ponto['faturamento_min'] += float(minimo)
            ponto['faturamento_max'] += float(maximo)
        else:
            ponto['lucro_bruto'] += float(valor)
    return [{k: (_dinheiro(v) if isinstance(v, float) else v) for k, v in p.items()} for p in por_data.values()]


# ------------------------------------------------------------------ por produto
def produtos(db: Session, usuario: Usuarios, horizonte: str, limite: int = 50, offset: int = 0) -> dict:
    """Unidades previstas por produto + faturamento e lucro estimados (pelo preço e lucro unitário
    praticados nos últimos 90 dias; sem vendas recentes, pelos preços do cadastro)."""
    exigir_cargo(usuario, *GESTORES)
    dias = HORIZONTES[horizonte]
    previsoes = (
        db.query(Previsao, Produtos.nome, Produtos.quantidade, Produtos.preco_venda, Produtos.preco_compra)
        .join(Produtos, Produtos.id == Previsao.produto_id)
        .filter(Previsao.empresa_id == usuario.empresa_id, Previsao.serie == 'unidades',
                Previsao.horizonte_dias == dias, Produtos.ativo.is_(True))
        .all()
    )
    if not previsoes:
        return {'disponivel': False, 'horizonte': horizonte, 'itens': []}

    de, ate = _janela_anterior(DIAS_REFERENCIA_LUCRO)
    recentes = {
        pid: (float(qtd), float(fat), float(custo)) for pid, qtd, fat, custo in
        db.query(ItemVendas.produto_id, func.sum(ItemVendas.quantidade),
                 func.sum(ItemVendas.subtotal - ItemVendas.subtotal * Vendas.desconto / func.nullif(Vendas.valor_total, 0)),
                 func.sum(ItemVendas.custo_unitario * ItemVendas.quantidade))
        .join(Vendas, Vendas.id == ItemVendas.venda_id)
        .filter(Vendas.empresa_id == usuario.empresa_id, Vendas.status == StatusVenda.concluida,
                Vendas.created_at >= de, Vendas.created_at < ate)
        .group_by(ItemVendas.produto_id).all()
    }

    itens = []
    for p, nome, estoque, preco_venda, preco_compra in previsoes:
        qtd, fat, custo = recentes.get(p.produto_id, (0.0, 0.0, 0.0))
        preco = fat / qtd if qtd else float(preco_venda)
        custo_unit = custo / qtd if qtd else float(preco_compra)
        unidades = float(p.valor)
        faturamento, lucro = unidades * preco, unidades * (preco - custo_unit)
        por_dia = unidades / dias
        erro = None if p.erro_pct is None else float(p.erro_pct)
        itens.append({
            'produto_id': p.produto_id, 'produto': nome, 'estoque': estoque,
            'unidades': round(unidades, 1), 'unidades_minimo': round(float(p.minimo), 1), 'unidades_maximo': round(float(p.maximo), 1),
            'faturamento_estimado': _dinheiro(faturamento), 'lucro_bruto_estimado': _dinheiro(lucro),
            'margem_pct': round((preco - custo_unit) / preco * 100, 1) if preco else None,
            'markup_pct': round((preco - custo_unit) / custo_unit * 100, 1) if custo_unit else None,
            'dias_de_estoque': round(estoque / por_dia, 1) if por_dia > 0 else None,
            'confianca': confianca(p.historico_dias, erro),
        })
    itens.sort(key=lambda i: (-i['lucro_bruto_estimado'], i['produto']))
    return {
        'disponivel': True, 'horizonte': horizonte, 'rotulo': ROTULOS[dias], 'total_produtos': len(itens),
        'lucro_bruto_estimado_total': _dinheiro(sum(i['lucro_bruto_estimado'] for i in itens)),
        'itens': itens[offset:offset + limite],
    }


# ------------------------------------------------------------------ clientes
def clientes(db: Session, usuario: Usuarios, horizonte: str) -> dict:
    """Crescimento da base: clientes novos previstos sobre a base atual (só contagens: LGPD)."""
    exigir_cargo(usuario, *GESTORES)
    dias = HORIZONTES[horizonte]
    p = db.query(Previsao).filter(Previsao.empresa_id == usuario.empresa_id, Previsao.serie == 'clientes_novos',
                                  Previsao.horizonte_dias == dias, Previsao.produto_id.is_(None)).first()
    if p is None:
        return {'disponivel': False, 'horizonte': horizonte}
    base = db.query(func.count(Clientes.id)).filter(Clientes.empresa_id == usuario.empresa_id, Clientes.status.is_(True)).scalar()
    de, ate = _janela_anterior(dias)
    anteriores = db.query(func.count(Clientes.id)).filter(
        Clientes.empresa_id == usuario.empresa_id, Clientes.created_at >= de, Clientes.created_at < ate).scalar()
    novos = float(p.valor)
    erro = None if p.erro_pct is None else float(p.erro_pct)
    return {
        'disponivel': True, 'horizonte': horizonte, 'rotulo': ROTULOS[dias],
        'base_atual': base,
        'novos_previstos': round(novos, 1), 'novos_minimo': round(float(p.minimo), 1), 'novos_maximo': round(float(p.maximo), 1),
        'novos_periodo_anterior': anteriores,
        'base_prevista': round(base + novos, 1),
        'crescimento_pct': round(novos / base * 100, 1) if base else None,
        'confianca': confianca(p.historico_dias, erro),
    }
