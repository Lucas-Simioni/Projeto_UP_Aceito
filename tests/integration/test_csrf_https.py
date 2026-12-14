"""Formulários por HTTPS com a proteção CSRF ligada, como em produção.

O Flask-WTF, em HTTPS, exige o cabeçalho Referer da mesma origem. Uma política de referrer
"no-referrer" nas telas de acesso fazia o navegador não enviar o cabeçalho, e todo formulário
dessas telas falhava com 400.
"""
import re

import pytest

HTTPS = "https://aceito.exemplo"


@pytest.fixture()
def cliente_https(app):
    app.config["WTF_CSRF_ENABLED"] = True
    yield app.test_client()
    app.config["WTF_CSRF_ENABLED"] = False


def _token(html: str) -> str:
    return re.search(r'name="csrf_token" type="hidden" value="([^"]+)"', html).group(1)


@pytest.mark.parametrize("rota", ["/entrar", "/criar-conta", "/esqueci-a-senha"])
def test_politica_de_referrer_mantem_o_cabecalho_na_mesma_origem(cliente_https, rota):
    html = cliente_https.get(rota, base_url=HTTPS).get_data(as_text=True)
    politica = re.search(r'<meta name="referrer" content="([^"]+)"', html).group(1)
    # same-origin: envia Referer para o próprio site (CSRF funciona) e nada para terceiros (token protegido)
    assert politica == "same-origin"


def test_criar_conta_por_https_com_csrf(cliente_https):
    html = cliente_https.get("/criar-conta", base_url=HTTPS).get_data(as_text=True)
    resposta = cliente_https.post("/criar-conta", base_url=HTTPS, headers={"Referer": f"{HTTPS}/criar-conta"}, data={
        "csrf_token": _token(html), "nome": "Lucas", "email": "lucas@exemplo.com",
        "senha": "senha1234", "confirmar_senha": "senha1234",
    })
    assert resposta.status_code == 302


def test_sem_referer_por_https_e_recusado(cliente_https):
    """Documenta o comportamento do Flask-WTF que causou o erro."""
    html = cliente_https.get("/entrar", base_url=HTTPS).get_data(as_text=True)
    resposta = cliente_https.post("/entrar", base_url=HTTPS, data={
        "csrf_token": _token(html), "email": "x@exemplo.com", "senha": "x",
    })
    assert resposta.status_code == 400
