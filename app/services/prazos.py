"""Prazos de definição por categoria e cores das categorias.

Cada categoria pode ter uma data limite para ser definida (fornecedor contratado). A categoria
conta como definida quando tem pelo menos uma despesa registrada. Prazo vencido sem definição
é um atraso: aparece em vermelho, como parcela atrasada.
"""
import unicodedata
from dataclasses import dataclass
from datetime import date, timedelta

from app.services.datas import somar_meses

# Antecedência comum no mercado (meses antes do casamento) para fechar cada tipo de fornecedor.
# Chave: nome da categoria sem acento e em minúsculas.
MESES_ANTES = {
    "local": 12,
    "buffet": 10,
    "fotografia e video": 9,
    "fotografia": 9,
    "video": 9,
    "decoracao": 6,
    "musica": 6,
    "banda": 6,
    "dj": 6,
    "assessoria": 10,
    "cerimonial": 10,
    "trajes": 4,
    "vestido": 6,
    "convites e papelaria": 3,
    "convites": 3,
    "bolo e doces": 3,
    "outros": 2,
}
MESES_PADRAO = 3
ANTECEDENCIA_MINIMA = timedelta(days=14)   # prazo sugerido nunca fica para trás nem para amanhã
DIAS_ATENCAO = 30                          # a menos de 30 dias o prazo vira atenção


def _chave(nome: str) -> str:
    sem_acento = unicodedata.normalize("NFKD", nome).encode("ascii", "ignore").decode()
    return " ".join(sem_acento.lower().split())


def sugerir_prazo(nome_categoria: str, data_casamento: date, hoje: date) -> date:
    meses = MESES_ANTES.get(_chave(nome_categoria), MESES_PADRAO)
    sugerido = somar_meses(data_casamento, -meses)
    minimo = hoje + ANTECEDENCIA_MINIMA
    return max(sugerido, min(minimo, data_casamento))


class SituacaoPrazo:
    DEFINIDA = "Definida"
    NO_PRAZO = "No prazo"
    PERTO = "Prazo próximo"
    ATRASADA = "Prazo vencido"


@dataclass(frozen=True)
class Prazo:
    data: date
    situacao: str
    dias: int   # dias até o prazo (negativo: dias de atraso)

    @property
    def texto(self) -> str:
        if self.situacao == SituacaoPrazo.DEFINIDA:
            return "Definida"
        if self.dias < 0:
            n = -self.dias
            return f"Prazo vencido há {n} {'dia' if n == 1 else 'dias'}"
        if self.dias == 0:
            return "Definir hoje"
        if self.dias <= DIAS_ATENCAO:
            return "Falta 1 dia" if self.dias == 1 else f"Faltam {self.dias} dias"
        return "No prazo"


def avaliar_prazo(definir_ate: date | None, definida: bool, hoje: date) -> Prazo | None:
    if definir_ate is None:
        return None
    dias = (definir_ate - hoje).days
    if definida:
        situacao = SituacaoPrazo.DEFINIDA
    elif dias < 0:
        situacao = SituacaoPrazo.ATRASADA
    elif dias <= DIAS_ATENCAO:
        situacao = SituacaoPrazo.PERTO
    else:
        situacao = SituacaoPrazo.NO_PRAZO
    return Prazo(definir_ate, situacao, dias)


# --------------------------------------------------------------------------- cores

# Tons pastel para a linha de cada categoria. Sem vermelho nem rosa forte: o vermelho é do atraso.
# (fundo da linha, marca à esquerda)
CORES = {
    "azul": ("Azul", "#eaf0fa", "#9fb5dc"),
    "lavanda": ("Lavanda", "#f0ecf8", "#b7a8d9"),
    "rosa": ("Rosa", "#fbeef0", "#e2b0ba"),
    "pessego": ("Pêssego", "#fdf0e6", "#efbf98"),
    "manteiga": ("Manteiga", "#fbf6e2", "#e3cf86"),
    "menta": ("Menta", "#e9f6f0", "#93cdb3"),
    "salvia": ("Sálvia", "#eef2e8", "#a9bd95"),
    "areia": ("Areia", "#f5f0e8", "#cbb99c"),
}


def cor_valida(chave: str | None) -> str | None:
    return chave if chave in CORES else None
