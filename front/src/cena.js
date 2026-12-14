/* Cena das telas de acesso: duas alianças entrelaçadas feitas de poeira de luz.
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

  attribute vec3 aInicio;     // posição espalhada (antes de formar)
  attribute vec3 aDeslize;    // aro: (aliança 0/1, ângulo, raio do tubo) · poeira: posição no ar
  attribute vec4 aSorte;      // x: tamanho, y: fase, z: atraso, w: tom
  attribute float aTipo;      // 0 = poeira, 1 = aliança

  varying float vTom;
  varying float vAlfa;
  varying float vAnel;        // 0 = primeira aliança (ouro amarelo), 1 = segunda (ouro mais quente), -1 = poeira

  const float RAIO = 1.0;
  const float ESPESSURA = .03;   // do lado de dentro ao de fora do aro
  const float LARGURA = .095;    // metade da largura da aliança (como uma aliança de verdade, não um fio)

  mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1.,0.,0., 0.,c,s, 0.,-s,c); }
  mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c,0.,-s, 0.,1.,0., s,0.,c); }

  vec3 posicaoNaAlianca(float qual, float angulo, vec3 tubo) {
    // As duas alianças ficam em planos perpendiculares e passam uma por dentro da outra.
    float sentido = qual < .5 ? 1. : -1.;
    float a = angulo + uTempo * .07 * sentido;
    vec3 p = vec3(cos(a) * (RAIO + tubo.x), sin(a) * (RAIO + tubo.x), tubo.y);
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
    if (aTipo > .5) {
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
      float luz = .5 + .5 * cos(a - 2.2);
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
    gl_PointSize = aSorte.x * uEscalaPx / profundidade;
    vTom = tomAnel;
    vAnel = aTipo > .5 ? aDeslize.x : -1.;
    vAlfa = (aTipo > .5 ? .95 : .32) * mix(.75, 1., brilho) * smoothstep(9., 3.5, profundidade) * mix(.35, 1., p);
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
    if (vAnel > .5) {
      cor = vTom < .55 ? mix(uCorPerola, uCorQuartzo, vTom / .55)
                       : mix(uCorQuartzo, uCorRosa, (vTom - .55) / .45);
    }
    gl_FragColor = vec4(cor, (nucleo + halo) * vAlfa);
  }
`;

function aleatorioNormal() {
  // Box–Muller: espessura do aro concentrada no centro, como um fio de luz.
  const u = 1 - Math.random(), v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function montarGeometria(total, fracaoAlianca) {
  const naAlianca = Math.floor(total * fracaoAlianca);
  const inicio = new Float32Array(total * 3);
  const deslize = new Float32Array(total * 3);
  const sorte = new Float32Array(total * 4);
  const tipo = new Float32Array(total);

  for (let i = 0; i < total; i++) {
    // ponto de partida: uma nuvem larga, achatada, fora do quadro
    const r = 3 + Math.random() * 3.5, t = Math.random() * Math.PI * 2, f = Math.acos(2 * Math.random() - 1);
    inicio.set([r * Math.sin(f) * Math.cos(t) * 1.4, r * Math.cos(f) * .8, r * Math.sin(f) * Math.sin(t) - 1], i * 3);

    const ehAlianca = i < naAlianca;
    tipo[i] = ehAlianca ? 1 : 0;
    if (ehAlianca) {
      // 92% formam a faixa da aliança; o resto é um brilho solto em volta (|z| > 1)
      const z = Math.random() < 0.92 ? Math.random() * 2 - 1 : (1.2 + Math.random() * 1.8) * (Math.random() < .5 ? -1 : 1);
      deslize.set([i % 2, Math.random() * Math.PI * 2, z], i * 3);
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
      // tom: aliança vai do serenity ao azul-noite; a poeira fica no pérola/serenity, quase sem escuros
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

/** Cria a cena no canvas. Devolve null se o aparelho não tiver WebGL. */
const MODOS = {
  // telas de entrar / criar conta: peça grande, poeira no ar
  acesso: { aquarela: true, fio: true, total: [36000, 24000], fracao: 0.84, distancia: 5.6, desloc: [{ x: 0.05, y: 0.42, z: 0 }, { x: 0, y: 0.85, z: 0 }] },
  // convite do painel: só as alianças, pequenas, quase sem poeira
  convite: { total: [14000, 8000], fracao: 0.93, distancia: 4.3, desloc: [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }] },
};

export function criarCena(canvas, { movimentoReduzido, modo = "acesso" }) {
  const cfg = MODOS[modo];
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
  const pontos = new Points(montarGeometria(total, cfg.fracao), material);
  // Telas de acesso: a aquarela é desenhada antes, no mesmo canvas, e as alianças por cima.
  const fundo = cfg.aquarela ? criarAquarela(compacto) : null;
  if (fundo) renderer.autoClear = false;
  // Fio dourado em 3D, que atravessa a primeira aliança (ver fio.js).
  const fio = cfg.fio ? criarFio() : null;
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
    uniforms.uDesloc.value = cfg.desloc[compacto ? 1 : 0];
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
