"""Prazos de definição por categoria e cores pastel."""
from datetime import date

import pytest

from app.services import prazos
from app.services.prazos import SituacaoPrazo

CASAMENTO = date(2027, 11, 13)
HOJE = date(2026, 12, 14)


@pytest.mark.parametrize("nome, esperado", [
    ("Local", date(2026, 12, 28)),               # 12 meses antes já passou: hoje + 14 dias
    ("Buffet", date(2027, 1, 13)),               # 10 meses antes
    ("Fotografia e vídeo", date(2027, 2, 13)),   # acento e caixa não importam
    ("  DECORAÇÃO ", date(2027, 5, 13)),
    ("Música", date(2027, 5, 13)),
    ("Trajes", date(2027, 7, 13)),
    ("Convites e papelaria", date(2027, 8, 13)),
    ("Lua de mel", date(2027, 8, 13)),           # nome desconhecido: 3 meses
])
def test_sugerir_prazo(nome, esperado):
    assert prazos.sugerir_prazo(nome, CASAMENTO, HOJE) == esperado


def test_sugestao_nunca_passa_do_casamento():
    assert prazos.sugerir_prazo("Local", date(2027, 1, 5), date(2026, 12, 30)) == date(2027, 1, 5)


@pytest.mark.parametrize("data, definida, situacao, texto", [
    (date(2027, 3, 1), False, SituacaoPrazo.NO_PRAZO, "No prazo"),
    (date(2027, 1, 13), False, SituacaoPrazo.PERTO, "Faltam 30 dias"),
    (date(2026, 12, 15), False, SituacaoPrazo.PERTO, "Falta 1 dia"),
    (HOJE, False, SituacaoPrazo.PERTO, "Definir hoje"),
    (date(2026, 12, 13), False, SituacaoPrazo.ATRASADA, "Prazo vencido há 1 dia"),
    (date(2026, 12, 4), False, SituacaoPrazo.ATRASADA, "Prazo vencido há 10 dias"),
    (date(2026, 12, 4), True, SituacaoPrazo.DEFINIDA, "Definida"),
])
def test_avaliar_prazo(data, definida, situacao, texto):
    prazo = prazos.avaliar_prazo(data, definida, HOJE)
    assert prazo.situacao == situacao
    assert prazo.texto == texto


def test_sem_prazo():
    assert prazos.avaliar_prazo(None, False, HOJE) is None


def test_cores_sem_vermelho_e_chave_invalida_ignorada():
    assert "vermelho" not in prazos.CORES
    assert prazos.cor_valida("menta") == "menta"
    assert prazos.cor_valida("vermelho") is None
    assert prazos.cor_valida("") is None
