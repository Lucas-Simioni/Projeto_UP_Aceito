"""Envio de e-mail: escolha do provedor pelas variáveis de ambiente, sem rede nos testes."""
import json
import logging
from unittest import mock

import pytest

from app.services import email as servico

MSG = servico.Email(para="a@exemplo.com", assunto="Assunto", texto="link secreto", html="<p>link secreto</p>")


@pytest.fixture()
def ambiente(monkeypatch):
    for nome in ("RESEND_API_KEY", "MAIL_SERVER", "MAIL_PORT", "MAIL_USERNAME", "MAIL_PASSWORD", "MAIL_REMETENTE"):
        monkeypatch.delenv(nome, raising=False)
    return monkeypatch


def test_resend_tem_prioridade(app, ambiente):
    ambiente.setenv("RESEND_API_KEY", "re_teste")
    ambiente.setenv("MAIL_SERVER", "smtp.exemplo.com")
    with mock.patch("urllib.request.urlopen") as abrir:
        servico._enviar_agora(app, MSG)
    pedido = abrir.call_args.args[0]
    assert pedido.full_url == "https://api.resend.com/emails"
    assert pedido.headers["Authorization"] == "Bearer re_teste"
    assert json.loads(pedido.data)["to"] == ["a@exemplo.com"]


@pytest.mark.parametrize("porta, classe", [("587", "SMTP"), ("465", "SMTP_SSL")])
def test_smtp(app, ambiente, porta, classe):
    ambiente.setenv("MAIL_SERVER", "smtp.exemplo.com")
    ambiente.setenv("MAIL_PORT", porta)
    ambiente.setenv("MAIL_USERNAME", "usuario")
    with mock.patch(f"smtplib.{classe}") as smtp:
        servico._enviar_agora(app, MSG)
    conexao = smtp.return_value
    conexao.login.assert_called_once_with("usuario", "")
    assert conexao.send_message.call_args.args[0]["To"] == "a@exemplo.com"


def test_sem_provedor_em_producao_nao_grava_o_link_no_log(app, ambiente, caplog):
    ambiente.setenv("APP_ENV", "production")
    with caplog.at_level(logging.WARNING):
        servico._enviar_agora(app, MSG)
    assert "não configurado" in caplog.text and "link secreto" not in caplog.text


def test_sem_provedor_em_desenvolvimento_mostra_no_log(app, ambiente, caplog):
    ambiente.setenv("APP_ENV", "development")
    with caplog.at_level(logging.WARNING):
        servico._enviar_agora(app, MSG)
    assert "link secreto" in caplog.text


def test_falha_do_provedor_nao_derruba_a_aplicacao(app, ambiente, caplog):
    ambiente.setenv("RESEND_API_KEY", "re_teste")
    with mock.patch("urllib.request.urlopen", side_effect=OSError("fora do ar")):
        servico._enviar_agora(app, MSG)
    assert "Falha ao enviar" in caplog.text


def test_fora_dos_testes_envia_em_segundo_plano(app):
    app.testing = False
    with app.test_request_context(), mock.patch("threading.Thread") as linha:
        servico.enviar(MSG)
    linha.return_value.start.assert_called_once()
