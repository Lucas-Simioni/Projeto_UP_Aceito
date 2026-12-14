"""Temas do casal: paletas prontas para as telas do app (Meu casamento → Tema).

Cada tema troca as variáveis de cor de app.css. Todas as paletas foram conferidas para
contraste WCAG AA: texto branco no botão ≥ 4,5:1, cor de texto do casal ≥ 4,5:1 no branco,
ícones e bordas ≥ 3:1 (docs/arquitetura.md). O vermelho de atraso, o laranja de estouro e o
dourado dos fios não mudam: significam a mesma coisa em qualquer tema.
"""
from dataclasses import dataclass


@dataclass(frozen=True)
class Tema:
    nome: str
    descricao: str
    principal: str      # botões, links, foco (branco por cima)
    medio: str          # ícones e bordas
    claro: str          # destaques suaves
    suave: str          # hover, fundos de apoio
    decorativo: str     # cena, fios, gráfico (não é cor de texto)
    ceu: str            # fundo da página
    casal: str          # brilho do convite e segunda aliança
    casal_texto: str    # contagem regressiva, ícones do convite
    casal_fio: str      # fios do convite

    def principal_escuro(self) -> str:
        r, g, b = (int(self.principal[i:i + 2], 16) for i in (1, 3, 5))
        return "#{:02x}{:02x}{:02x}".format(*(round(c * .85) for c in (r, g, b)))

    def variaveis(self) -> dict[str, str]:
        return {
            "--azul": self.principal, "--azul-texto": self.principal, "--azul-escuro": self.principal_escuro(),
            "--serenity": self.decorativo, "--serenity-medio": self.medio, "--borda-campo": self.medio,
            "--serenity-claro": self.claro, "--serenity-suave": self.suave, "--ceu": self.ceu,
            "--quartzo": self.casal, "--rosa": self.casal_texto, "--rosa-fio": self.casal_fio,
        }


PADRAO = "serenity"

TEMAS: dict[str, Tema] = {
    "serenity": Tema("Serenity", "Azul serenity e quartzo-rosa",
                     "#3f578a", "#7186b0", "#e3eaf5", "#eef2f9", "#92a8d1", "#f2f5fa", "#f7cac9", "#a2556a", "#ebc3c6"),
    "rose": Tema("Rosé", "Rosé antigo e champanhe",
                 "#8a4256", "#b3778a", "#f5e4e9", "#faf0f3", "#e3b4c1", "#faf5f6", "#ecdcb8", "#8a6a37", "#e3d1ab"),
    "lavanda": Tema("Lavanda", "Lavanda e rosa-claro",
                    "#5a4a8a", "#8a7bb5", "#ebe6f6", "#f4f1fa", "#b7a8d9", "#f6f4fa", "#f3d3dc", "#9b4d63", "#ecc6d1"),
    "salvia": Tema("Sálvia", "Verde-sálvia e pêssego",
                   "#4a5a37", "#7c8f66", "#e7eddf", "#f1f4ec", "#a9bd95", "#f5f6f1", "#f1d9c7", "#94553a", "#ead0bd"),
    "champanhe": Tema("Champanhe", "Champanhe e blush",
                      "#6b5735", "#a08a5c", "#f1eadb", "#f8f4ec", "#d8c49a", "#f8f6f1", "#ebccd2", "#9b4d63", "#e8c4cb"),
    "marinho": Tema("Marinho", "Azul-marinho e dourado",
                    "#1f2f55", "#5d749f", "#e2e7f1", "#eef1f7", "#7f95bf", "#f3f4f7", "#efdcae", "#86652f", "#e0cc9c"),
}


def tema_valido(chave: str | None) -> str:
    return chave if chave in TEMAS else PADRAO


def tema_do(casamento) -> Tema:
    return TEMAS[tema_valido(getattr(casamento, "tema", None))]
