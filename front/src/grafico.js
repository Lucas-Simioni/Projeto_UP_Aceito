/* Gráfico "Gastos por categoria" do painel (Chart.js, só os módulos de barras; sem CDN).
   Duas séries: planejado (serenity claro, vazado) e contratado (azul-noite).
   Os mesmos números estão numa tabela para leitores de tela. */
import {
  BarController, BarElement, CategoryScale, Chart, Legend, LinearScale, Tooltip,
} from "chart.js";

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip, Legend);

(function () {
  const canvas = document.getElementById("grafico-categorias");
  if (!canvas) return;

  const dados = JSON.parse(canvas.dataset.grafico);
  const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  const compacto = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
  const estreito = window.matchMedia("(max-width: 600px)").matches;

  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  Chart.defaults.font.size = 12;
  Chart.defaults.color = "#4f5d78";
  // Cores do tema do casal (variáveis de app.css): o gráfico acompanha a paleta escolhida.
  const css = getComputedStyle(document.documentElement);
  const cor = (nome, reserva) => css.getPropertyValue(nome).trim() || reserva;
  const principal = cor("--azul", "#3f578a"), principalEscuro = cor("--azul-escuro", "#33487a");
  const suave = cor("--serenity-suave", "#eef2f9"), claro = cor("--serenity-claro", "#e3eaf5"), medio = cor("--serenity-medio", "#7186b0");

  // Espera a fonte Hanken Grotesk carregar: o Chart.js mede os rótulos ao desenhar, e medir com a fonte
  // reserva cortava nomes longos como "Convites e papelaria".
  const pronto = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  pronto.then(desenhar);

  function desenhar() { new Chart(canvas, {
    type: "bar",
    data: {
      labels: dados.rotulos,
      datasets: [
        {
          label: "Planejado",
          data: dados.planejado,
          // Barra vazada com contorno: o planejado se distingue do contratado pela forma, não só pela cor.
          backgroundColor: suave,
          hoverBackgroundColor: claro,
          borderColor: medio,
          borderWidth: 1.5,
          borderRadius: 4,
          borderSkipped: "start",
          barPercentage: 0.9,
          categoryPercentage: 0.7,
        },
        {
          label: "Contratado",
          data: dados.contratado,
          backgroundColor: principal,
          hoverBackgroundColor: principalEscuro,
          borderRadius: 4,
          borderSkipped: "start",
          barPercentage: 0.9,
          categoryPercentage: 0.7,
        },
      ],
    },
    options: {
      indexAxis: "y",
      maintainAspectRatio: false,
      animation: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? false
        : { duration: 1100, easing: "easeOutQuart", delay: (ctx) => (ctx.type === "data" ? ctx.dataIndex * 60 + ctx.datasetIndex * 140 : 0) },
      interaction: { mode: "index", intersect: false, axis: "y" },
      scales: {
        x: {
          beginAtZero: true,
          border: { display: false },
          grid: { color: "#e3e9f3" },
          ticks: {
            callback: (v) => (estreito ? "" : "R$ ") + compacto.format(v),
            maxTicksLimit: estreito ? 3 : 6,
            maxRotation: 0,
          },
        },
        y: {
          border: { display: false },
          grid: { display: false },
          ticks: { color: "#1e2a44", autoSkip: false },
        },
      },
      plugins: {
        legend: {
          position: "bottom",
          align: "start",
          labels: { usePointStyle: true, pointStyle: "rectRounded", boxWidth: 10, boxHeight: 10, padding: 16 },
        },
        tooltip: {
          backgroundColor: "#1e2a44",
          padding: 10,
          cornerRadius: 8,
          boxPadding: 4,
          callbacks: { label: (ctx) => ` ${ctx.dataset.label}: ${moeda.format(ctx.parsed.x)}` },
        },
      },
      layout: { padding: { left: 4, right: 8 } },
    },
  }); }
})();
