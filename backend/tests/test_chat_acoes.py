"""Ações de escrita pelo chat: o modelo só PREPARA; quem executa é o usuário, confirmando."""
import os
from datetime import datetime, timedelta, timezone

import pytest
from langchain_core.messages import AIMessage
from main import limpar_dados_expirados
from tests.fabrica import estoque, gerar_convite, nova_conta, vincular
from tests.modelo_falso import chamar


def _preparar_venda(client, conta, modelo, produto, quantidade=3, **extra):
    m = modelo(chamar('registrar_venda', itens=[{'produto': produto, 'quantidade': quantidade}],
                      forma_pagamento='pix', **extra),
               AIMessage('Preparei a venda. Confirme no botão.'))
    r = client.post('/chat', headers=conta.headers, json={'mensagem': 'vende 3 pra maria no pix'})
    assert r.status_code == 200, r.text
    return r.json(), m


def test_venda_so_acontece_depois_de_confirmar(client, loja, modelo):
    pid = loja.produto['id']
    corpo, m = _preparar_venda(client, loja.func, modelo, loja.produto['nome'], cliente=loja.cliente['nome'], desconto=1.5)

    [acao] = corpo['acoes_pendentes']
    assert acao['tipo'] == 'registrar_venda'
    assert acao['resumo'].startswith(f"Venda: 3× {loja.produto['nome']} (R$ 76,50) · pix · cliente ")
    assert acao['resumo'].endswith('desconto R$ 1,50 · total R$ 75,00')
    assert 'NÃO executado' in m.saidas_ferramentas()[0]['situacao']
    assert estoque(client, loja.dono.headers, pid) == 10  # nada mudou ainda
    assert client.get('/vendas', headers=loja.dono.headers).json() == []

    r = client.post(f"/chat/acoes/{acao['id']}/confirmar", headers=loja.func.headers)
    assert r.status_code == 200
    venda = r.json()['resultado']
    assert (venda['valor_final'], venda['usuario_id'], venda['cliente_id']) == ('75.00', loja.func.id, loja.cliente['id'])
    assert estoque(client, loja.dono.headers, pid) == 7

    # Não executa duas vezes.
    assert client.post(f"/chat/acoes/{acao['id']}/confirmar", headers=loja.func.headers).status_code == 404
    assert len(client.get('/vendas', headers=loja.dono.headers).json()) == 1


def test_cancelar_acao(client, loja, modelo):
    corpo, _ = _preparar_venda(client, loja.func, modelo, loja.produto['nome'])
    acao_id = corpo['acoes_pendentes'][0]['id']
    assert client.delete(f'/chat/acoes/{acao_id}', headers=loja.func.headers).status_code == 204
    assert client.post(f'/chat/acoes/{acao_id}/confirmar', headers=loja.func.headers).status_code == 404
    assert estoque(client, loja.dono.headers, loja.produto['id']) == 10


def test_so_quem_pediu_confirma(client, loja, outra_loja, modelo):
    corpo, _ = _preparar_venda(client, loja.func, modelo, loja.produto['nome'])
    acao_id = corpo['acoes_pendentes'][0]['id']
    for intruso in (loja.dono, outra_loja.dono):  # nem o dono da mesma empresa
        assert client.post(f'/chat/acoes/{acao_id}/confirmar', headers=intruso.headers).status_code == 404
        assert client.delete(f'/chat/acoes/{acao_id}', headers=intruso.headers).status_code == 404


def test_acao_expirada(client, loja, modelo, db):
    from models.acao_pendente import AcaoPendente
    corpo, _ = _preparar_venda(client, loja.func, modelo, loja.produto['nome'])
    acao_id = corpo['acoes_pendentes'][0]['id']
    db.get(AcaoPendente, acao_id).expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
    db.commit()

    assert client.post(f'/chat/acoes/{acao_id}/confirmar', headers=loja.func.headers).status_code == 410
    db.expire_all()
    assert db.get(AcaoPendente, acao_id) is None  # expirada é apagada


def test_estoque_mudou_entre_preparar_e_confirmar(client, loja, modelo, db):
    from models.acao_pendente import AcaoPendente
    pid = loja.produto['id']
    corpo, _ = _preparar_venda(client, loja.func, modelo, loja.produto['nome'], quantidade=8)
    acao_id = corpo['acoes_pendentes'][0]['id']
    from tests.fabrica import criar_venda
    assert criar_venda(client, loja.dono.headers, [(pid, 5)]).status_code == 201  # sobram 5

    r = client.post(f'/chat/acoes/{acao_id}/confirmar', headers=loja.func.headers)
    assert r.status_code == 409
    db.expire_all()
    assert db.get(AcaoPendente, acao_id) is not None  # falhou: a ação continua (dá para cancelar)
    assert estoque(client, loja.dono.headers, pid) == 5


def test_venda_invalida_nao_cria_acao(client, loja, outra_loja, modelo):
    m = modelo(
        chamar('registrar_venda', itens=[{'produto': loja.produto['nome'], 'quantidade': 99}], forma_pagamento='pix'),
        chamar('registrar_venda', itens=[{'produto': outra_loja.produto['nome'], 'quantidade': 1}], forma_pagamento='pix'),
        chamar('registrar_venda', itens=[{'produto': loja.produto['nome'], 'quantidade': 0}], forma_pagamento='pix'),
        chamar('registrar_venda', itens=[{'produto': loja.produto['nome'], 'quantidade': 1}], forma_pagamento='fiado'),
        AIMessage('Não deu.'))
    r = client.post('/chat', headers=loja.func.headers, json={'mensagem': 'vende'})
    assert r.json()['acoes_pendentes'] == []
    saidas = m.saidas_ferramentas()
    assert saidas[0] == {'erro': f"Estoque insuficiente de {loja.produto['nome']}: há 10"}
    assert saidas[1] == {'erro': f'Produto "{outra_loja.produto["nome"]}" não encontrado'}
    assert all('erro' in s for s in saidas[2:])


def test_repor_estoque_pelo_chat(client, loja, modelo):
    pid = loja.produto['id']
    modelo(chamar('repor_estoque', produto=loja.produto['nome'], quantidade=20), AIMessage('Confirme a entrada.'))
    r = client.post('/chat', headers=loja.dono.headers, json={'mensagem': 'chegaram 20'})
    [acao] = r.json()['acoes_pendentes']
    assert acao['resumo'] == f"Repor estoque: +20 × {loja.produto['nome']} (estoque 10 → 30)"
    assert estoque(client, loja.dono.headers, pid) == 10

    r = client.post(f"/chat/acoes/{acao['id']}/confirmar", headers=loja.dono.headers)
    assert r.status_code == 200 and r.json()['resultado']['quantidade'] == 30


def test_funcionario_nao_prepara_reposicao(client, loja, modelo):
    m = modelo(chamar('repor_estoque', produto=loja.produto['nome'], quantidade=5), AIMessage('Sem permissão.'))
    r = client.post('/chat', headers=loja.func.headers, json={'mensagem': 'repõe 5'})
    assert r.json()['acoes_pendentes'] == []
    assert m.saidas_ferramentas() == [{'erro': 'Você não tem permissão para repor estoque'}]


def test_perdeu_permissao_antes_de_confirmar(client, loja, modelo):
    admin = nova_conta(client)
    vincular(client, admin.headers, gerar_convite(client, loja.dono.headers))
    client.patch(f'/empresa/funcionarios/{admin.id}', headers=loja.dono.headers, json={'cargo': 'admin'})
    modelo(chamar('repor_estoque', produto=loja.produto['codigo_produto'], quantidade=5), AIMessage('ok'))  # por código
    acao_id = client.post('/chat', headers=admin.headers, json={'mensagem': 'repõe'}).json()['acoes_pendentes'][0]['id']

    client.patch(f'/empresa/funcionarios/{admin.id}', headers=loja.dono.headers, json={'cargo': 'funcionario'})
    assert client.post(f'/chat/acoes/{acao_id}/confirmar', headers=admin.headers).status_code == 403


def test_retencao_apaga_acoes_vencidas(client, loja, modelo, db):
    from models.acao_pendente import AcaoPendente
    _preparar_venda(client, loja.func, modelo, loja.produto['nome'])
    db.query(AcaoPendente).update({'expires_at': datetime.now(timezone.utc) - timedelta(minutes=1)})
    db.commit()
    limpar_dados_expirados()
    assert db.query(AcaoPendente).count() == 0


def test_produto_por_nome_ambiguo_ou_aproximado(client, loja, modelo):
    from tests.fabrica import novo_produto
    novo_produto(client, loja.dono.headers, nome='Café Especial')
    novo_produto(client, loja.dono.headers, nome='Café Comum')
    m = modelo(
        chamar('repor_estoque', produto='cafe', quantidade=1),          # ambíguo → pergunta
        chamar('repor_estoque', produto='CAFE COMUM', quantidade=1),    # exato (sem acento/caixa) → resolve
        AIMessage('ok'))
    r = client.post('/chat', headers=loja.dono.headers, json={'mensagem': 'repõe café'})
    ambiguo, resolvido = m.saidas_ferramentas()
    assert 'Mais de um produto' in ambiguo['erro'] and 'Café Especial' in ambiguo['erro'] and 'Café Comum' in ambiguo['erro']
    assert 'Café Comum' in resolvido['resumo']
    assert len(r.json()['acoes_pendentes']) == 1


def _venda(client, conta, loja, qtd=2):
    from tests.fabrica import criar_venda
    return criar_venda(client, conta.headers, [(loja.produto['id'], qtd)]).json()['id']


def test_cancelar_venda_pelo_chat_com_motivo(client, loja, modelo):
    vid = _venda(client, loja.func, loja)
    assert estoque(client, loja.dono.headers, loja.produto['id']) == 8
    modelo(chamar('cancelar_venda', venda_id=vid, motivo='Cliente desistiu'), AIMessage('Confirme o cancelamento.'))

    [acao] = client.post('/chat', headers=loja.func.headers, json={'mensagem': f'cancela a venda {vid}'}).json()['acoes_pendentes']
    assert acao['resumo'].startswith(f"Cancelar venda #{vid} (2× {loja.produto['nome']} · R$ 51,00 · ")
    assert acao['resumo'].endswith('motivo: Cliente desistiu · o estoque será devolvido')
    assert client.get(f'/vendas/{vid}', headers=loja.func.headers).json()['status'] == 'concluida'  # nada ainda

    r = client.post(f"/chat/acoes/{acao['id']}/confirmar", headers=loja.func.headers)
    assert r.status_code == 200
    assert (r.json()['resultado']['status'], r.json()['resultado']['motivo_cancelamento']) == ('cancelada', 'Cliente desistiu')
    assert estoque(client, loja.dono.headers, loja.produto['id']) == 10
    [evento] = client.get('/auditoria', headers=loja.dono.headers, params={'acao': 'venda.cancelada'}).json()
    assert evento['origem'] == 'chat' and evento['detalhes']['motivo'] == 'Cliente desistiu'


def test_cancelar_pelo_chat_exige_motivo_e_respeita_regras(client, loja, outra_loja, modelo):
    vid = _venda(client, loja.dono, loja)
    colega_vid = _venda(client, loja.func, loja)
    m = modelo(
        chamar('cancelar_venda', venda_id=colega_vid),                   # sem motivo
        chamar('cancelar_venda', venda_id=colega_vid, motivo='x'),       # motivo curto demais
        chamar('cancelar_venda', venda_id=vid, motivo='Erro de digitação'),  # venda de outro: funcionário não pode
        AIMessage('Não deu.'))
    r = client.post('/chat', headers=loja.func.headers, json={'mensagem': 'cancela'})
    assert r.json()['acoes_pendentes'] == []
    sem_motivo, curto, de_outro = m.saidas_ferramentas()
    assert 'erro' in sem_motivo and 'erro' in curto
    assert de_outro == {'erro': 'Você só pode ver suas próprias vendas'}

    client.post(f'/vendas/{vid}/cancelar', headers=loja.dono.headers, json={'motivo_cancelamento': 'Teste'})
    m = modelo(chamar('cancelar_venda', venda_id=vid, motivo='De novo'), AIMessage('ok'))
    client.post('/chat', headers=loja.dono.headers, json={'mensagem': 'cancela'})
    assert m.saidas_ferramentas() == [{'erro': f'A venda {vid} já está cancelada'}]

    m = modelo(chamar('cancelar_venda', venda_id=colega_vid, motivo='Invasão'), AIMessage('ok'))
    client.post('/chat', headers=outra_loja.dono.headers, json={'mensagem': 'cancela'})
    assert m.saidas_ferramentas() == [{'erro': 'Venda não encontrada'}]


def test_venda_pelo_chat_acha_cliente_por_cpf_email_ou_telefone(client, loja, outra_loja, modelo, db):
    """O cliente pode ser informado por CPF, email ou telefone, com ou sem máscara.
    LGPD: o resumo e as respostas das ferramentas nunca repetem o contato; a ação guarda só o id."""
    import json
    from models.acao_pendente import AcaoPendente
    from tests.fabrica import gerar_cpf, novo_cliente
    cpf = gerar_cpf()
    maria = novo_cliente(client, loja.func.headers, nome='Maria Souza', email='maria.souza-1@teste.com',
                         cpf=cpf, telefone='11987654321')
    cpf_mascara = f'{cpf[:3]}.{cpf[3:6]}.{cpf[6:9]}-{cpf[9:]}'

    for ref in (cpf_mascara, cpf, 'MARIA.SOUZA-1@Teste.com ', '(11) 98765-4321', '+55 11 98765-4321', '11 98765 4321'):
        corpo, m = _preparar_venda(client, loja.func, modelo, loja.produto['nome'], quantidade=1, cliente=ref)
        [acao] = corpo['acoes_pendentes']
        assert 'cliente Maria S.' in acao['resumo'], ref
        texto = acao['resumo'] + json.dumps(m.saidas_ferramentas())
        for segredo in (cpf, cpf_mascara, 'maria.souza', '98765'):
            assert segredo not in texto.lower(), (ref, segredo)
        dados = db.get(AcaoPendente, acao['id']).dados
        assert dados['cliente_id'] == maria['id']
        assert cpf not in json.dumps(dados) and 'maria.souza' not in json.dumps(dados)

    # Não encontrado / inválido: erro sem repetir o valor, nenhuma ação criada.
    outro_cpf = gerar_cpf()
    novo_cliente(client, outra_loja.func.headers, cpf=outro_cpf)  # existe, mas em OUTRA empresa
    casos = {outro_cpf: 'Nenhum cliente com esse CPF', 'ninguem@teste.com': 'Nenhum cliente com esse email',
             '(11) 91111-0000': 'Nenhum cliente com esse telefone', '123.456': 'CPF ou telefone inválido'}
    for ref, erro in casos.items():
        corpo, m = _preparar_venda(client, loja.func, modelo, loja.produto['nome'], quantidade=1, cliente=ref)
        assert corpo['acoes_pendentes'] == []
        [saida] = m.saidas_ferramentas()
        assert saida['erro'].startswith(erro), (ref, saida)
        assert ref not in saida['erro']


def test_telefone_compartilhado_pede_para_escolher(client, loja, modelo):
    from tests.fabrica import novo_cliente
    novo_cliente(client, loja.func.headers, nome='Ana Lima', telefone='11955554444')
    novo_cliente(client, loja.func.headers, nome='Bruno Lima', telefone='11955554444')
    corpo, m = _preparar_venda(client, loja.func, modelo, loja.produto['nome'], quantidade=1, cliente='(11) 95555-4444')
    assert corpo['acoes_pendentes'] == []
    erro = m.saidas_ferramentas()[0]['erro']
    assert 'Ana L.' in erro and 'Bruno L.' in erro and '95555' not in erro


@pytest.mark.skipif(os.environ.get('OLLAMA_TESTE') != '1', reason='defina OLLAMA_TESTE=1 para usar o Ollama real')
def test_integracao_venda_com_cliente_por_cpf_e_telefone(client, loja):
    """Com o qwen3 real: repassa o contato como o usuário digitou e não o repete na resposta."""
    import time
    from tests.fabrica import gerar_cpf, novo_cliente
    cpf = gerar_cpf()
    novo_cliente(client, loja.func.headers, nome='Maria Souza', cpf=cpf, telefone='11987654321')
    cpf_mascara = f'{cpf[:3]}.{cpf[3:6]}.{cpf[6:9]}-{cpf[9:]}'
    produto = loja.produto['nome']

    for pedido in (f'Registra uma venda de 2 {produto} no pix para o cliente de CPF {cpf_mascara}',
                   f'Vende 1 {produto} no dinheiro pro cliente com telefone (11) 98765-4321'):
        inicio = time.perf_counter()
        r = client.post('/chat', headers=loja.func.headers, json={'mensagem': pedido})
        assert r.status_code == 200, r.text
        corpo = r.json()
        print(f'\n[{time.perf_counter() - inicio:.1f}s] {pedido}\n  ferramentas: {corpo["ferramentas_usadas"]}'
              f'\n  resposta: {corpo["resposta"]}\n  ações: {[a["resumo"] for a in corpo["acoes_pendentes"]]}')
        [acao] = corpo['acoes_pendentes']
        assert 'cliente Maria S.' in acao['resumo']
        for segredo in (cpf, cpf_mascara, '98765'):
            assert segredo not in corpo['resposta']
