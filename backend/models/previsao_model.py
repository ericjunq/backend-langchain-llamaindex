from sqlalchemy import JSON, BigInteger, Column, Date, DateTime, ForeignKey, Index, Integer, Numeric, String, func
from database import Base


class Previsao(Base):
    """Previsões prontas (calculadas de madrugada ou no "recalcular"): telas e assistente só leem.
    Duas formas de linha:
      - total de um horizonte: `horizonte_dias` preenchido (7, 30, 90, 180, 365), `data` vazia;
      - ponto diário da curva (só séries da empresa): `data` preenchida, `horizonte_dias` vazio.
    LGPD: só números agregados (nada de cliente, nome ou contato)."""
    __tablename__ = 'previsoes'

    id = Column(BigInteger, primary_key=True, autoincrement=True)
    empresa_id = Column(Integer, ForeignKey('empresas.id'), nullable=False)
    serie = Column(String(20), nullable=False)          # faturamento | lucro_bruto | vendas | clientes_novos | unidades
    produto_id = Column(Integer, ForeignKey('produtos.id'), nullable=True)
    horizonte_dias = Column(Integer, nullable=True)
    data = Column(Date, nullable=True)
    valor = Column(Numeric(14, 2), nullable=False)
    minimo = Column(Numeric(14, 2), nullable=False)
    maximo = Column(Numeric(14, 2), nullable=False)
    modelo = Column(String(20), nullable=False)          # base | holt_winters | gradient_boosting | sem_dados
    erro_pct = Column(Numeric(7, 2), nullable=True)      # erro médio no backtest (WAPE)
    historico_dias = Column(Integer, nullable=False)
    gerada_em = Column(DateTime(timezone=True), nullable=False, server_default=func.now())

    __table_args__ = (
        Index('ix_previsoes_empresa_serie', 'empresa_id', 'serie', 'horizonte_dias'),
    )


class ExecucaoPrevisao(Base):
    """Cada cálculo de previsões: mostra "atualizado às…" e impede recalcular sem parar."""
    __tablename__ = 'previsoes_execucoes'

    id = Column(Integer, primary_key=True, autoincrement=True)
    empresa_id = Column(Integer, ForeignKey('empresas.id'), nullable=False)
    origem = Column(String(10), nullable=False)          # agenda | manual
    status = Column(String(10), nullable=False)          # rodando | ok | erro
    iniciada_em = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    concluida_em = Column(DateTime(timezone=True), nullable=True)
    detalhes = Column(JSON, nullable=True)               # modelo escolhido e erro por série (sem dados pessoais)

    __table_args__ = (
        Index('ix_previsoes_execucoes_empresa', 'empresa_id', 'iniciada_em'),
    )
