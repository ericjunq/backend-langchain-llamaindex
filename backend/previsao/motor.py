"""Calcula e guarda as previsões de uma empresa; agenda das 03:00 e "recalcular agora".

Fluxo: séries diárias → para cada série, backtest escolhe o modelo → previsão de 365 dias →
totais por horizonte (7/30/90/180/365) e curva diária → substitui as previsões antigas da
empresa numa transação só (quem lê nunca vê um conjunto pela metade).
"""
import logging
from datetime import date, datetime, timedelta, timezone
from typing import Optional

import numpy as np
from sqlalchemy import insert, text
from sqlalchemy.orm import Session

from database import LocalSession
from models.empresa_model import Empresa
from models.previsao_model import ExecucaoPrevisao, Previsao
from previsao import modelos, series
from services.previsao_service import hoje_local

log = logging.getLogger('previsoes')

HORIZONTES = {'semana': 7, 'mes': 30, 'trimestre': 90, 'semestre': 180, 'ano': 365}
DIAS_PREVISTOS = max(HORIZONTES.values())
SERIES_EMPRESA = ('faturamento', 'lucro_bruto', 'vendas', 'clientes_novos')
CHAVE_TRAVA_AGENDA = 7_270_002


def _dinheiro(valor: float) -> float:
    return round(float(valor), 2)


def calcular(db: Session, empresa_id: int, hoje: Optional[date] = None) -> dict:
    """Calcula tudo e deixa as linhas novas na sessão (sem commit). Devolve os detalhes por série."""
    hoje = hoje or hoje_local()
    dados = series.carregar(db, empresa_id, hoje)
    linhas, detalhes = [], {}

    def total_por_horizonte(serie, previsao, modelo, erro, historico, produto_id=None):
        for dias in HORIZONTES.values():
            media, minimo, maximo = previsao.total(dias)
            linhas.append(dict(serie=serie, produto_id=produto_id, horizonte_dias=dias, data=None,
                               valor=_dinheiro(media), minimo=_dinheiro(minimo), maximo=_dinheiro(maximo),
                               modelo=modelo, erro_pct=erro, historico_dias=historico))

    for nome in SERIES_EMPRESA:
        y = dados.series.get(nome)
        if y is None or y.empty:
            previsao = modelos.Previsao.criar(np.zeros(DIAS_PREVISTOS), np.zeros(DIAS_PREVISTOS))
            modelo, erro, historico = 'sem_dados', None, 0
        else:
            previsao, modelo, erro = modelos.prever(y, DIAS_PREVISTOS)
            historico = len(y)
        detalhes[nome] = {'modelo': modelo, 'erro_pct': erro, 'historico_dias': historico}
        total_por_horizonte(nome, previsao, modelo, erro, historico)
        for i in range(DIAS_PREVISTOS):  # curva diária (gráficos)
            linhas.append(dict(serie=nome, produto_id=None, horizonte_dias=None, data=hoje + timedelta(days=i),
                               valor=_dinheiro(previsao.media[i]), minimo=_dinheiro(previsao.minimo[i]),
                               maximo=_dinheiro(previsao.maximo[i]), modelo=modelo, erro_pct=erro,
                               historico_dias=historico))

    if not dados.produtos.empty:
        por_produto, modelo, erro = modelos.prever_produtos(dados.produtos, DIAS_PREVISTOS)
        detalhes['unidades'] = {'modelo': modelo, 'erro_pct': erro, 'produtos': len(por_produto)}
        for pid, previsao in por_produto.items():
            historico = int(dados.produtos[pid].notna().sum())
            total_por_horizonte('unidades', previsao, modelo, erro, historico, produto_id=int(pid))

    gerada_em = datetime.now(timezone.utc)
    db.query(Previsao).filter(Previsao.empresa_id == empresa_id).delete(synchronize_session=False)
    db.execute(insert(Previsao), [{**l, 'empresa_id': empresa_id, 'gerada_em': gerada_em} for l in linhas])
    return detalhes


def executar(empresa_id: int, origem: str, execucao_id: Optional[int] = None) -> int:
    """Roda numa sessão própria (agenda ou tarefa em segundo plano) e registra a execução."""
    with LocalSession() as db:
        execucao = db.get(ExecucaoPrevisao, execucao_id) if execucao_id else None
        if execucao is None:
            execucao = ExecucaoPrevisao(empresa_id=empresa_id, origem=origem, status='rodando')
            db.add(execucao)
            db.commit()
        execucao_id = execucao.id
        try:
            detalhes = calcular(db, empresa_id)
            execucao.status, execucao.detalhes = 'ok', detalhes
            execucao.concluida_em = datetime.now(timezone.utc)
            db.commit()  # previsões novas + execução concluída, juntas
        except Exception as e:
            db.rollback()
            log.exception('Falha ao calcular previsões da empresa %s', empresa_id)
            execucao = db.get(ExecucaoPrevisao, execucao_id)
            execucao.status, execucao.detalhes = 'erro', {'erro': type(e).__name__}
            execucao.concluida_em = datetime.now(timezone.utc)
            db.commit()
    return execucao_id


def executar_todas() -> int:
    """Agenda das 03:00: todas as empresas ativas. A trava impede dois servidores de rodarem juntos."""
    from database import engine
    with engine.connect() as trava:
        if not trava.execute(text(f'SELECT pg_try_advisory_lock({CHAVE_TRAVA_AGENDA})')).scalar():
            return 0
        try:
            with LocalSession() as db:
                ids = [i for (i,) in db.query(Empresa.id).filter(Empresa.status.is_(True)).all()]
            for empresa_id in ids:
                executar(empresa_id, 'agenda')
            return len(ids)
        finally:
            trava.execute(text(f'SELECT pg_advisory_unlock({CHAVE_TRAVA_AGENDA})'))
            trava.commit()


def segundos_ate(hora: int, agora: datetime) -> float:
    """Quanto falta até a próxima `hora`:00 (no fuso de `agora`)."""
    alvo = agora.replace(hour=hora, minute=0, second=0, microsecond=0)
    if alvo <= agora:
        alvo += timedelta(days=1)
    return (alvo - agora).total_seconds()
