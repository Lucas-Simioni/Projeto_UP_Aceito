/* Movimento dentro do app (todas as telas depois do login).
 *
 * - Lenis: rolagem suave, com a mesma física em mouse, trackpad e teclado.
 * - Números do extrato contam até o valor quando aparecem; barras de progresso se desenham (ScrollTrigger).
 * - Convite do painel: as duas alianças em partículas (three.js), carregadas só nessa tela.
 * - As trocas de página usam View Transitions do próprio navegador (CSS), não este arquivo.
 *
 * Com "reduzir movimento" no sistema nada disso roda: a página fica exatamente como o servidor desenhou.
 */
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

const reduzido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------------------------------------------------------------- rolagem suave */
function iniciarRolagem() {
  const lenis = new Lenis({ lerp: 0.12, wheelMultiplier: 0.9, anchors: { offset: -88 } });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);

  // Janelas de diálogo e o menu do celular rolam por conta própria.
  const pararSeModal = () => (document.querySelector("dialog[open]") ? lenis.stop() : lenis.start());
  new MutationObserver(pararSeModal).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["open"] });
  return lenis;
}

/* ---------------------------------------------------------------- números que contam */
const MOEDA = /^(-?)R\$\s?([\d.]+),(\d{2})$/;
const INTEIRO = /^\d+$/;
const fmtMoeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const fmtInteiro = new Intl.NumberFormat("pt-BR");

function lerNumero(texto) {
  const t = texto.trim().replace(/ /g, " ");
  const m = t.match(MOEDA);
  if (m) return { valor: Number(`${m[1]}${m[2].replace(/\./g, "")}.${m[3]}`), moeda: true };
  if (INTEIRO.test(t)) return { valor: Number(t), moeda: false };
  return null;
}

function contarNumeros() {
  document.querySelectorAll(".indicador-valor, [data-contar]").forEach((el) => {
    // só elementos que têm apenas texto (nada de ícones dentro)
    if (el.children.length) return;
    const final = el.textContent;
    const lido = lerNumero(final);
    if (!lido || lido.valor === 0) return;
    const formatar = lido.moeda
      ? (v) => fmtMoeda.format(v).replace(/ /g, " ")
      : (v) => fmtInteiro.format(Math.round(v));
    // Leitores de tela ouvem o valor final, não a contagem.
    el.setAttribute("aria-label", final.trim());
    const estado = { v: 0 };
    el.textContent = formatar(0);
    gsap.to(estado, {
      v: lido.valor,
      duration: lido.moeda ? 1.4 : 1.8,
      ease: "power3.out",
      scrollTrigger: { trigger: el, start: "top 92%", once: true },
      onUpdate: () => { el.textContent = formatar(estado.v); },
      onComplete: () => { el.textContent = final; el.removeAttribute("aria-label"); },
    });
  });
}

/* ---------------------------------------------------------------- barras de progresso */
function desenharBarras() {
  const barras = gsap.utils.toArray(".progresso-barra");
  if (!barras.length) return;
  gsap.set(barras, { scaleX: 0, transformOrigin: "0 50%" });
  ScrollTrigger.batch(barras, {
    start: "top 94%",
    once: true,
    onEnter: (lote) => gsap.to(lote, { scaleX: 1, duration: 1.1, ease: "expo.out", stagger: 0.05 }),
  });
}

/* ---------------------------------------------------------------- alianças do convite */
async function aliancasDoConvite() {
  const canvas = document.querySelector("[data-cena-convite]");
  if (!canvas) return;
  const { criarCena } = await import("./cena.js");
  const cena = criarCena(canvas, { movimentoReduzido: reduzido, modo: "convite" });
  if (!cena) return;
  requestAnimationFrame(() => canvas.parentElement.classList.add("pronta"));
  if (reduzido) return;
  // Uma vez por sessão a poeira se junta em alianças; depois elas já aparecem formadas.
  try {
    if (sessionStorage.getItem("aceito:convite:visto")) return;
    sessionStorage.setItem("aceito:convite:visto", "1");
  } catch { return; }
  cena.uniforms.uProgresso.value = 0;
  gsap.to(cena.uniforms.uProgresso, { value: 1, duration: 3.2, ease: "power2.inOut", delay: 0.2 });
}

function iniciar() {
  aliancasDoConvite();
  if (reduzido) return;
  gsap.registerPlugin(ScrollTrigger);
  iniciarRolagem();
  contarNumeros();
  desenharBarras();
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar, { once: true });
else iniciar();
