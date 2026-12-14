"""Envio de e-mail transacional (redefinição de senha).

Três modos, escolhidos pelas variáveis de ambiente, nesta ordem:
1. RESEND_API_KEY: API HTTP da Resend (plano grátis: 3 mil e-mails por mês). Funciona em hospedagens
   que bloqueiam portas SMTP.
2. MAIL_SERVER: SMTP comum (Gmail com senha de app, Brevo, Mailgun...).
3. Nenhum: em desenvolvimento o e-mail vai para o log; em produção só um aviso, sem o conteúdo,
   para que um link de redefinição nunca fique gravado em log.

Em testes nada é enviado: as mensagens ficam em app.extensions["emails_enviados"].
"""
import json
import logging
import smtplib
import ssl
import threading
import urllib.request
from dataclasses import dataclass
from email.message import EmailMessage

from flask import Flask, current_app

from config import variavel

log = logging.getLogger(__name__)


@dataclass(frozen=True)
class Email:
    para: str
    assunto: str
    texto: str
    html: str


def enviar(email: Email) -> None:
    """Envia em segundo plano: a resposta da tela não espera o provedor nem varia de tempo
    conforme o e-mail exista ou não (evita descobrir contas pelo tempo de resposta)."""
    app = current_app._get_current_object()
    if app.testing:
        app.extensions.setdefault("emails_enviados", []).append(email)
        return
    threading.Thread(target=_enviar_agora, args=(app, email), daemon=True).start()


def _enviar_agora(app: Flask, email: Email) -> None:
    remetente = variavel("MAIL_REMETENTE", "Aceito! <nao-responda@aceito.app>")
    try:
        if variavel("RESEND_API_KEY"):
            _via_resend(email, remetente)
        elif variavel("MAIL_SERVER"):
            _via_smtp(email, remetente)
        elif variavel("APP_ENV", "development") == "development":
            log.warning("E-mail não configurado. Mensagem para %s:\n%s", email.para, email.texto)
        else:
            log.warning("E-mail não configurado (RESEND_API_KEY ou MAIL_SERVER): mensagem não enviada.")
    except Exception:  # noqa: BLE001 - falha de envio não pode derrubar a aplicação
        log.exception("Falha ao enviar e-mail “%s”", email.assunto)


def _via_resend(email: Email, remetente: str) -> None:
    corpo = json.dumps({"from": remetente, "to": [email.para], "subject": email.assunto,
                        "text": email.texto, "html": email.html}).encode()
    pedido = urllib.request.Request(
        "https://api.resend.com/emails", data=corpo, method="POST",
        headers={"Authorization": f"Bearer {variavel('RESEND_API_KEY')}", "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(pedido, timeout=10) as resposta:
        resposta.read()


def _via_smtp(email: Email, remetente: str) -> None:
    mensagem = EmailMessage()
    mensagem["From"], mensagem["To"], mensagem["Subject"] = remetente, email.para, email.assunto
    mensagem.set_content(email.texto)
    mensagem.add_alternative(email.html, subtype="html")
    porta = int(variavel("MAIL_PORT", "587"))
    contexto = ssl.create_default_context()
    if porta == 465:
        servidor = smtplib.SMTP_SSL(variavel("MAIL_SERVER"), porta, timeout=10, context=contexto)
    else:
        servidor = smtplib.SMTP(variavel("MAIL_SERVER"), porta, timeout=10)
        servidor.starttls(context=contexto)
    with servidor:
        if variavel("MAIL_USERNAME"):
            servidor.login(variavel("MAIL_USERNAME"), variavel("MAIL_PASSWORD", ""))
        servidor.send_message(mensagem)
