"""Calendário de parcelas e prazos (visão mensal da tela de parcelas).

Monta as semanas de um mês (domingo a sábado, como no calendário brasileiro de parede) e
coloca em cada dia as parcelas que vencem nele e os prazos de definição de categorias.
Só organiza o que já existe: nenhum valor é calculado aqui além de somas do mês.
"""
import calendar
from dataclasses import dataclass, field
from datetime import date

from app.services import parcelamento, prazos
from app.services.dinheiro import somar

MESES = ("janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto",
         "setembro", "outubro", "novembro", "dezembro")
DIAS_CURTOS = ("dom", "seg", "ter", "qua", "qui", "sex", "sáb")


@dataclass
class Dia:
    data: date
    do_mes: bool
    hoje: bool
    parcelas: list = field(default_factory=list)
    prazos: list = field(default_factory=list)   # (categoria, Prazo)

    @property
    def vazio(self) -> bool:
        return not self.parcelas and not self.prazos

    @property
    def tem_atraso(self) -> bool:
        return any(s == parcelamento.SituacaoParcela.ATRASADA for _, s in self.parcelas) or any(
            pz.situacao == prazos.SituacaoPrazo.ATRASADA for _, pz in self.prazos)


@dataclass
class Mes:
    ano: int
    mes: int
    semanas: list[list[Dia]]
    total: object
    pago: object
    atrasado: object

    @property
    def titulo(self) -> str:
        return f"{MESES[self.mes - 1].capitalize()} de {self.ano}"

    @property
    def chave(self) -> str:
        return f"{self.ano:04d}-{self.mes:02d}"

    @property
    def anterior(self) -> str:
        return f"{self.ano - 1:04d}-12" if self.mes == 1 else f"{self.ano:04d}-{self.mes - 1:02d}"

    @property
    def proximo(self) -> str:
        return f"{self.ano + 1:04d}-01" if self.mes == 12 else f"{self.ano:04d}-{self.mes + 1:02d}"

    @property
    def dias_com_algo(self) -> list[Dia]:
        return [d for semana in self.semanas for d in semana if d.do_mes and not d.vazio]


def ler_mes(texto: str | None, padrao: date) -> tuple[int, int]:
    """'2027-02' -> (2027, 2). Valor inválido ou fora de 2000–2100 cai no mês padrão."""
    try:
        ano, mes = (int(p) for p in (texto or "").split("-"))
        if 2000 <= ano <= 2100 and 1 <= mes <= 12:
            return ano, mes
    except ValueError:
        pass
    return padrao.year, padrao.month


def montar_mes(ano: int, mes: int, parcelas, categorias, hoje: date) -> Mes:
    semanas_datas = calendar.Calendar(firstweekday=6).monthdatescalendar(ano, mes)
    dias = {d: Dia(d, d.month == mes, d == hoje) for semana in semanas_datas for d in semana}

    do_mes = []
    for p in parcelas:
        dia = dias.get(p.data_vencimento)
        if dia is not None:
            dia.parcelas.append((p, p.situacao(hoje)))
        if (p.data_vencimento.year, p.data_vencimento.month) == (ano, mes):
            do_mes.append(p)

    for c in categorias:
        pz = prazos.avaliar_prazo(c.definir_ate, c.definida(), hoje)
        if pz and pz.data in dias:
            dias[pz.data].prazos.append((c, pz))

    return Mes(
        ano=ano, mes=mes,
        semanas=[[dias[d] for d in semana] for semana in semanas_datas],
        total=somar(p.valor for p in do_mes),
        pago=somar(p.valor for p in do_mes if p.paga),
        atrasado=somar(p.valor for p in do_mes
                       if p.situacao(hoje) == parcelamento.SituacaoParcela.ATRASADA),
    )
