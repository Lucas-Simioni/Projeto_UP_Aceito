"""Contas de acesso (RN17, RNF06)."""
import hashlib
import re

from flask import current_app, render_template, url_for
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer

from app.extensions import db
from app.models import Usuario
from app.services import email as servico_email
from app.services.erros import RegraNegocioErro

TAMANHO_MINIMO_SENHA = 8
_TEM_LETRA = re.compile(r"[A-Za-zÀ-ÿ]")
_TEM_NUMERO = re.compile(r"\d")


def normalizar_email(email: str) -> str:
    return (email or "").strip().lower()


def validar_senha(senha: str | None) -> bool:
    """RN17: pelo menos 8 caracteres, com ao menos uma letra e um número."""
    if not senha or len(senha) < TAMANHO_MINIMO_SENHA:
        return False
    return bool(_TEM_LETRA.search(senha) and _TEM_NUMERO.search(senha))


def email_cadastrado(email: str) -> bool:
    return db.session.scalar(db.select(Usuario.id).filter_by(email=normalizar_email(email))) is not None


def criar_conta(nome: str, email: str, senha: str) -> Usuario:
    """UC01: cria a conta. E-mail único (E02) e senha forte (E04)."""
    email = normalizar_email(email)
    if email_cadastrado(email):
        raise RegraNegocioErro("E02", campo="email")
    if not validar_senha(senha):
        raise RegraNegocioErro("E04", campo="senha")
    usuario = Usuario(nome=nome.strip(), email=email)
    usuario.definir_senha(senha)
    db.session.add(usuario)
    db.session.commit()
    return usuario


def autenticar(email: str, senha: str) -> Usuario | None:
    """UC02: devolve o usuário se e-mail e senha conferem; senão None (a tela mostra E03)."""
    usuario = db.session.scalar(db.select(Usuario).filter_by(email=normalizar_email(email)))
    if usuario is None or not usuario.verificar_senha(senha or ""):
        return None
    return usuario


# ---------------------------------------------------------------- redefinição de senha

VALIDADE_LINK_SEGUNDOS = 60 * 60  # 1 hora
_SAL_REDEFINICAO = "aceito.redefinir-senha"


def impressao_da_senha(usuario: Usuario) -> str:
    """Resumo curto do hash atual. Muda sempre que a senha muda: serve para invalidar links
    de redefinição já usados e sessões abertas com a senha antiga."""
    return hashlib.sha256(usuario.senha_hash.encode()).hexdigest()[:16]


def _serializador() -> URLSafeTimedSerializer:
    return URLSafeTimedSerializer(current_app.config["SECRET_KEY"], salt=_SAL_REDEFINICAO)


def gerar_token_redefinicao(usuario: Usuario) -> str:
    return _serializador().dumps({"u": usuario.id, "s": impressao_da_senha(usuario)})


def usuario_do_token(token: str) -> Usuario | None:
    """Devolve o dono do link se ele for autêntico, tiver menos de 1 hora e ainda não tiver sido usado."""
    try:
        dados = _serializador().loads(token, max_age=VALIDADE_LINK_SEGUNDOS)
    except (SignatureExpired, BadSignature):
        return None
    if not isinstance(dados, dict):
        return None
    usuario = db.session.get(Usuario, dados.get("u")) if isinstance(dados.get("u"), int) else None
    if usuario is None or dados.get("s") != impressao_da_senha(usuario):
        return None  # senha já trocada depois de gerar o link: uso único
    return usuario


def solicitar_redefinicao(email: str) -> None:
    """Envia o link se a conta existir. A tela responde igual nos dois casos (não revela contas)."""
    usuario = db.session.scalar(db.select(Usuario).filter_by(email=normalizar_email(email)))
    if usuario is None:
        return
    link = url_for("auth.redefinir_senha", token=gerar_token_redefinicao(usuario), _external=True)
    contexto = {"nome": usuario.nome.split()[0], "link": link, "horas": VALIDADE_LINK_SEGUNDOS // 3600}
    servico_email.enviar(servico_email.Email(
        para=usuario.email,
        assunto="Crie uma nova senha no Aceito!",
        texto=render_template("emails/redefinir_senha.txt", **contexto),
        html=render_template("emails/redefinir_senha.html", **contexto),
    ))


def redefinir_senha(usuario: Usuario, nova_senha: str) -> None:
    if not validar_senha(nova_senha):
        raise RegraNegocioErro("E04", campo="senha")
    usuario.definir_senha(nova_senha)
    db.session.commit()
