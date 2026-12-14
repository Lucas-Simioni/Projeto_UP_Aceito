"""Calendário mensal de parcelas e prazos."""
from datetime import date, timedelta

from app.extensions import db
from app.services import calendario, datas
from tests.conftest import categoria, criar_despesa


def test_ler_mes():
    padrao = date(2026, 12, 14)
    assert calendario.ler_mes("2027-02", padrao) == (2027, 2)
    for invalido in (None, "", "2027-13", "abc", "1999-05", "2027"):
        assert calendario.ler_mes(invalido, padrao) == (2026, 12)


def test_semanas_comecam_no_domingo():
    mes = calendario.montar_mes(2027, 2, [], [], date(2027, 2, 10))
    assert mes.titulo == "Fevereiro de 2027"
    assert all(len(s) == 7 for s in mes.semanas)
    assert mes.semanas[0][0].data.weekday() == 6        # domingo
    assert mes.semanas[0][0].data == date(2027, 1, 31)   # 1º/fev/2027 é segunda
    assert (mes.anterior, mes.proximo) == ("2027-01", "2027-03")
    dezembro = calendario.montar_mes(2026, 12, [], [], date(2026, 12, 1))
    assert dezembro.proximo == "2027-01"


def test_calendario_mostra_parcelas_prazos_e_totais(logado, casal):
    hoje = datas.hoje()
    buffet = categoria(casal)
    criar_despesa(casal, buffet, valor="3000", parcelas=3,
                  contratacao=hoje - timedelta(days=90), primeiro_vencimento=hoje - timedelta(days=40))
    musica = categoria(casal, "Música")
    musica.definir_ate = hoje + timedelta(days=1)
    db.session.commit()

    for mes in {hoje.strftime("%Y-%m"), (hoje + timedelta(days=1)).strftime("%Y-%m")}:
        html = logado.get(f"/parcelas/calendario?mes={mes}").get_data(as_text=True)
        assert "calendario-grade" in html and "calendario-agenda" in html
    html = logado.get(f"/parcelas/calendario?mes={(hoje + timedelta(days=1)).strftime('%Y-%m')}").get_data(as_text=True)
    assert "Definir Música" in html

    venc = hoje - timedelta(days=40)
    html = logado.get(f"/parcelas/calendario?mes={venc.strftime('%Y-%m')}").get_data(as_text=True)
    assert "R$ 1.000,00" in html and "data-pagar=" in html
    assert "evento-critico" in html and "Atrasado" in html


def test_alternancia_lista_calendario(logado, casal):
    html = logado.get("/parcelas/").get_data(as_text=True)
    assert 'href="/parcelas/calendario"' in html
    html = logado.get("/parcelas/calendario").get_data(as_text=True)
    assert 'href="/parcelas/"' in html and 'aria-current="page">Calendário' in html


def test_mes_sem_nada(logado, casal):
    html = logado.get("/parcelas/calendario?mes=2030-01").get_data(as_text=True)
    assert "Nada vence neste mês." in html
