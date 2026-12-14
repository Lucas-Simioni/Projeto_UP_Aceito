/* Fundo das telas de acesso: aquarela serenity sobre papel. (O fio dourado é 3D, em fio.js,
 * para poder passar por dentro das alianças.)
 *
 * Tudo num único shader de tela cheia (sem imagens): ruído fractal deformado dá as manchas,
 * cada camada de pigmento escurece na borda como tinta que seca, e o papel tem grão.
 * As manchas se movem muito devagar. A composição deixa claros o canto da assinatura
 * (embaixo à esquerda) e o centro, onde ficam as alianças.
 */
import { Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2 } from "three";

const FRAG = /* glsl */ `
  precision highp float;
  uniform vec2 uRes;
  uniform float uTempo;
  uniform float uCompacto;
  varying vec2 vUv;

  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float ruido(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0., a = .5;
    for (int i = 0; i < 5; i++) { v += a * ruido(p); p = p * 2.03 + vec2(1.7, 9.2); a *= .5; }
    return v;
  }

  // Mancha de aquarela: campo deformado, com a borda mais escura (pigmento acumulado ao secar).
  vec4 pigmento(float campo, float limiar, vec3 cor, float forca) {
    float dentro = smoothstep(limiar, limiar + .05, campo);
    float borda = dentro * (1. - smoothstep(limiar + .03, limiar + .12, campo));
    float a = dentro * forca * (.5 + .5 * smoothstep(limiar, limiar + .3, campo)) + borda * .12;
    return vec4(cor, clamp(a, 0., 1.));
  }
  vec3 sobre(vec3 base, vec4 tinta) { return mix(base, base * tinta.rgb * 1.02, tinta.a); }

  void main() {
    vec2 px = vUv * uRes;
    float aspecto = uRes.x / uRes.y;
    vec2 p = vec2(vUv.x * aspecto, vUv.y);
    float t = uTempo * .012;

    // papel: base fria + grão
    vec3 cor = vec3(.949, .961, .980);
    cor -= (hash(floor(px)) - .5) * .018;
    cor -= (fbm(p * 18.) - .5) * .02;

    // onde a tinta pode cair: forte à direita e embaixo à direita; clara embaixo à esquerda (assinatura)
    vec2 q = vUv;
    // a tinta escorre da borda direita (junto do formulário) e se acumula embaixo à direita;
    // a metade esquerda, onde estão a assinatura e as alianças, fica quase só papel
    float peso = smoothstep(.42, 1.0, q.x) * (.65 + .35 * (1. - q.y)) + smoothstep(.75, 1., q.x) * smoothstep(.5, 1., q.y) * .3;
    peso = mix(peso, smoothstep(.35, 1.05, q.x) * (.55 + .45 * q.y), uCompacto);

    vec2 w = vec2(fbm(p * .9 + t), fbm(p * .9 + vec2(5.2, 1.3) - t));
    float campo = fbm(p * 1.1 + w * 1.0 + vec2(t * .6, -t * .4)) * .6 + peso * .6;
    float granulo = fbm(p * 38.) * .03;

    cor = sobre(cor, pigmento(campo + granulo, .58, vec3(.84, .88, .95), .6));             // véu serenity claro
    cor = sobre(cor, pigmento(campo + granulo * 1.4, .70, vec3(.70, .77, .89), .5));        // serenity
    float fundo = fbm(p * 1.7 - w * .8 + vec2(-t, t * .5)) * .5 + peso * .6;
    cor = sobre(cor, pigmento(fundo + granulo, .80, vec3(.50, .59, .77), .45));             // azul profundo
    cor = sobre(cor, pigmento(fundo + granulo * 1.6, .92, vec3(.33, .42, .62), .35));       // azul-noite na ponta

    gl_FragColor = vec4(cor, 1.);
  }
`;

export function criarAquarela(compacto) {
  const uniforms = {
    uRes: { value: new Vector2(1, 1) },
    uTempo: { value: 0 },
    uCompacto: { value: compacto ? 1 : 0 },
  };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader: FRAG,
    depthWrite: false,
    depthTest: false,
  });
  const cena = new Scene();
  cena.add(new Mesh(new PlaneGeometry(2, 2), material));
  return { cena, camera: new OrthographicCamera(-1, 1, 1, -1, 0, 1), uniforms };
}
