"""Modelos de previsão de séries diárias e a escolha do melhor por backtest.

Todos recebem uma série diária (pd.Series com índice de datas, sem buracos) e devolvem a
previsão dia a dia com uma faixa provável de ~80%. Valores negativos viram zero (não existe
venda negativa).

  base               média móvel de 7 dias + média exponencial + fator do dia da semana (v1)
  holt_winters       tendência amortecida + sazonalidade semanal (statsmodels)
  gradient_boosting  árvores com calendário, feriados do Brasil, tendência e nível recente;
                     três modelos (quantis 10%, 50%, 90%) dão a previsão e a faixa (scikit-learn)

O backtest esconde as últimas 4 semanas, prevê com o resto e mede o WAPE (erro absoluto
somado ÷ total real). Vence o menor erro; no empate, o modelo mais simples.
"""
import warnings
from dataclasses import dataclass
from datetime import date
from functools import lru_cache
from typing import Callable, Optional

import numpy as np
import pandas as pd

Z80 = 1.28
DIAS_BACKTEST = 28
MIN_DIAS_BACKTEST = 56          # 4 semanas para treinar + 4 para testar
MIN_DIAS_SAZONAL = 28
ORDEM_SIMPLICIDADE = {'base': 0, 'holt_winters': 1, 'gradient_boosting': 2}


@dataclass
class Previsao:
    media: np.ndarray
    minimo: np.ndarray
    maximo: np.ndarray

    @classmethod
    def criar(cls, media, meia_faixa) -> 'Previsao':
        media = np.clip(np.asarray(media, dtype=float), 0, None)
        meia_faixa = np.abs(np.asarray(meia_faixa, dtype=float))
        return cls(media, np.clip(media - meia_faixa, 0, None), media + meia_faixa)

    def total(self, dias: int) -> tuple[float, float, float]:
        """Soma dos `dias` primeiros dias. A faixa do total soma as incertezas diárias como
        independentes (raiz da soma dos quadrados): somar as faixas diárias exageraria a faixa."""
        media = float(self.media[:dias].sum())
        meia = float(np.sqrt((((self.maximo[:dias] - self.minimo[:dias]) / 2) ** 2).sum()))
        return media, max(media - meia, 0.0), media + meia


def _futuro(serie: pd.Series, dias: int) -> pd.DatetimeIndex:
    return pd.date_range(serie.index[-1] + pd.Timedelta(days=1), periods=dias, freq='D')


# --------------------------------------------------------------------------- base
def modelo_base(serie: pd.Series, dias: int) -> Previsao:
    if len(serie) == 0 or float(serie.sum()) == 0:
        return Previsao.criar(np.zeros(dias), np.zeros(dias))
    nivel = float(serie.rolling(7, min_periods=1).mean().ewm(halflife=14).mean().iloc[-1])
    fatores = np.ones(7)
    if len(serie) >= MIN_DIAS_SAZONAL and serie.mean() > 0:
        por_dia = serie.groupby(serie.index.dayofweek).mean().reindex(range(7)).fillna(serie.mean())
        fatores = (por_dia / serie.mean()).to_numpy()
        fatores = fatores / fatores.mean()
    futuro = _futuro(serie, dias)
    media = nivel * fatores[futuro.dayofweek]
    return Previsao.criar(media, np.full(dias, Z80 * float(serie.std() or 0)))


# --------------------------------------------------------------------------- Holt-Winters
def modelo_holt_winters(serie: pd.Series, dias: int) -> Previsao:
    from statsmodels.tsa.holtwinters import ExponentialSmoothing
    if len(serie) < MIN_DIAS_SAZONAL or float(serie.sum()) == 0:
        raise ValueError('histórico curto para Holt-Winters')
    with warnings.catch_warnings():
        warnings.simplefilter('ignore')  # avisos de convergência do otimizador
        ajuste = ExponentialSmoothing(
            serie.to_numpy(dtype=float), trend='add', damped_trend=True, seasonal='add',
            seasonal_periods=7, initialization_method='estimated',
        ).fit()
    media = ajuste.forecast(dias)
    desvio = float(np.std(ajuste.resid))
    # A incerteza cresce devagar com a distância (raiz do passo), limitada a 3× a diária.
    passos = np.minimum(np.sqrt(np.arange(1, dias + 1)), 3.0)
    return Previsao.criar(media, Z80 * desvio * passos)


# --------------------------------------------------------------------------- gradient boosting
@lru_cache(maxsize=8)
def _feriados(ano_inicial: int, ano_final: int) -> frozenset:
    import holidays
    return frozenset(holidays.Brazil(years=range(ano_inicial, ano_final + 1)).keys())


def caracteristicas(datas: pd.DatetimeIndex, nivel: np.ndarray, inicio: pd.Timestamp) -> np.ndarray:
    """Calendário + feriado + tendência + nível recente (média de 28 dias, defasada 28 dias:
    assim a previsão até 4 semanas à frente não precisa de valores que ainda não existem)."""
    feriados = _feriados(datas.min().year, datas.max().year)
    feriado = np.array([d.date() in feriados for d in datas], dtype=float)
    return np.column_stack([
        datas.dayofweek, datas.month, datas.day, feriado,
        (datas - inicio).days, nivel,
    ]).astype(float)


def _nivel_defasado(serie_estendida: pd.Series) -> np.ndarray:
    nivel = serie_estendida.rolling(28, min_periods=7).mean().shift(28)
    return nivel.ffill().bfill().fillna(0).to_numpy()


def _treinar_quantis(x: np.ndarray, y: np.ndarray):
    from sklearn.ensemble import HistGradientBoostingRegressor
    modelos = {}
    for q in (0.1, 0.5, 0.9):
        m = HistGradientBoostingRegressor(loss='quantile', quantile=q, max_iter=150, learning_rate=0.06,
                                          max_leaf_nodes=15, min_samples_leaf=10, random_state=0)
        modelos[q] = m.fit(x, y)
    return modelos


def _prever_quantis(modelos, x: np.ndarray) -> Previsao:
    baixo, meio, alto = (np.clip(modelos[q].predict(x), 0, None) for q in (0.1, 0.5, 0.9))
    alto = np.maximum(alto, meio)
    baixo = np.minimum(baixo, meio)
    return Previsao(meio, baixo, alto)


def modelo_gradient_boosting(serie: pd.Series, dias: int) -> Previsao:
    if len(serie) < MIN_DIAS_BACKTEST or float(serie.sum()) == 0:
        raise ValueError('histórico curto para gradient boosting')
    futuro = _futuro(serie, dias)
    estendida = pd.concat([serie, pd.Series(np.nan, index=futuro)])
    nivel = _nivel_defasado(estendida)
    inicio = serie.index[0]
    x_treino = caracteristicas(serie.index, nivel[:len(serie)], inicio)[28:]
    y_treino = serie.to_numpy(dtype=float)[28:]
    modelos = _treinar_quantis(x_treino, y_treino)
    return _prever_quantis(modelos, caracteristicas(futuro, nivel[len(serie):], inicio))


CANDIDATOS: dict[str, Callable[[pd.Series, int], Previsao]] = {
    'base': modelo_base,
    'holt_winters': modelo_holt_winters,
    'gradient_boosting': modelo_gradient_boosting,
}


# --------------------------------------------------------------------------- backtest
def wape(real: np.ndarray, previsto: np.ndarray) -> Optional[float]:
    total = float(np.abs(real).sum())
    return None if total == 0 else float(np.abs(real - previsto).sum() / total * 100)


def escolher_modelo(serie: pd.Series, candidatos=CANDIDATOS) -> tuple[str, Optional[float]]:
    """Melhor modelo nas últimas 4 semanas (que ele não viu). Sem histórico suficiente: 'base'."""
    if len(serie) < MIN_DIAS_BACKTEST:
        return 'base', None
    treino, teste = serie.iloc[:-DIAS_BACKTEST], serie.iloc[-DIAS_BACKTEST:].to_numpy(dtype=float)
    erros = {}
    for nome, modelo in candidatos.items():
        try:
            erro = wape(teste, modelo(treino, DIAS_BACKTEST).media)
        except Exception:
            continue  # modelo não se aplica a esta série (ex.: histórico curto)
        if erro is not None:
            erros[nome] = erro
    if not erros:
        return 'base', None
    melhor = min(erros, key=lambda n: (round(erros[n], 1), ORDEM_SIMPLICIDADE[n]))
    return melhor, round(erros[melhor], 2)


def prever(serie: pd.Series, dias: int) -> tuple[Previsao, str, Optional[float]]:
    """Escolhe o modelo pelo backtest e prevê `dias` com ele (treinado com tudo)."""
    nome, erro = escolher_modelo(serie)
    try:
        return CANDIDATOS[nome](serie, dias), nome, erro
    except Exception:
        return modelo_base(serie, dias), 'base', erro


# --------------------------------------------------------------------------- vários produtos
def prever_produtos(matriz: pd.DataFrame, dias: int) -> tuple[dict, str, Optional[float]]:
    """Unidades por produto. Um gradient boosting GLOBAL (todos os produtos juntos aprendem os
    padrões em comum, bom para produtos com poucas vendas) disputa com o 'base' produto a produto.
    A escolha é uma só para a empresa, pelo WAPE somado de todos os produtos no backtest."""
    def rodar(m: pd.DataFrame, h: int, global_: bool) -> dict:
        if not global_:
            return {pid: modelo_base(m[pid].dropna(), h) for pid in m.columns}
        return _gb_global(m, h)

    escolha, erro = 'base', None
    if len(matriz) >= MIN_DIAS_BACKTEST and len(matriz.columns):
        treino, teste = matriz.iloc[:-DIAS_BACKTEST], matriz.iloc[-DIAS_BACKTEST:]
        real = teste.fillna(0).to_numpy(dtype=float)
        erros = {}
        for nome, global_ in (('base', False), ('gradient_boosting', True)):
            try:
                previsoes = rodar(treino, DIAS_BACKTEST, global_)
                previsto = np.column_stack([previsoes[pid].media for pid in matriz.columns])
                e = wape(real, previsto)
                if e is not None:
                    erros[nome] = e
            except Exception:
                continue
        if erros:
            escolha = min(erros, key=lambda n: (round(erros[n], 1), ORDEM_SIMPLICIDADE[n]))
            erro = round(erros[escolha], 2)
    try:
        return rodar(matriz, dias, escolha == 'gradient_boosting'), escolha, erro
    except Exception:
        return rodar(matriz, dias, False), 'base', erro


def _gb_global(matriz: pd.DataFrame, dias: int) -> dict:
    if len(matriz) < MIN_DIAS_BACKTEST:
        raise ValueError('histórico curto')
    futuro = pd.date_range(matriz.index[-1] + pd.Timedelta(days=1), periods=dias, freq='D')
    inicio = matriz.index[0]
    xs, ys, futuros = [], [], {}
    for pid in matriz.columns:
        serie = matriz[pid].dropna()
        estendida = pd.concat([serie, pd.Series(np.nan, index=futuro)])
        nivel = _nivel_defasado(estendida)
        if len(serie) > 28:
            xs.append(caracteristicas(serie.index, nivel[:len(serie)], inicio)[28:])
            ys.append(serie.to_numpy(dtype=float)[28:])
        futuros[pid] = caracteristicas(futuro, nivel[len(serie):], inicio)
    if not xs:
        raise ValueError('sem dados para treinar')
    modelos = _treinar_quantis(np.vstack(xs), np.concatenate(ys))
    # Uma predição só para todos os produtos (mais rápido que um predict por produto).
    tudo = _prever_quantis(modelos, np.vstack([futuros[pid] for pid in matriz.columns]))
    resultado = {}
    for i, pid in enumerate(matriz.columns):
        fatia = slice(i * dias, (i + 1) * dias)
        resultado[pid] = Previsao(tudo.media[fatia], tudo.minimo[fatia], tudo.maximo[fatia])
    return resultado


def confianca(historico_dias: int, erro_pct: Optional[float]) -> str:
    if erro_pct is None or historico_dias < MIN_DIAS_BACKTEST:
        return 'baixa'
    if historico_dias >= 180 and erro_pct < 25:
        return 'alta'
    if erro_pct < 50:
        return 'media'
    return 'baixa'


def hoje_como_timestamp(hoje: date) -> pd.Timestamp:
    return pd.Timestamp(hoje)
