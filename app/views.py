"""Filtros e funções globais do Jinja2 (só formatação: nenhuma regra de negócio aqui)."""
from datetime import date

from flask import Flask

from app.forms import AcaoForm
from app.services.dinheiro import formatar_moeda, formatar_numero
from app.services.mensagens import mensagem

MESES = ("jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez")

# Tom visual de cada situação: ok (verde), atencao (amarelo), estouro (laranja queimado),
# critico (vermelho, só para o que está atrasado), neutro (cinza).
TOM_SITUACAO = {
    "Paga": "ok",
    "Quitada": "ok",
    "Em dia": "neutro",
    "Dentro do planejado": "ok",
    "Confirmado": "ok",
    "Contratado": "ok",
    "Atenção": "atencao",
    "Vence em breve": "atencao",
    "Pendente": "neutro",
    "Orçamento": "neutro",
    "Atrasada": "critico",
    "Com parcela atrasada": "critico",
    "Acima do planejado": "estouro",
    "Orçamento ainda a definir": "neutro",
    "Recusado": "critico",
    "Descartado": "apagado",
}


# Prazos de definição: vencido é atraso (vermelho); perto do prazo, atenção.
TOM_PRAZO = {"Definida": "ok", "No prazo": "neutro", "Prazo próximo": "atencao", "Prazo vencido": "critico"}


def data_br(valor: date | None) -> str:
    return valor.strftime("%d/%m/%Y") if valor else "—"


DIAS_SEMANA = ("segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado", "domingo")
MESES_EXTENSO = ("janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto",
                 "setembro", "outubro", "novembro", "dezembro")


def data_extenso(valor: date | None, com_dia_semana: bool = True) -> str:
    """Data como num convite: “Sábado, 13 de novembro de 2027”."""
    if not valor:
        return "—"
    texto = f"{valor.day} de {MESES_EXTENSO[valor.month - 1]} de {valor.year}"
    if valor.day == 1:
        texto = "1º" + texto[1:]
    return f"{DIAS_SEMANA[valor.weekday()].capitalize()}, {texto}" if com_dia_semana else texto


def plural(n: int, singular: str, plural_: str, nenhum: str | None = None) -> str:
    """“1 fornecedor”, “3 fornecedores”, “nenhum fornecedor” (em vez de “fornecedor(es)”)."""
    if n == 0 and nenhum:
        return nenhum
    return f"{n} {singular if n == 1 else plural_}"


def data_curta(valor: date | None) -> str:
    return f"{valor.day:02d} {MESES[valor.month - 1]}" if valor else "—"


def moeda(valor) -> str:
    return "—" if valor is None else formatar_moeda(valor)


def registrar_auxiliares_de_template(app: Flask) -> None:
    app.jinja_env.filters.update(
        moeda=moeda,
        numero=formatar_numero,
        data_br=data_br,
        data_curta=data_curta,
        data_extenso=data_extenso,
        plural=plural,
        tom=lambda situacao: TOM_SITUACAO.get(situacao, "neutro"),
        tom_prazo=lambda situacao: TOM_PRAZO.get(situacao, "neutro"),
    )
    app.jinja_env.globals.update(mensagem=mensagem)

    @app.context_processor
    def tema_do_casal():
        # Telas do casal usam a paleta escolhida em Meu casamento; telas de acesso, a da marca.
        from flask_login import current_user
        from app.services import temas
        casamento = getattr(current_user, "casamento", None) if current_user.is_authenticated else None
        tema = temas.tema_do(casamento)
        return {"tema_atual": tema, "tema_chave": temas.tema_valido(getattr(casamento, "tema", None))}

    @app.context_processor
    def formulario_de_acao():
        # Um formulário só com CSRF, reaproveitado pelos botões Excluir / Estornar / RSVP.
        return {"form_acao": AcaoForm()}
