"""UC01 Criar conta e UC02 Fazer login / logout (telas T01 e T02)."""
from flask import Blueprint, flash, redirect, render_template, session, url_for
from flask_login import current_user, login_required, login_user, logout_user

from app.controllers.comum import aplicar_erro, destino_seguro
from app.forms import AcaoForm, CriarContaForm, EntrarForm, EsqueciSenhaForm, RedefinirSenhaForm
from app.services import contas
from app.services.erros import RegraNegocioErro
from app.services.mensagens import mensagem

bp = Blueprint("auth", __name__)


@bp.route("/entrar", methods=["GET", "POST"])
def entrar():
    if current_user.is_authenticated:
        return redirect(url_for("painel.index"))
    form = EntrarForm()
    if form.validate_on_submit():
        usuario = contas.autenticar(form.email.data, form.senha.data)
        if usuario is None:
            flash(mensagem("E03"), "erro")
        else:
            session.clear()  # evita fixação de sessão
            login_user(usuario, remember=bool(form.lembrar.data))
            return redirect(destino_seguro(url_for("painel.index")))
    return render_template("auth/entrar.html", form=form)


@bp.route("/criar-conta", methods=["GET", "POST"])
def criar_conta():
    if current_user.is_authenticated:
        return redirect(url_for("painel.index"))
    form = CriarContaForm()
    if form.validate_on_submit():
        try:
            usuario = contas.criar_conta(form.nome.data, form.email.data, form.senha.data)
        except RegraNegocioErro as erro:
            aplicar_erro(form, erro)
        else:
            session.clear()
            login_user(usuario)
            flash("Conta criada! Agora conte um pouco sobre o casamento.", "sucesso")
            return redirect(url_for("casamento.editar"))
    return render_template("auth/criar_conta.html", form=form)


@bp.route("/sair", methods=["POST"])
@login_required
def sair():
    if AcaoForm().validate_on_submit():
        logout_user()
        flash("Você saiu da sua conta.", "sucesso")
    return redirect(url_for("auth.entrar"))


@bp.route("/esqueci-a-senha", methods=["GET", "POST"])
def esqueci_senha():
    """Pede o link de redefinição. A resposta é a mesma exista a conta ou não."""
    if current_user.is_authenticated:
        return redirect(url_for("painel.index"))
    form = EsqueciSenhaForm()
    if form.validate_on_submit():
        contas.solicitar_redefinicao(form.email.data)
        session["email_redefinicao"] = contas.normalizar_email(form.email.data)
        return redirect(url_for("auth.link_enviado"))
    return render_template("auth/esqueci_senha.html", form=form)


@bp.route("/esqueci-a-senha/enviado")
def link_enviado():
    email = session.get("email_redefinicao")
    if not email:
        return redirect(url_for("auth.esqueci_senha"))
    return render_template("auth/link_enviado.html", email=email,
                           horas=contas.VALIDADE_LINK_SEGUNDOS // 3600)


@bp.route("/redefinir-senha/<token>", methods=["GET", "POST"])
def redefinir_senha(token: str):
    usuario = contas.usuario_do_token(token)
    if usuario is None:
        return render_template("auth/link_invalido.html"), 400
    form = RedefinirSenhaForm()
    if form.validate_on_submit():
        try:
            contas.redefinir_senha(usuario, form.senha.data)
        except RegraNegocioErro as erro:
            aplicar_erro(form, erro)
        else:
            session.clear()
            logout_user()
            flash("Senha alterada. Entre com a nova senha.", "sucesso")
            return redirect(url_for("auth.entrar"))
    return render_template("auth/redefinir_senha.html", form=form, email=usuario.email)
