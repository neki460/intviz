import { createLoader, request } from "../core/api.js";
import { arrow, COLORS, dot, fillBackground, polyline, setupCanvas, text } from "../core/canvas.js";
import { formatNumber } from "../core/format.js";
import { createTween } from "../core/motion.js";
import { $, bindSlider, renderMetrics, renderTex, showError } from "../core/ui.js";

const RANGE = 4.4;
const state = { rho: 0.8, scale: 1, seed: 3, t: 0, compressed: false, data: null };
const tween = createTween();
const toggle = $("#pca-toggle");

function tex(value) {
  return value.toFixed(2).replace(".", "{,}");
}

const redraw = setupCanvas($("#pca-canvas"), (ctx, width, height) => {
  fillBackground(ctx, width, height);
  const scaleX = width / (2 * RANGE);
  const X = (x) => width / 2 + x * scaleX;
  const Y = (y) => height / 2 - y * scaleX;
  const yRange = (RANGE * height) / width;
  ctx.strokeStyle = COLORS.line;
  ctx.lineWidth = 1;
  for (let i = -4; i <= 4; i += 1) {
    polyline(ctx, [
      [X(i), 0],
      [X(i), height],
    ]);
  }
  for (let j = -Math.floor(yRange); j <= Math.floor(yRange); j += 1) {
    polyline(ctx, [
      [0, Y(j)],
      [width, Y(j)],
    ]);
  }
  text(ctx, "CPU, σ →", width - 8, height / 2 - 6, { align: "right" });
  text(ctx, "↑ RAM, σ", X(0) + 6, 14);
  const { data, t } = state;
  if (!data) {
    return;
  }
  const [mx, my] = data.mean;
  const [first, second] = data.components;
  ctx.strokeStyle = COLORS.accent;
  ctx.globalAlpha = 0.35;
  ctx.setLineDash([6, 5]);
  polyline(ctx, [
    [X(mx - first[0] * 9), Y(my - first[1] * 9)],
    [X(mx + first[0] * 9), Y(my + first[1] * 9)],
  ]);
  ctx.setLineDash([]);
  data.points.forEach(([x, y], index) => {
    const [px, py] = data.projections[index];
    const cx = x + (px - x) * t;
    const cy = y + (py - y) * t;
    if (t > 0) {
      ctx.strokeStyle = COLORS.muted;
      ctx.globalAlpha = 0.3 * t;
      ctx.lineWidth = 1;
      polyline(ctx, [
        [X(x), Y(y)],
        [X(cx), Y(cy)],
      ]);
    }
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = COLORS.ink;
    dot(ctx, X(cx), Y(cy), 3);
  });
  ctx.globalAlpha = 1;
  const drawAxis = (vector, length, color, label) => {
    const ex = X(mx + vector[0] * length);
    const ey = Y(my + vector[1] * length);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 3;
    arrow(ctx, X(mx), Y(my), ex, ey);
    text(ctx, label, ex + 6, ey - 6, { color, size: 12, weight: 600 });
  };
  drawAxis(first, 2 * Math.sqrt(data.eigenvalues[0]), COLORS.accent, "PC1");
  drawAxis(second, Math.max(2 * Math.sqrt(Math.max(data.eigenvalues[1], 0)), 0.15), COLORS.warm, "PC2");
});

function render() {
  const { data, t } = state;
  toggle.disabled = !data;
  toggle.textContent = state.compressed ? "Вернуть 2 признака" : "Сжать до 1 признака";
  const formula = $("#formula");
  formula.innerHTML = '<div></div><div></div>';
  const [first, second] = formula.querySelectorAll("div");
  if (data) {
    const c = data.covariance;
    renderTex(
      first,
      `\\Sigma = \\begin{pmatrix} ${tex(c[0][0])} & ${tex(c[0][1])} \\\\ ${tex(c[1][0])} & ${tex(c[1][1])} \\end{pmatrix}`,
      true,
    );
    renderTex(
      second,
      `\\Sigma v = \\lambda v,\\quad \\lambda_1 = ${tex(data.eigenvalues[0])},\\ \\lambda_2 = ${tex(data.eigenvalues[1])}`,
      true,
    );
    const loss = data.loss * 100;
    renderMetrics($("#metrics"), [
      { label: "PC1 объясняет", value: `${(data.explained[0] * 100).toFixed(1)}%` },
      {
        label: "Потеря при сжатии",
        value: `${loss.toFixed(1)}%`,
        chip:
          loss < 10
            ? { text: "сжатие выгодно", tone: "good" }
            : loss < 30
              ? { text: "терпимо", tone: "warm" }
              : { text: "много потерь", tone: "bad" },
      },
      { label: "Признаков", value: t > 0.5 ? "2 → 1" : "2" },
    ]);
  } else {
    renderTex(first, "\\Sigma v = \\lambda v", true);
  }
  redraw();
}

const loader = createLoader({
  onData: (data) => {
    state.data = data;
    showError($("#pca-error"), null);
    render();
  },
  onError: (error) => showError($("#pca-error"), error),
});

function load() {
  const body = { rho: state.rho, ram_scale: state.scale, seed: state.seed, size: 160 };
  loader(JSON.stringify(body), (signal) => request("/pca/analyze/", body, signal));
}

bindSlider(
  $("#pca-rho"),
  (value) => {
    state.rho = value;
    load();
  },
  (value) => formatNumber(value, 2),
);
bindSlider(
  $("#pca-scale"),
  (value) => {
    state.scale = value;
    load();
  },
  (value) => `×${value.toFixed(2)}`,
);

toggle.addEventListener("click", () => {
  const from = state.t;
  const to = state.compressed ? 0 : 1;
  state.compressed = !state.compressed;
  tween.run(700, (progress) => {
    state.t = from + (to - from) * progress;
    render();
  });
});

$("#pca-new").addEventListener("click", () => {
  state.seed += 1;
  load();
});

render();
load();
