from datetime import datetime
from zoneinfo import ZoneInfo
from utils.data_filter import inicio_do_periodo
from utils.enums import PeriodoEnum

SP = ZoneInfo('America/Sao_Paulo')


def test_inicio_de_cada_periodo():
    agora = datetime(2026, 11, 19, 15, 30, tzinfo=SP)  # quinta-feira
    inicio = lambda p: inicio_do_periodo(p, agora).replace(tzinfo=None)
    assert inicio(PeriodoEnum.semana) == datetime(2026, 11, 16)      # segunda
    assert inicio(PeriodoEnum.mes) == datetime(2026, 11, 1)
    assert inicio(PeriodoEnum.trimestre) == datetime(2026, 10, 1)
    assert inicio(PeriodoEnum.semestre) == datetime(2026, 7, 1)
    assert inicio(PeriodoEnum.ano) == datetime(2026, 1, 1)
    assert inicio_do_periodo(PeriodoEnum.trimestre, datetime(2026, 3, 31, tzinfo=SP)).month == 1


def test_mes_comeca_a_meia_noite_local_e_nao_em_utc():
    # 21h do dia 30/11 em São Paulo já é 1º/12 em UTC: ainda é novembro para a empresa.
    agora = datetime(2026, 11, 30, 21, 0, tzinfo=SP)
    assert inicio_do_periodo(PeriodoEnum.mes, agora) == datetime(2026, 11, 1, tzinfo=SP)


def test_api_aceita_semana_e_trimestre(client, loja):
    for periodo in ('semana', 'trimestre'):
        r = client.get(f'/vendas?periodo={periodo}', headers=loja.dono.headers)
        assert r.status_code == 200, periodo
