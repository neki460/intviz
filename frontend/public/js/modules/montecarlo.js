import { COLORS, fillBackground, polyline, setupCanvas, text } from "../core/canvas.js";
import { createTimer } from "../core/motion.js";
import { $, renderMetrics } from "../core/ui.js";

const MAX_SHOWN = 30_000;
const MAX_TOTAL = 1_000_000;
const QUARTER = Math.PI / 4;

function emptyState() {
  return {
    total: 0,
    inside: 0,
    shown: 0,
    points: new Float32Array(2 * MAX_SHOWN),
    hits: new Uint8Array(MAX_SHOWN),
    history: [],
  };
}

let state = emptyState();
const runButton = $("#mc-run");

const redrawField = setupCanvas($("#mc-field"), (ctx, width, height) => {
  fillBackground(ctx, width, height);
  const size = Math.min(width, height) - 24;
  if (size <= 0) {
    return;
  }
  const left = (width - size) / 2;
  const top = 12;
  ctx.fillStyle = COLORS.surface;
  ctx.fillRect(left, top, size, size);
  [
    [1, COLORS.accent],
    [0, COLORS.warm],
  ].forEach(([flag, color]) => {
    ctx.fillStyle = color;
    for (let i = 0; i < state.shown; i += 1) {
      if (state.hits[i] === flag) {
        ctx.fillRect(left + state.points[2 * i] * size - 1.5, top + size - state.points[2 * i + 1] * size - 1.5, 3, 3);
      }
    }
  });
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(left, top + size, size, -Math.PI / 2, 0);
  ctx.stroke();
  ctx.strokeRect(left, top, size, size);
  if (state.total > MAX_SHOWN) {
    text(ctx, "на поле первые 30 000 точек, в расчёте все", left + 8, top + size - 8, {
      color: COLORS.ink,
      size: 12,
      mono: false,
    });
  }
});

const redrawConvergence = setupCanvas($("#mc-convergence"), (ctx, width, height) => {
  fillBackground(ctx, width, height, COLORS.surface);
  const { history } = state;
  const spread = history.reduce((max, [n, value]) => (n >= 50 ? Math.max(max, Math.abs(value - Math.PI)) : max), 0.02);
  const range = Math.min(0.6, spread * 1.3);
  const low = Math.PI - range;
  const high = Math.PI + range;
  const PX = (n) => 34 + ((Math.log10(n) - 1) / 5) * (width - 44);
  const PY = (value) => 6 + ((high - Math.max(low, Math.min(high, value))) / (high - low)) * (height - 22);
  ctx.strokeStyle = COLORS.good;
  ctx.lineWidth = 1.5;
  polyline(ctx, [
    [34, PY(Math.PI)],
    [width - 10, PY(Math.PI)],
  ]);
  ctx.strokeStyle = COLORS.muted;
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  [1, -1].forEach((sign) => {
    polyline(
      ctx,
      Array.from({ length: 61 }, (_, i) => {
        const n = 10 ** (1 + (5 * i) / 60);
        return [PX(n), PY(Math.PI + sign * 8 * Math.sqrt((QUARTER * (1 - QUARTER)) / n))];
      }),
    );
  });
  ctx.setLineDash([]);
  ctx.strokeStyle = COLORS.accent;
  ctx.lineWidth = 2;
  polyline(
    ctx,
    history.filter(([n]) => n >= 10).map(([n, value]) => [PX(n), PY(value)]),
  );
  text(ctx, "π", 22, PY(Math.PI) + 4);
  text(ctx, high.toFixed(2), 2, 12);
  text(ctx, low.toFixed(2), 2, height - 18);
  text(ctx, "10", PX(10) - 6, height - 2);
  text(ctx, "10³", PX(1e3) - 8, height - 2);
  text(ctx, "N = 10⁶", width - 10, height - 2, { align: "right" });
});

const timer = createTimer(() => throwPoints(state.total < 50_000 ? 250 : 2500), 50);

function throwPoints(count) {
  for (let i = 0; i < count && state.total < MAX_TOTAL; i += 1) {
    const x = Math.random();
    const y = Math.random();
    const hit = x * x + y * y <= 1;
    state.total += 1;
    if (hit) state.inside += 1;
    if (state.shown < MAX_SHOWN) {
      state.points[2 * state.shown] = x;
      state.points[2 * state.shown + 1] = y;
      state.hits[state.shown] = hit ? 1 : 0;
      state.shown += 1;
    }
  }
  if (state.history.length >= 400) {
    state.history = state.history.filter((_, index) => index % 2 === 0);
  }
  if (state.total > 0) {
    state.history.push([state.total, (4 * state.inside) / state.total]);
  }
  if (state.total >= MAX_TOTAL) {
    timer.stop();
  }
  render();
}

function render() {
  const { total, inside } = state;
  const estimate = total ? (4 * inside) / total : 0;
  const sigma = 4 * Math.sqrt((QUARTER * (1 - QUARTER)) / Math.max(total, 1));
  const deviation = Math.abs(estimate - Math.PI);
  renderMetrics($("#metrics"), [
    { label: "Точек N", value: total.toLocaleString("ru-RU") },
    { label: "Оценка π", value: estimate.toFixed(5) },
    {
      label: "Отклонение",
      value: deviation.toFixed(4),
      chip: deviation <= 2 * sigma ? { text: "в пределах 2σ", tone: "good" } : { text: "случайный выброс", tone: "warm" },
    },
  ]);
  $("#mc-sigma").textContent =
    `Ожидаемая погрешность σ = ${sigma.toFixed(4)}: чтобы уменьшить её в 10 раз, нужно в 100 раз больше точек.`;
  const full = total >= MAX_TOTAL;
  document.querySelectorAll("#mc-add button").forEach((button) => {
    button.disabled = full;
  });
  runButton.textContent = timer.running ? "Остановить" : "Бросать непрерывно";
  runButton.disabled = !timer.running && full;
  redrawField();
  redrawConvergence();
}

$("#mc-add").addEventListener("click", (event) => {
  const button = event.target.closest("[data-count]");
  if (button) {
    throwPoints(Number(button.dataset.count));
  }
});

runButton.addEventListener("click", () => {
  if (timer.running) {
    timer.stop();
  } else {
    timer.start();
  }
  render();
});

$("#mc-reset").addEventListener("click", () => {
  timer.stop();
  state = emptyState();
  throwPoints(100);
});

throwPoints(1000);
