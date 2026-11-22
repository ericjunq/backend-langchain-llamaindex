"""Séries diárias de uma empresa (no fuso da empresa), a partir do primeiro dia com dados.

5 consultas agregadas (vendas/faturamento, lucro, clientes novos, unidades por produto,
produtos ativos), todas filtrando por empresa + data com o índice (empresa_id, created_at).
LGPD: só contagens e somas por dia.
"""
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

import numpy as np
import pandas as pd
from sqlalchemy import Date, cast, func
from sqlalchemy.orm import Session

from models.cliente_model import Clientes
from models.produto_model import Produtos
from models.vendas_model import ItemVendas, Vendas
from security.settings import settings
from utils.enums import StatusVenda

DIAS_HISTORICO = 730


@dataclass
class SeriesEmpresa:
    series: dict = field(default_factory=dict)       # nome -> pd.Series diária
    produtos: pd.DataFrame = field(default_factory=pd.DataFrame)  # dias × produtos (NaN antes de existir)


def _dia(coluna):
    return cast(func.timezone(settings.fuso_horario, coluna), Date)


def carregar(db: Session, empresa_id: int, hoje: date) -> SeriesEmpresa:
    fuso = ZoneInfo(settings.fuso_horario)
    inicio = hoje - timedelta(days=DIAS_HISTORICO)
    de, ate = datetime.combine(inicio, time.min, tzinfo=fuso), datetime.combine(hoje, time.min, tzinfo=fuso)
    concluida = Vendas.status == StatusVenda.concluida
    no_periodo = [Vendas.empresa_id == empresa_id, concluida, Vendas.created_at >= de, Vendas.created_at < ate]

    dia_venda = _dia(Vendas.created_at)
    vendas = db.query(dia_venda, func.sum(Vendas.valor_final), func.count(Vendas.id)).filter(*no_periodo).group_by(dia_venda).all()
    lucro = (
        db.query(dia_venda, func.sum(
            ItemVendas.subtotal
            - ItemVendas.subtotal * Vendas.desconto / func.nullif(Vendas.valor_total, 0)
            - ItemVendas.custo_unitario * ItemVendas.quantidade))
        .join(Vendas, Vendas.id == ItemVendas.venda_id).filter(*no_periodo).group_by(dia_venda).all()
    )
    dia_cliente = _dia(Clientes.created_at)
    clientes = (
        db.query(dia_cliente, func.count(Clientes.id))
        .filter(Clientes.empresa_id == empresa_id, Clientes.created_at >= de, Clientes.created_at < ate)
        .group_by(dia_cliente).all()
    )
    unidades = (
        db.query(ItemVendas.produto_id, dia_venda, func.sum(ItemVendas.quantidade))
        .join(Vendas, Vendas.id == ItemVendas.venda_id).filter(*no_periodo)
        .group_by(ItemVendas.produto_id, dia_venda).all()
    )
    produtos = (
        db.query(Produtos.id, _dia(Produtos.created_at))
        .filter(Produtos.empresa_id == empresa_id, Produtos.ativo.is_(True)).all()
    )

    datas = [d for d, *_ in vendas] + [d for d, _ in clientes]
    if not datas:
        return SeriesEmpresa()
    primeiro = max(min(datas), inicio)
    ontem = hoje - timedelta(days=1)
    indice = pd.date_range(primeiro, ontem, freq='D')

    def serie(pares) -> pd.Series:
        s = pd.Series({pd.Timestamp(d): float(v or 0) for d, v in pares}, dtype=float)
        return s.reindex(indice, fill_value=0.0)

    resultado = SeriesEmpresa(series={
        'faturamento': serie((d, total) for d, total, _ in vendas),
        'vendas': serie((d, qtd) for d, _, qtd in vendas),
        'lucro_bruto': serie(lucro),
        'clientes_novos': serie(clientes),
    })

    if produtos:
        tabela = pd.DataFrame(unidades, columns=['produto_id', 'dia', 'qtd'])
        ids = [pid for pid, _ in produtos]
        if tabela.empty:
            matriz = pd.DataFrame(0.0, index=indice, columns=ids)
        else:
            tabela['dia'] = pd.to_datetime(tabela['dia'])
            tabela['qtd'] = tabela['qtd'].astype(float)
            matriz = (tabela.pivot_table(index='dia', columns='produto_id', values='qtd', aggfunc='sum')
                      .reindex(index=indice, columns=ids).fillna(0.0))
        # Antes de o produto existir não é "zero venda", é "sem dado".
        criacao = pd.to_datetime(pd.Series({pid: c for pid, c in produtos}))[ids].to_numpy()
        resultado.produtos = matriz.mask(indice.to_numpy()[:, None] < criacao[None, :])
    return resultado


def vazio(dias: int) -> np.ndarray:
    return np.zeros(dias)
