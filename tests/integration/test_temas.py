"""Tema do casal em Meu casamento."""
import re

import pytest

from app.extensions import db
from app.services import temas


def _dados(casal, **extra):
    return {"nome_casal": casal.nome_casal, "data_casamento": casal.data_casamento.isoformat(),
            "orcamento_total": "60.000,00", **extra}


def test_padrao_e_serenity_sem_estilo_extra(logado, casal):
    html = logado.get("/painel").get_data(as_text=True)
    assert 'data-tema="serenity"' in html and "<style>:root" not in html
    form = logado.get("/meu-casamento").get_data(as_text=True)
    assert re.search(r'value="serenity" checked', form)


def test_escolher_tema_aplica_as_cores(logado, casal):
    assert logado.post("/meu-casamento", data=_dados(casal, tema="lavanda")).status_code == 302
    assert casal.tema == "lavanda"
    html = logado.get("/painel").get_data(as_text=True)
    assert 'data-tema="lavanda"' in html
    assert "--azul: #5a4a8a;" in html and "--quartzo: #f3d3dc;" in html
    assert re.search(r'value="lavanda" checked', logado.get("/meu-casamento").get_data(as_text=True))


def test_tema_invalido_vira_padrao(logado, casal):
    logado.post("/meu-casamento", data=_dados(casal, tema="neon"))
    assert casal.tema == "serenity"


def test_salvar_sem_campo_tema_nao_apaga_o_escolhido(app, casal):
    from app.services import casamentos
    casal.tema = "marinho"
    db.session.commit()
    casamentos.salvar_casamento(casal.usuario, nome_casal="X & Y", data_casamento=casal.data_casamento,
                                local=None, orcamento_total=casal.orcamento_total, convidados_estimados=None)
    assert casal.tema == "marinho"


def test_tela_de_entrar_mantem_a_marca(client):
    assert "<style>:root" not in client.get("/entrar").get_data(as_text=True)


def _lum(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    c = [x / 12.92 if x <= .03928 else ((x + .055) / 1.055) ** 2.4 for x in c]
    return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]


def _contraste(a, b):
    la, lb = sorted((_lum(a), _lum(b)), reverse=True)
    return (la + .05) / (lb + .05)


@pytest.mark.parametrize("chave", list(temas.TEMAS))
def test_paletas_passam_no_contraste(chave):
    t = temas.TEMAS[chave]
    assert _contraste("#ffffff", t.principal) >= 4.5     # texto branco no botão
    assert _contraste(t.casal_texto, "#ffffff") >= 4.5   # contagem regressiva
    assert _contraste(t.medio, "#ffffff") >= 3           # ícones e bordas
    assert _contraste("#1e2a44", t.ceu) >= 4.5           # texto no fundo
