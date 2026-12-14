/* Telas de acesso: coreografia de entrada (GSAP) e cena 3D (three.js).
 * Os formulários não dependem deste arquivo: ele só acrescenta movimento. */
import { gsap } from "gsap";
import { criarCena, varianteDaVisita } from "./cena.js";

const CHAVE_VISTA = "aceito:acesso:visto";
const movimentoReduzido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function primeiraVisitaDaSessao() {
  try {
    if (sessionStorage.getItem(CHAVE_VISTA)) return false;
    sessionStorage.setItem(CHAVE_VISTA, "1");
    return true;
  } catch {
    return false;
  }
}

/** Separa a marca em letras para a entrada; leitores de tela continuam lendo a palavra inteira. */
function letras(el) {
  if (!el.hasAttribute("aria-label")) el.setAttribute("aria-label", el.textContent.trim());
  const pedacos = [];
  el.childNodes.forEach((no) => pedacos.push(no));
  el.textContent = "";
  const spans = [];
  pedacos.forEach((no) => {
    // Elementos marcados com data-intacto (a exclamação em SVG) entram inteiros, como uma "letra".
    if (no.nodeType === 1 && no.hasAttribute("data-intacto")) {
      el.appendChild(no);
      spans.push(no);
      return;
    }
    const destino = no.nodeType === 1 ? no.cloneNode(false) : null;
    for (const ch of no.textContent) {
      const s = document.createElement("span");
      s.className = "letra";
      s.setAttribute("aria-hidden", "true");
      s.style.display = "inline-block";
      s.textContent = ch;
      spans.push(s);
      (destino || el).appendChild(s);
    }
    if (destino) el.appendChild(destino);
  });
  return spans;
}

function iniciar() {
  const canvas = document.querySelector("[data-cena]");
  const marca = document.querySelector("[data-marca]");
  const frase = document.querySelector("[data-frase]");
  const miolo = document.querySelector(".acesso-folha-miolo");
  const estreia = !movimentoReduzido && primeiraVisitaDaSessao();

  let cena = null;
  if (canvas) {
    // Alianças numa visita, anel solitário na seguinte (?cena=solitario força uma delas, para testar)
    const pedida = new URLSearchParams(location.search).get("cena");
    const variante = pedida === "solitario" || pedida === "aliancas" ? pedida : varianteDaVisita();
    cena = criarCena(canvas, { movimentoReduzido, variante });
    if (cena) {
      // espera um quadro desenhado antes de aparecer (evita piscar o canvas vazio)
      requestAnimationFrame(() => canvas.parentElement.classList.add("pronta"));
    }
  }

  if (!estreia) return;

  // Primeira visita: a poeira se junta em alianças e a assinatura aparece junto.
  document.documentElement.classList.add("intro");
  const spans = marca ? letras(marca) : [];
  const itens = miolo ? Array.from(miolo.children) : [];
  const tl = gsap.timeline({
    defaults: { ease: "expo.out" },
    onStart: () => document.documentElement.classList.remove("intro"),
  });

  if (cena) {
    cena.uniforms.uProgresso.value = 0;
    tl.to(cena.uniforms.uProgresso, { value: 1, duration: 3.6, ease: "power2.inOut" }, 0);
  }
  tl.from(spans, {
    yPercent: 70, opacity: 0, filter: "blur(10px)",
    duration: 1.6, stagger: 0.06,
  }, 0.9)
    .from(frase, { opacity: 0, y: 10, duration: 1.2 }, 1.6)
    .from(itens, { opacity: 0, y: 16, duration: 1.1, stagger: 0.07 }, 0.35)
    .set(spans, { clearProps: "filter" });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", iniciar, { once: true });
} else {
  iniciar();
}
