"""UC04 Gerenciar categorias (tela T05 – Orçamento)."""
from flask import Blueprint, flash, g, redirect, render_template, url_for

from app.controllers.comum import aplicar_erro, casamento_obrigatorio, obter_categoria
from app.forms import AcaoForm, CategoriaForm
from app.services import categorias as servico
from app.services import orcamento, prazos
from app.services.datas import hoje as hoje_local
from app.services.dinheiro import somar
from app.services.erros import RegraNegocioErro
from app.services.mensagens import mensagem, mensagem_exclusao

bp = Blueprint("categorias", __name__, url_prefix="/orcamento")


@bp.route("/")
@casamento_obrigatorio
def lista():
    casamento = g.casamento
    resumos = servico.resumir(servico.carregar_categorias(casamento))
    totais = {
        "planejado": somar(r.planejado for r in resumos),
        "contratado": somar(r.contratado for r in resumos),
        "pago": somar(r.pago for r in resumos),
    }
    totais["nao_alocado"] = casamento.orcamento_total - totais["planejado"]
    hoje = hoje_local()
    prazos_por_categoria = {
        r.categoria.id: prazos.avaliar_prazo(r.categoria.definir_ate, r.categoria.definida(), hoje) for r in resumos
    }
    return render_template(
        "categorias/lista.html",
        casamento=casamento,
        resumos=resumos,
        prazos=prazos_por_categoria,
        cores=prazos.CORES,
        sem_prazo=any(not r.categoria.definir_ate and not r.categoria.definida() for r in resumos),
        totais=totais,
        planejado_excedente=orcamento.alerta_planejado(totais["planejado"], casamento.orcamento_total),
        orcamento_excedente=orcamento.alerta_orcamento(totais["contratado"], casamento.orcamento_total),
    )


@bp.route("/nova", methods=["GET", "POST"])
@casamento_obrigatorio
def nova():
    return _formulario(None)


@bp.route("/<int:categoria_id>/editar", methods=["GET", "POST"])
@casamento_obrigatorio
def editar(categoria_id):
    return _formulario(obter_categoria(categoria_id))


def _formulario(categoria):
    form = CategoriaForm(obj=categoria)
    if form.validate_on_submit():
        try:
            servico.salvar_categoria(g.casamento, categoria, nome=form.nome.data,
                                     valor_planejado=form.valor_planejado.data,
                                     definir_ate=form.definir_ate.data, cor=form.cor.data)
        except RegraNegocioErro as erro:
            aplicar_erro(form, erro)
        else:
            flash(mensagem("S01"), "sucesso")
            return redirect(url_for("categorias.lista"))
    return render_template("categorias/form.html", form=form, categoria=categoria, cores=prazos.CORES)


@bp.route("/sugerir-prazos", methods=["POST"])
@casamento_obrigatorio
def sugerir_prazos():
    """Preenche datas limite comuns no mercado, a partir da data do casamento, onde ainda não há prazo."""
    if AcaoForm().validate_on_submit():
        n = servico.sugerir_prazos(g.casamento, hoje_local())
        if n:
            flash(f"Prazos sugeridos para {n} {'categoria' if n == 1 else 'categorias'}. Ajuste em Editar se precisar.", "sucesso")
        else:
            flash("Todas as categorias já têm prazo ou já estão definidas.", "info")
    return redirect(url_for("categorias.lista"))


@bp.route("/<int:categoria_id>/excluir", methods=["POST"])
@casamento_obrigatorio
def excluir(categoria_id):
    categoria = obter_categoria(categoria_id)
    if AcaoForm().validate_on_submit():
        nome = categoria.nome
        try:
            servico.excluir_categoria(categoria)
        except RegraNegocioErro as erro:
            flash(erro.mensagem, "erro")
        else:
            flash(mensagem_exclusao(f"Categoria {nome}", feminino=True), "sucesso")
    return redirect(url_for("categorias.lista"))
