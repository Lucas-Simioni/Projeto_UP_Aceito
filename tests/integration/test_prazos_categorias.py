"""Cor e prazo de definição das categorias pela interface; Próximas decisões no painel."""
from datetime import timedelta

from app.extensions import db
from app.models import Categoria
from app.services import datas
from tests.conftest import categoria, criar_despesa


def test_salvar_cor_e_prazo(logado, casal):
    prazo = datas.hoje() + timedelta(days=40)
    resposta = logado.post("/orcamento/nova", data={
        "nome": "Lua de mel", "valor_planejado": "", "definir_ate": prazo.isoformat(), "cor": "lavanda",
    })
    assert resposta.status_code == 302
    nova = db.session.scalar(db.select(Categoria).filter_by(nome="Lua de mel"))
    assert (nova.cor, nova.definir_ate) == ("lavanda", prazo)

    html = logado.get("/orcamento/").get_data(as_text=True)
    assert "linha-colorida" in html and "#f0ecf8" in html
    assert "Orçamento ainda a definir" in html
    assert prazo.strftime("%d/%m/%Y") in html


def test_cor_invalida_nao_e_gravada(logado, casal):
    logado.post("/orcamento/nova", data={"nome": "Bolo", "cor": "vermelho"})
    assert db.session.scalar(db.select(Categoria).filter_by(nome="Bolo")).cor is None


def test_sugerir_prazos_so_preenche_o_que_falta(logado, casal):
    buffet = categoria(casal)
    manual = datas.hoje() + timedelta(days=100)
    buffet.definir_ate = manual
    criar_despesa(casal, categoria(casal, "Local"))   # Local já definida: não recebe prazo
    db.session.commit()

    html = logado.post("/orcamento/sugerir-prazos", follow_redirects=True).get_data(as_text=True)
    assert "Prazos sugeridos para 6 categorias." in html
    assert categoria(casal).definir_ate == manual
    assert categoria(casal, "Local").definir_ate is None
    assert categoria(casal, "Música").definir_ate is not None

    html = logado.post("/orcamento/sugerir-prazos", follow_redirects=True).get_data(as_text=True)
    assert "Todas as categorias já têm prazo ou já estão definidas." in html


def test_painel_mostra_proximas_decisoes_e_prazo_vencido(logado, casal):
    html = logado.get("/painel").get_data(as_text=True)
    assert "Próximas decisões" in html and "Sugerir prazos" in html

    categoria(casal, "Música").definir_ate = datas.hoje() - timedelta(days=3)
    categoria(casal, "Trajes").definir_ate = datas.hoje() + timedelta(days=10)
    db.session.commit()
    html = logado.get("/painel").get_data(as_text=True)
    assert "O prazo para definir Música venceu em" in html
    assert "Prazo vencido há 3 dias" in html and "Faltam 10 dias" in html
    assert html.index("Música") < html.index("Trajes")
    assert "decisao-critico" in html


def test_categoria_definida_sai_das_decisoes(logado, casal):
    musica = categoria(casal, "Música")
    musica.definir_ate = datas.hoje() - timedelta(days=3)
    db.session.commit()
    criar_despesa(casal, musica)
    html = logado.get("/painel").get_data(as_text=True)
    assert "O prazo para definir Música venceu" not in html
