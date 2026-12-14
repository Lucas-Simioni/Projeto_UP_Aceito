/* Cena das telas de acesso, feita de poeira de ouro. Dois modos, que se revezam a cada visita:
 *   - alianças: duas alianças entrelaçadas;
 *   - solitário: um anel de noivado com um diamante de pontos brancos que cintilam (mais perto do
 *     mouse, mais brilho).
 *
 * - As partículas das alianças correm devagar ao longo do aro; o resto é poeira solta no ar.
 * - Na primeira visita da sessão a poeira, espalhada, se junta e forma as alianças (uProgresso 0 → 1).
 * - O relógio da cena vem de sessionStorage: ao trocar de tela (entrar → criar conta) as alianças
 *   continuam do mesmo ponto, e a transição entre páginas fica contínua.
 * - Tudo é calculado na GPU; o JavaScript só atualiza três uniforms por quadro.
 */
import {
  BufferAttribute, BufferGeometry, Color, NormalBlending, PerspectiveCamera,
  Points, Scene, ShaderMaterial, WebGLRenderer,
} from "three";
import { criarAquarela } from "./aquarela.js";
import { criarFio } from "./fio.js";

const CHAVE_RELOGIO = "aceito:cena:inicio";

const VERTEX = /* glsl */ `
  uniform float uTempo;
  uniform float uProgresso;
  uniform float uEscalaPx;
  uniform vec2 uPonteiro;
  uniform vec3 uDesloc;     // posição da peça na tela (desktop: acima da assinatura)
  uniform float uModo;      // 0 = duas alianças, 1 = solitário (um anel só, centrado)
  uniform float uEscala;    // tamanho da peça (o solitário é um pouco menor, para a pedra caber)
  uniform vec2 uMouse;      // mouse em coordenadas do canvas (-1 a 1); longe = (9, 9)

  attribute vec3 aInicio;     // posição espalhada (antes de formar)
  attribute vec3 aDeslize;    // aro: (aliança 0/1, ângulo, raio do tubo) · poeira: posição no ar
  attribute vec4 aSorte;      // x: tamanho, y: fase, z: atraso, w: tom
  attribute float aTipo;      // 0 = poeira, 1 = aro, 2 = diamante, 3 = garras do solitário

  varying float vTom;
  varying float vAlfa;
  varying float vAnel;        // 0 = ouro amarelo, 1 = ouro mais quente, 2 = diamante, -1 = poeira
  varying float vCintila;     // brilho do diamante (0 a 1)

  const float RAIO = 1.0;
  const float ESPESSURA = .03;   // do lado de dentro ao de fora do aro
  const float LARGURA = .095;    // metade da largura da aliança (como uma aliança de verdade, não um fio)

  mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1.,0.,0., 0.,c,s, 0.,-s,c); }
  mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c,0.,-s, 0.,1.,0., s,0.,c); }

  vec3 posicaoNaAlianca(float qual, float angulo, vec3 tubo) {
    // As duas alianças ficam em planos perpendiculares e passam uma por dentro da outra.
    float sentido = qual < .5 ? 1. : -1.;
    // as partículas correm devagar ao longo do aro (no solitário também: o ouro "escorre" pelo anel)
    float a = angulo + uTempo * .07 * sentido;
    vec3 p = vec3(cos(a) * (RAIO + tubo.x), sin(a) * (RAIO + tubo.x), tubo.y);
    if (uModo > .5) {
      // solitário: um anel só, no centro
      return p;
    }
    if (qual < .5) {
      p.x -= .52;
    } else {
      p = rotX(.62) * p;
      p.x += .52;
    }
    return p;
  }

  void main() {
    vec3 destino;
    float tomAnel = aSorte.w;
    if (aTipo > 1.5) {
      // diamante e garras: posições fixas, já montadas no JavaScript
      destino = aDeslize;
      if (aTipo > 2.5) tomAnel = .45 + (aSorte.w - .5) * .3;
    } else if (aTipo > .5) {
      // Seção da aliança: uma faixa larga e fina (aDeslize.z = posição na espessura, de -1 a 1;
      // acima de 1 em módulo, poeira solta em volta). A posição na largura sai de aSorte.y.
      float solta = step(1., abs(aDeslize.z));
      float u = fract(aSorte.y * 13.7) * 2. - 1.;
      float largura = sign(u) * pow(abs(u), .75) * LARGURA * (1. + solta * 1.6);
      float radial = aDeslize.z * ESPESSURA;
      destino = posicaoNaAlianca(aDeslize.x, aDeslize.y, vec3(radial, largura, 0.));
      destino += .006 * vec3(sin(uTempo * .9 + aSorte.y * 40.), cos(uTempo * .7 + aSorte.y * 30.), 0.);
      // Luz de cima à esquerda: o lado iluminado do aro brilha, o outro fica em ouro velho;
      // as bordas da faixa pegam mais luz, como o bisel de uma aliança.
      float a = aDeslize.y + uTempo * .07 * (aDeslize.x < .5 ? 1. : -1.);
      // no solitário a luz corre devagar pelo aro, como quem gira o anel na mão
      float luz = .5 + .5 * cos(a - 2.2 + uModo * uTempo * .25);
      float bisel = smoothstep(.55, 1., abs(u));
      tomAnel = clamp(mix(.95, .42, luz) - bisel * .2 + (aSorte.w - .5) * .2 + solta * .1, .3, 1.);
    } else {
      destino = aDeslize;
      destino += vec3(
        sin(uTempo * .11 + aSorte.y * 12.) * .22,
        sin(uTempo * .07 + aSorte.y * 9.) * .3 + mod(uTempo * .015 + aSorte.y, 1.) * .4 - .2,
        cos(uTempo * .09 + aSorte.y * 7.) * .2
      );
    }

    if (aTipo > .5) destino *= uEscala;

    // Cada partícula chega no seu tempo: a forma aparece aos poucos, não de uma vez.
    float p = clamp((uProgresso - aSorte.z * .45) / .55, 0., 1.);
    p = 1. - pow(1. - p, 3.);
    vec3 pos = mix(aInicio, destino, p);

    // Inclinação da peça inteira + leve resposta ao ponteiro.
    mat3 giro = rotY(-.42 + uPonteiro.x * .22 + sin(uTempo * .05) * .06) * rotX(.42 - uPonteiro.y * .16);
    pos = giro * pos + uDesloc * p;

    vec4 mv = modelViewMatrix * vec4(pos, 1.);
    gl_Position = projectionMatrix * mv;

    float profundidade = -mv.z;
    float brilho = .55 + .45 * sin(uTempo * (1.2 + aSorte.y * 2.) + aSorte.y * 60.);
    // Diamante: cada ponto pisca no seu ritmo; perto do mouse pisca mais e mais forte.
    float cintila = 0.;
    if (aTipo > 1.5 && aTipo < 2.5) {
      vec2 tela = gl_Position.xy / gl_Position.w;
      float perto = 1. - smoothstep(.0, .32, distance(tela, uMouse));
      float faisca = step(.93, fract(aSorte.y * 31.7));  // só 1 em cada 14 pontos vira faísca
      // perto do mouse as faíscas acendem mais vezes (o pisca fica mais "largo") e mais fortes
      float piscaPerto = pow(.5 + .5 * sin(uTempo * (2.5 + aSorte.y * 5.) + aSorte.y * 90.), mix(10., 3., perto));
      cintila = clamp(piscaPerto * faisca * (.7 + perto * .6), 0., 1.);
    }
    vCintila = cintila;
    gl_PointSize = aSorte.x * uEscalaPx / profundidade * (1. + cintila * 4.);
    vTom = tomAnel;
    vAnel = aTipo > 2.5 ? 0. : aTipo > 1.5 ? 2. : aTipo > .5 ? aDeslize.x : -1.;
    float alfaBase = aTipo > 1.5 ? (aTipo > 2.5 ? .9 : .7) : aTipo > .5 ? .95 : .32;
    vAlfa = alfaBase * mix(.75, 1., brilho) * smoothstep(9., 3.5, profundidade) * mix(.35, 1., p);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform vec3 uCorPerola;
  uniform vec3 uCorSerenity;
  uniform vec3 uCorNoite;
  uniform vec3 uCorQuartzo;
  uniform vec3 uCorRosa;
  varying float vTom;
  varying float vAlfa;
  varying float vAnel;
  varying float vCintila;

  void main() {
    vec2 c = gl_PointCoord - .5;
    float d = length(c);
    if (d > .5) discard;
    // núcleo nítido + halo macio: parece luz, não bolinha
    float nucleo = smoothstep(.22, .0, d);
    float halo = smoothstep(.5, .1, d) * .45;
    vec3 cor = vTom < .55 ? mix(uCorPerola, uCorSerenity, vTom / .55)
                          : mix(uCorSerenity, uCorNoite, (vTom - .55) / .45);
    // A segunda aliança usa a segunda paleta (ouro mais quente), para as duas se distinguirem.
    if (vAnel > .5 && vAnel < 1.5) {
      cor = vTom < .55 ? mix(uCorPerola, uCorQuartzo, vTom / .55)
                       : mix(uCorQuartzo, uCorRosa, (vTom - .55) / .45);
    }
    float alfa = (nucleo + halo) * vAlfa;
    if (vAnel > 1.5) {
      // Diamante sobre papel claro: arestas em cinza-azulado (para a pedra aparecer), faces claras,
      // e as faíscas em branco com uma estrela de quatro pontas e halo azulado.
      cor = mix(vec3(.33, .40, .55), vec3(.80, .86, .95), vTom);
      float estrela = max(smoothstep(.07, .0, abs(c.x)) * smoothstep(.5, .0, abs(c.y)),
                          smoothstep(.07, .0, abs(c.y)) * smoothstep(.5, .0, abs(c.x)));
      float faisca = vCintila * max(smoothstep(.18, .0, d), estrela);
      // a faísca branca precisa de um contorno azulado para aparecer sobre o papel claro
      cor = mix(vec3(.42, .55, .82), vec3(1.), clamp(faisca * 1.6, 0., 1.) * step(.01, vCintila)) * step(.01, vCintila)
          + cor * (1. - step(.01, vCintila));
      alfa = vCintila > .01 ? clamp(faisca + halo * vCintila * .35, 0., 1.) : alfa;
    }
    gl_FragColor = vec4(cor, alfa);
  }
`;

function aleatorioNormal() {
  // Box–Muller: espessura do aro concentrada no centro, como um fio de luz.
  const u = 1 - Math.random(), v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// --------------------------------------------------------------------------- solitário

const DIAMANTE = { culeta: 1.05, cintura: 1.33, mesa: 1.48, raio: 0.31, raioMesa: 0.18 };

/** Um ponto do diamante (lapidação brilhante simplificada), com eixo em y, em cima do aro. */
function pontoDoDiamante() {
  const D = DIAMANTE, sorteio = Math.random(), ang = Math.random() * Math.PI * 2;
  const em = (r, y, a = ang) => [r * Math.cos(a), y, r * Math.sin(a)];
  if (sorteio < 0.32) {
    // arestas (escuras): 16 do pavilhão, 8 da coroa, cintura e borda da mesa
    const qual = Math.random();
    if (qual < 0.45) {
      const a = Math.floor(Math.random() * 16) * Math.PI / 8, t = Math.random();
      return [em(D.raio * t, D.culeta + (D.cintura - D.culeta) * t, a), Math.random() * 0.22];
    }
    if (qual < 0.75) {
      const k = Math.floor(Math.random() * 8), t = Math.random();
      const a = k * Math.PI / 4 + (Math.PI / 8) * (1 - t);
      return [em(D.raioMesa + (D.raio - D.raioMesa) * t, D.mesa - (D.mesa - D.cintura) * t, a), Math.random() * 0.22];
    }
    if (qual < 0.9) return [em(D.raio, D.cintura), Math.random() * 0.2];
    return [em(D.raioMesa, D.mesa), Math.random() * 0.2];
  }
  if (sorteio < 0.62) {
    const t = Math.sqrt(Math.random());  // pavilhão (cone até a culeta)
    return [em(D.raio * t, D.culeta + (D.cintura - D.culeta) * t), 0.45 + Math.random() * 0.4];
  }
  if (sorteio < 0.86) {
    const t = Math.random();             // coroa (tronco de cone até a mesa)
    return [em(D.raio - (D.raio - D.raioMesa) * t, D.cintura + (D.mesa - D.cintura) * t), 0.6 + Math.random() * 0.4];
  }
  return [em(D.raioMesa * Math.sqrt(Math.random()), D.mesa), 0.75 + Math.random() * 0.25];  // mesa
}

/** Garras: quatro hastes curtas de ouro que sobem do aro e prendem a pedra logo acima da cintura. */
function pontoDasGarras() {
  const k = Math.floor(Math.random() * 4), a = Math.PI / 4 + k * Math.PI / 2, t = Math.random();
  const r = 0.05 + (DIAMANTE.raio + 0.006 - 0.05) * Math.pow(t, 0.6);
  const y = 1.02 + (DIAMANTE.cintura + 0.03 - 1.02) * t;
  const j = () => (Math.random() - 0.5) * 0.009;
  return [r * Math.cos(a) + j(), y + j(), r * Math.sin(a) + j()];
}

function montarGeometria(total, fracaoAlianca, solitario = false) {
  const naAlianca = Math.floor(total * fracaoAlianca);
  const naPedra = solitario ? Math.floor(total * 0.2) : 0;
  const nasGarras = solitario ? Math.floor(total * 0.012) : 0;
  const inicio = new Float32Array(total * 3);
  const deslize = new Float32Array(total * 3);
  const sorte = new Float32Array(total * 4);
  const tipo = new Float32Array(total);

  for (let i = 0; i < total; i++) {
    // ponto de partida: uma nuvem larga, achatada, fora do quadro
    const r = 3 + Math.random() * 3.5, t = Math.random() * Math.PI * 2, f = Math.acos(2 * Math.random() - 1);
    inicio.set([r * Math.sin(f) * Math.cos(t) * 1.4, r * Math.cos(f) * .8, r * Math.sin(f) * Math.sin(t) - 1], i * 3);

    if (i < naPedra + nasGarras) {
      const pedra = i < naPedra;
      let tom;
      if (pedra) {
        const [pos, tomPedra] = pontoDoDiamante();
        deslize.set(pos, i * 3);
        tom = tomPedra;
      } else {
        deslize.set(pontoDasGarras(), i * 3);
        tom = Math.random();
      }
      tipo[i] = pedra ? 2 : 3;
      sorte.set([pedra ? 1.1 + Math.random() * 0.7 : 1.2 + Math.random() * 0.5, Math.random(), Math.random(), tom], i * 4);
      continue;
    }

    const ehAlianca = i < naPedra + nasGarras + naAlianca;
    tipo[i] = ehAlianca ? 1 : 0;
    if (ehAlianca) {
      // 92% formam a faixa da aliança; o resto é um brilho solto em volta (|z| > 1)
      const z = Math.random() < 0.92 ? Math.random() * 2 - 1 : (1.2 + Math.random() * 1.8) * (Math.random() < .5 ? -1 : 1);
      deslize.set([solitario ? 0 : i % 2, Math.random() * Math.PI * 2, z], i * 3);
    } else {
      // poeira mais densa perto das alianças, rarefeita nas bordas
      const rr = 1.2 + Math.pow(Math.random(), 1.6) * 3.2, tt = Math.random() * Math.PI * 2;
      deslize.set([Math.cos(tt) * rr * 1.3, (Math.random() - .5) * (1.2 + rr * .7), Math.sin(tt) * rr * .8 - .6], i * 3);
    }
    const grande = Math.random() < (ehAlianca ? 0.04 : 0.025);
    sorte.set([
      (ehAlianca ? 2.0 : 2.2) * (grande ? 2.4 : 0.5 + Math.random() * 0.8),
      Math.random(),
      Math.random(),
      // tom: do brilho ao ouro velho; a poeira fica nos tons claros
      ehAlianca ? 0.35 + Math.pow(Math.random(), 0.8) * 0.65 : Math.pow(Math.random(), 1.8) * 0.75,
    ], i * 4);
  }
  const g = new BufferGeometry();
  // "position" é exigido pelo three.js; o shader usa aInicio/aDeslize.
  g.setAttribute("position", new BufferAttribute(new Float32Array(total * 3), 3));
  g.setAttribute("aInicio", new BufferAttribute(inicio, 3));
  g.setAttribute("aDeslize", new BufferAttribute(deslize, 3));
  g.setAttribute("aSorte", new BufferAttribute(sorte, 4));
  g.setAttribute("aTipo", new BufferAttribute(tipo, 1));
  return g;
}

function relogioDaSessao() {
  try {
    let inicio = Number(sessionStorage.getItem(CHAVE_RELOGIO));
    if (!inicio) { inicio = Date.now(); sessionStorage.setItem(CHAVE_RELOGIO, String(inicio)); }
    return () => (Date.now() - inicio) / 1000;
  } catch {
    const inicio = performance.now();
    return () => (performance.now() - inicio) / 1000;
  }
}

const CHAVE_VARIANTE = "aceito:cena:variante";
const CHAVE_ULTIMA = "aceito:cena:ultima-variante";

/** Alianças ou solitário: troca a cada visita (sessão nova) e fica igual durante a sessão,
 *  para a cena não mudar ao passar de Entrar para Criar conta. */
export function varianteDaVisita() {
  try {
    let v = sessionStorage.getItem(CHAVE_VARIANTE);
    if (!v) {
      v = localStorage.getItem(CHAVE_ULTIMA) === "aliancas" ? "solitario" : "aliancas";
      sessionStorage.setItem(CHAVE_VARIANTE, v);
      localStorage.setItem(CHAVE_ULTIMA, v);
    }
    return v;
  } catch {
    return "aliancas";
  }
}

/** Cria a cena no canvas. Devolve null se o aparelho não tiver WebGL. */
const MODOS = {
  // telas de entrar / criar conta: peça grande, poeira no ar
  acesso: { aquarela: true, fio: true, total: [36000, 24000], fracao: 0.84, distancia: 5.6, desloc: [{ x: 0.05, y: 0.42, z: 0 }, { x: 0, y: 0.85, z: 0 }] },
  // convite do painel: só as alianças, pequenas, quase sem poeira
  convite: { total: [14000, 8000], fracao: 0.93, distancia: 4.3, desloc: [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }] },
};

export function criarCena(canvas, { movimentoReduzido, modo = "acesso", variante = "aliancas" }) {
  const cfg = MODOS[modo];
  const solitario = variante === "solitario";
  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: "low-power" });
  } catch {
    return null;
  }
  renderer.setClearColor(0x000000, 0);

  const compacto = window.matchMedia("(max-width: 900px)").matches;
  const total = cfg.total[compacto ? 1 : 0];
  const cena = new Scene();
  const camera = new PerspectiveCamera(34, 1, 0.1, 50);
  camera.position.set(0, 0, cfg.distancia);

  const uniforms = {
    uTempo: { value: 0 },
    uProgresso: { value: 1 },
    uEscalaPx: { value: 1 },
    uPonteiro: { value: { x: 0, y: 0 } },
    uDesloc: { value: { x: 0, y: 0, z: 0 } },
    uModo: { value: solitario ? 1 : 0 },
    uEscala: { value: solitario ? 0.8 : 1 },
    uMouse: { value: { x: 9, y: 9 } },
    // Alianças de ouro: as duas em dourado, uma em ouro amarelo e a outra um tom mais quente,
    // para se distinguirem. Do brilho (quase branco) ao ouro velho nas partes escuras.
    uCorPerola: { value: new Color("#fff6e0") },
    uCorSerenity: { value: new Color("#e3c274") },
    uCorNoite: { value: new Color("#a5792b") },
    uCorQuartzo: { value: new Color("#e8c27a") },
    uCorRosa: { value: new Color("#a87436") },
  };
  const material = new ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms,
    transparent: true, depthWrite: false, blending: NormalBlending, // fundo claro: somar cores estouraria para branco
  });
  const pontos = new Points(montarGeometria(total, solitario ? 0.6 : cfg.fracao, solitario), material);
  // Telas de acesso: a aquarela é desenhada antes, no mesmo canvas, e as alianças por cima.
  const fundo = cfg.aquarela ? criarAquarela(compacto) : null;
  if (fundo) renderer.autoClear = false;
  // Fio dourado em 3D, que atravessa a primeira aliança (ver fio.js).
  const fio = cfg.fio ? criarFio({ centroX: solitario ? 0 : -0.52, escala: solitario ? 0.8 : 1 }) : null;
  if (fio) cena.add(fio.fio);
  pontos.frustumCulled = false;
  cena.add(pontos);

  function ajustar() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Telas estreitas: afasta a câmera para as duas alianças caberem inteiras.
    camera.position.z = cfg.distancia * Math.max(1, 1.25 / camera.aspect);
    camera.updateProjectionMatrix();
    // Desktop: alianças no terço de cima, sobre a assinatura. Celular: no alto da faixa da cena.
    const desloc = cfg.desloc[compacto ? 1 : 0];
    // o solitário é mais alto (a pedra fica em cima): desce um pouco para caber na tela
    uniforms.uDesloc.value = solitario ? { x: desloc.x, y: desloc.y - (compacto ? 0.3 : 0.12), z: 0 } : desloc;
    uniforms.uEscalaPx.value = Math.max(h, 420) * dpr * 0.012;
    if (fundo) fundo.uniforms.uRes.value.set(w * dpr, h * dpr);
  }
  ajustar();
  new ResizeObserver(ajustar).observe(canvas);

  const tempo = relogioDaSessao();
  const alvo = { x: 0, y: 0 };
  if (!movimentoReduzido) {
    window.addEventListener("pointermove", (e) => {
      alvo.x = (e.clientX / window.innerWidth) * 2 - 1;
      alvo.y = (e.clientY / window.innerHeight) * 2 - 1;
      // posição do mouse no canvas, para o diamante cintilar mais perto dele
      const r = canvas.getBoundingClientRect();
      uniforms.uMouse.value = { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: 1 - ((e.clientY - r.top) / r.height) * 2 };
    }, { passive: true });
  }

  function desenhar() {
    const p = uniforms.uPonteiro.value;
    p.x += (alvo.x - p.x) * 0.035;
    p.y += (alvo.y - p.y) * 0.035;
    uniforms.uTempo.value = tempo();
    renderizar();
  }

  function renderizar() {
    if (fio) {
      // mesma inclinação e posição que o shader das alianças aplica (giro = rotY · rotX, depois uDesloc)
      const t = uniforms.uTempo.value, pt = uniforms.uPonteiro.value, d = uniforms.uDesloc.value;
      const prog = uniforms.uProgresso.value;
      fio.fio.rotation.set(0.42 - pt.y * 0.16, -0.42 + pt.x * 0.22 + Math.sin(t * 0.05) * 0.06, 0, "YXZ");
      fio.fio.position.set(d.x * prog, d.y * prog, d.z * prog);
      fio.uniforms.uProgresso.value = prog;
      fio.uniforms.uTempo.value = t;
      fio.fio.updateMatrixWorld();
      fio.uniforms.uCamera.value.copy(camera.position);
      fio.fio.worldToLocal(fio.uniforms.uCamera.value);
    }
    if (fundo) {
      fundo.uniforms.uTempo.value = uniforms.uTempo.value;
      renderer.clear();
      renderer.render(fundo.cena, fundo.camera);
    }
    renderer.render(cena, camera);
  }

  let rodando = false;
  function tocar() { if (!rodando && !movimentoReduzido) { rodando = true; renderer.setAnimationLoop(desenhar); } }
  function parar() { rodando = false; renderer.setAnimationLoop(null); }
  // Aba escondida não gasta bateria.
  let visivel = true;
  document.addEventListener("visibilitychange", () => (document.hidden ? parar() : visivel && tocar()));
  // Fora da tela (convite do painel depois de rolar) também não desenha.
  new IntersectionObserver(([e]) => {
    visivel = e.isIntersecting;
    if (visivel && !document.hidden) tocar(); else parar();
  }).observe(canvas);

  if (movimentoReduzido) {
    uniforms.uTempo.value = 12; // um quadro parado, já formado
    renderizar();
  } else {
    tocar();
  }

  return { uniforms, desenhar };
}
