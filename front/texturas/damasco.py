"""Gera o papel em alto-relevo (damasco) do fundo do Aceito!.

Desenho: treliça em ogiva (o arco duplo clássico do damasco), uma linha de pérolas por dentro,
uma flor de seis pétalas com folhas em volta no centro de cada ogiva. O relevo é feito com duas
cópias deslocadas do mesmo desenho: luz (branco) acima e à esquerda, sombra (azul-tinta bem
transparente) abaixo e à direita, sobre o fundo do papel. Sem filtros: leve para o navegador.
"""
import math, sys

W, H = 200, 280

def ogiva():
    # Lado esquerdo e direito de uma célula: do topo (W/2,0) até a base (W/2,H) passando pelas bordas.
    e = f"M{W/2},0 C{W/2},{H*.2} 0,{H*.24} 0,{H/2} C0,{H*.76} {W/2},{H*.8} {W/2},{H}"
    d = f"M{W/2},0 C{W/2},{H*.2} {W},{H*.24} {W},{H/2} C{W},{H*.76} {W/2},{H*.8} {W/2},{H}"
    return [e, d]

def ogiva_interna(k=0.12):
    cx, cy = W/2, H/2
    def esc(x, y): return cx + (x-cx)*(1-k), cy + (y-cy)*(1-k*.6)
    pts_e = [(W/2,0),(W/2,H*.2),(0,H*.24),(0,H/2),(0,H*.76),(W/2,H*.8),(W/2,H)]
    pe = [esc(*p) for p in pts_e]
    pd = [esc(W-x, y) for x, y in pts_e]
    f = lambda p: f"M{p[0][0]:.1f},{p[0][1]:.1f} C{p[1][0]:.1f},{p[1][1]:.1f} {p[2][0]:.1f},{p[2][1]:.1f} {p[3][0]:.1f},{p[3][1]:.1f} C{p[4][0]:.1f},{p[4][1]:.1f} {p[5][0]:.1f},{p[5][1]:.1f} {p[6][0]:.1f},{p[6][1]:.1f}"
    return [f(pe), f(pd)]

def petala(cx, cy, ang, comp, larg):
    a = math.radians(ang)
    ux, uy = math.cos(a), math.sin(a)
    px, py = -uy, ux
    tx, ty = cx + ux*comp, cy + uy*comp
    c1 = (cx + ux*comp*.35 + px*larg, cy + uy*comp*.35 + py*larg)
    c2 = (cx + ux*comp*.35 - px*larg, cy + uy*comp*.35 - py*larg)
    c1b = (tx + px*larg*.35, ty + py*larg*.35)
    c2b = (tx - px*larg*.35, ty - py*larg*.35)
    return (f"M{cx:.1f},{cy:.1f} C{c1[0]:.1f},{c1[1]:.1f} {c1b[0]:.1f},{c1b[1]:.1f} {tx:.1f},{ty:.1f} "
            f"C{c2b[0]:.1f},{c2b[1]:.1f} {c2[0]:.1f},{c2[1]:.1f} {cx:.1f},{cy:.1f}Z")

def flor(cx, cy, r=1.0):
    ps = [petala(cx, cy, -90 + i*60, 22*r, 8*r) for i in range(6)]
    folhas = [petala(cx, cy, a, 40*r, 7*r) for a in (-60, -120, 60, 120)]
    if r > 1:
        # segunda coroa: pétalas finas entre as grandes e folhas longas no eixo vertical
        folhas += [petala(cx, cy, -60 + i*60, 30*r, 3.2*r) for i in range(6)]
        folhas += [petala(cx, cy, a, 52*r, 5*r) for a in (-90, 90)]
    gavinhas = []
    for s in (-1, 1):
        gavinhas.append(f"M{cx + s*10*r:.1f},{cy + 26*r:.1f} C{cx + s*28*r:.1f},{cy + 40*r:.1f} {cx + s*40*r:.1f},{cy + 18*r:.1f} {cx + s*30*r:.1f},{cy + 8*r:.1f} "
                        f"C{cx + s*24*r:.1f},{cy + 2*r:.1f} {cx + s*18*r:.1f},{cy + 10*r:.1f} {cx + s*24*r:.1f},{cy + 14*r:.1f}")
        gavinhas.append(f"M{cx + s*10*r:.1f},{cy - 26*r:.1f} C{cx + s*28*r:.1f},{cy - 40*r:.1f} {cx + s*40*r:.1f},{cy - 18*r:.1f} {cx + s*30*r:.1f},{cy - 8*r:.1f} "
                        f"C{cx + s*24*r:.1f},{cy - 2*r:.1f} {cx + s*18*r:.1f},{cy - 10*r:.1f} {cx + s*24*r:.1f},{cy - 14*r:.1f}")
    return ps, folhas, gavinhas

def desenho():
    traco = []
    preench = []
    traco += ogiva()
    pontos = ogiva_interna()
    pf, ff, gav = flor(W/2, H/2, 1.35)
    preench += pf
    traco += ff + gav
    # flores menores nos encontros da treliça (cantos e meio das laterais), repetidas para emendar o ladrilho
    for (x, y) in [(0, 0), (W, 0), (0, H), (W, H)]:
        p2, f2, _ = flor(x, y, .55)
        preench += p2; traco += f2
    for (x, y) in [(0, H/2), (W, H/2)]:
        preench.append(f"M{x-3},{y} a3,3 0 1,0 6,0 a3,3 0 1,0 -6,0")
    miolo = f"M{W/2-4},{H/2} a4,4 0 1,0 8,0 a4,4 0 1,0 -8,0"
    return traco, pontos, preench, miolo

def svg(cor_luz, cor_sombra, fundo=None):
    traco, pontos, preench, miolo = desenho()
    def camada(cor, dx, dy, op):
        t = "".join(f'<path d="{d}"/>' for d in traco)
        pt = "".join(f'<path d="{d}"/>' for d in pontos)
        pr = "".join(f'<path d="{d}"/>' for d in preench)
        return (f'<g transform="translate({dx} {dy})" opacity="{op}">'
                f'<g fill="none" stroke="{cor}" stroke-width="1.4" stroke-linecap="round">{t}</g>'
                f'<g fill="none" stroke="{cor}" stroke-width="2" stroke-linecap="round" stroke-dasharray="0 6">{pt}</g>'
                f'<g fill="{cor}">{pr}<path d="{miolo}"/></g></g>')
    bg = f'<rect width="{W}" height="{H}" fill="{fundo}"/>' if fundo else ""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">{bg}'
            + camada(cor_sombra, .8, 1, 1) + camada(cor_luz, -.8, -1, 1) + '</svg>')

if __name__ == "__main__":
    # uso: python damasco.py app/static/img/papel-damasco.svg
    open(sys.argv[1], "w").write(svg("rgba(255,255,255,.7)", "rgba(30,42,68,.055)"))
