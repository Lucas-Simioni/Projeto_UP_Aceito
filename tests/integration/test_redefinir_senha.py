"""Esqueci a senha: link assinado, válido por 1 hora, de uso único, sem revelar contas."""
import re
from unittest import mock

import pytest
from flask import g

from app.services import contas
from tests.conftest import SENHA, entrar

NOVA = "novaSenha99"


def _emails(app):
    return app.extensions.setdefault("emails_enviados", [])


def _pedir_link(client, email="juliana@exemplo.com"):
    return client.post("/esqueci-a-senha", data={"email": email})


def _link_do_email(app) -> str:
    texto = _emails(app)[-1].texto
    return re.search(r"http://localhost(/redefinir-senha/\S+)", texto).group(1)


def test_pedido_envia_link_para_conta_existente(app, client, casal):
    resposta = _pedir_link(client, "  Juliana@Exemplo.com ")
    assert resposta.status_code == 302 and resposta.headers["Location"].endswith("/esqueci-a-senha/enviado")
    assert len(_emails(app)) == 1
    email = _emails(app)[0]
    assert email.para == "juliana@exemplo.com"
    assert "/redefinir-senha/" in email.texto and "/redefinir-senha/" in email.html


def test_resposta_identica_para_email_sem_conta(app, client, casal):
    """Não revela se o e-mail tem conta: mesma tela, nenhum e-mail enviado."""
    resposta = _pedir_link(client, "ninguem@exemplo.com")
    assert resposta.headers["Location"].endswith("/esqueci-a-senha/enviado")
    assert _emails(app) == []
    html = client.get("/esqueci-a-senha/enviado").get_data(as_text=True)
    assert "Se existir uma conta com" in html and "ninguem@exemplo.com" in html


def test_email_invalido_fica_na_tela(app, client):
    html = _pedir_link(client, "nao-e-email").get_data(as_text=True)
    assert "Informe um e-mail válido." in html
    assert _emails(app) == []


def test_tela_de_enviado_sem_pedido_volta_ao_formulario(client):
    assert client.get("/esqueci-a-senha/enviado").headers["Location"].endswith("/esqueci-a-senha")


def test_link_troca_a_senha_e_so_vale_uma_vez(app, client, casal):
    _pedir_link(client)
    link = _link_do_email(app)
    assert "Crie uma nova senha" in client.get(link).get_data(as_text=True)

    resposta = client.post(link, data={"senha": NOVA, "confirmar_senha": NOVA})
    assert resposta.headers["Location"].endswith("/entrar")
    usuario = contas.autenticar("juliana@exemplo.com", NOVA)
    assert usuario is not None and not usuario.verificar_senha(SENHA)

    reuso = client.get(link)
    assert reuso.status_code == 400 and "Este link não vale mais" in reuso.get_data(as_text=True)


def test_nova_senha_segue_rn17_e_confirmacao(app, client, casal):
    _pedir_link(client)
    link = _link_do_email(app)
    fraca = client.post(link, data={"senha": "abcdefgh", "confirmar_senha": "abcdefgh"}).get_data(as_text=True)
    assert "A senha precisa ter pelo menos 8 caracteres, com letras e números." in fraca
    diferente = client.post(link, data={"senha": NOVA, "confirmar_senha": "outra1234"}).get_data(as_text=True)
    assert "As senhas não são iguais." in diferente
    assert contas.autenticar("juliana@exemplo.com", SENHA) is not None


def test_link_expira_depois_de_uma_hora(app, client, casal):
    _pedir_link(client)
    link = _link_do_email(app)
    with mock.patch("itsdangerous.timed.time.time", return_value=__import__("time").time() + 3601):
        assert client.get(link).status_code == 400


@pytest.mark.parametrize("token", ["abc", "eyJ1IjoxfQ.invalido.assinatura", "x" * 300])
def test_link_adulterado_e_recusado(client, casal, token):
    assert client.get(f"/redefinir-senha/{token}").status_code == 400


def test_link_assinado_com_outra_finalidade_e_recusado(app, client, casal):
    from itsdangerous import URLSafeTimedSerializer
    usuario = contas.autenticar("juliana@exemplo.com", SENHA)
    falso = URLSafeTimedSerializer(app.config["SECRET_KEY"], salt="outra-coisa").dumps(
        {"u": usuario.id, "s": contas.impressao_da_senha(usuario)})
    assert client.get(f"/redefinir-senha/{falso}").status_code == 400


def _esquecer_usuario_em_cache():
    """Os testes rodam num único app context; o Flask-Login guarda o usuário em g entre requisições."""
    g.pop("_login_user", None)


def test_trocar_a_senha_encerra_sessoes_abertas(app, client, casal):
    outro_aparelho = app.test_client()
    entrar(outro_aparelho)
    assert outro_aparelho.get("/painel").status_code == 200
    _esquecer_usuario_em_cache()

    _pedir_link(client)
    client.post(_link_do_email(app), data={"senha": NOVA, "confirmar_senha": NOVA})
    _esquecer_usuario_em_cache()

    resposta = outro_aparelho.get("/painel")
    assert resposta.status_code == 302 and "/entrar" in resposta.headers["Location"]


def test_manter_conectado_grava_cookie_de_lembrar(client, casal):
    sem = client.post("/entrar", data={"email": "juliana@exemplo.com", "senha": SENHA})
    assert "remember_token" not in sem.headers.get("Set-Cookie", "")
    client.post("/sair")
    com = client.post("/entrar", data={"email": "juliana@exemplo.com", "senha": SENHA, "lembrar": "y"})
    assert "remember_token" in " ".join(com.headers.getlist("Set-Cookie"))


def test_telas_de_acesso_tem_link_esqueci_e_mostrar_senha(client):
    html = client.get("/entrar").get_data(as_text=True)
    assert 'href="/esqueci-a-senha"' in html
    assert "data-mostrar-senha" in html and "Manter conectado neste aparelho" in html
    assert 'name="referrer" content="same-origin"' in html
