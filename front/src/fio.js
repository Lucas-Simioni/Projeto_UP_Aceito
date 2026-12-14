/* Fio dourado das telas de acesso, em 3D, no mesmo espaço das alianças.
 *
 * O fio passa POR DENTRO da primeira aliança: entra pela frente do lado esquerdo do aro e sai por
 * trás do lado direito (a profundidade z troca de sinal no meio do anel). Como ele é desenhado antes
 * das partículas e grava profundidade, o pedaço de aliança que está na frente cobre o fio, e o fio
 * cobre o pedaço que está atrás: o entrelaçado aparece sozinho.
 *
 * Na primeira visita ele se desenha da esquerda para a direita junto com a formação das alianças.
 */
import { CatmullRomCurve3, Mesh, ShaderMaterial, TubeGeometry, Vector3 } from "three";

const VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vLocal;
  void main() {
    vUv = uv;
    vLocal = position;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;

const FRAG = /* glsl */ `
  uniform float uProgresso;
  uniform float uTempo;
  uniform vec3 uCamera;   // posição da câmera no espaço da peça
  uniform float uCentroX; // centro do anel que o fio atravessa
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vLocal;
  void main() {
    // Onde o fio passa por trás do aro da primeira aliança, quase some: a poeira de ouro é rala
    // demais para esconder um fio contínuo sozinha. (Mesma geometria do shader das alianças.)
    // Raio da câmera até este ponto do fio: onde ele cruza o plano da aliança (z = 0)?
    vec3 dir = vLocal - uCamera;
    float t = -uCamera.z / dir.z;
    vec2 cruza = (uCamera + dir * t).xy;
    float aro = abs(length(cruza - vec2(uCentroX, 0.)) - 1.);
    float atras = (1. - smoothstep(.04, .09, aro)) * smoothstep(-.03, -.1, vLocal.z) * step(0., t) * step(t, 1.);
    // desenha-se da esquerda para a direita; as pontas somem suavemente nas bordas da tela
    // a ponta que se desenha anda pela parte visível do fio (x de -4,5 a 4,5), não pelo comprimento todo
    float limite = mix(-4.5, 4.8, uProgresso);
    float feito = uProgresso >= 1. ? 1. : smoothstep(limite, limite - .5, vLocal.x);
    if (feito < .01) discard;
    // metal: luz de cima à esquerda, brilho que corre devagar ao longo do fio
    float luz = clamp(dot(vNormal, normalize(vec3(-.4, .7, .6))), 0., 1.);
    float corrida = pow(.5 + .5 * sin(vUv.x * 40. - uTempo * .6), 8.) * .35;
    vec3 ouroVelho = vec3(.62, .46, .2), ouro = vec3(.86, .7, .38), brilho = vec3(1., .94, .78);
    vec3 cor = mix(ouroVelho, ouro, luz);
    cor = mix(cor, brilho, pow(luz, 6.) * .7 + corrida);
    gl_FragColor = vec4(cor, mix(1., .12, atras));
  }
`;

/** Curva em coordenadas da peça (o anel atravessado está centrado em x = centroX, raio 1, no plano XY). */
function curva(centroX) {
  const pontos = [];
  // Bem mais longo que a tela: com a peça inclinada pelo mouse, ou em telas largas, as pontas
  // nunca aparecem (antes, de -4,6 a 4,6, a ponta surgia dentro do quadro).
  for (let i = 0; i <= 160; i++) {
    const x = -13 + (26 * i) / 160;
    const y = -0.22 + 0.42 * Math.sin(1.05 * x + 0.9) - 0.05 * x;
    // frente (z > 0) à esquerda do centro da aliança 1, atrás (z < 0) à direita
    const z = 0.42 * Math.tanh(-(x - centroX) * 2.2) - 0.08;
    pontos.push(new Vector3(x, y, z));
  }
  return new CatmullRomCurve3(pontos);
}

export function criarFio({ centroX = -0.52, escala = 1 } = {}) {
  const uniforms = { uProgresso: { value: 1 }, uTempo: { value: 0 }, uCamera: { value: new Vector3() }, uCentroX: { value: centroX } };
  const material = new ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, depthWrite: true, transparent: true });
  const fio = new Mesh(new TubeGeometry(curva(centroX), 1100, 0.0055 / escala, 8, false), material);
  fio.scale.setScalar(escala);
  fio.frustumCulled = false;
  fio.renderOrder = -1; // antes das partículas, para gravar a profundidade
  return { fio, uniforms };
}
