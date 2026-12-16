import { createLoader, request } from "../core/api.js";
import { COLORS, fillBackground, polyline, setupCanvas, text } from "../core/canvas.js";
import { escapeHtml, superscript } from "../core/format.js";
import { $, bindFormulaInput, bindSlider, chip, showError, texHtml } from "../core/ui.js";

const CLASSES = [
  { label: "O(1)", example: "поиск ключа в dict", color: COLORS.good, lg: () => 0 },
  { label: "O(log n)", example: "бинарный поиск", color: COLORS.accent, lg: (n) => Math.log10(Math.max(1, Math.log2(n))) },
  { label: "O(n)", example: "линейный поиск в списке", color: COLORS.ink, lg: (n) => Math.log10(n) },
  {
    label: "O(n log n)",
    example: "сортировка sorted()",
    color: COLORS.muted,
    lg: (n) => Math.log10(n * Math.max(1, Math.log2(n))),
  },
  { label: "O(n²)", example: "сортировка пузырьком", color: COLORS.warm, lg: (n) => 2 * Math.log10(n) },
  { label: "O(2ⁿ)", example: "перебор всех подмножеств", color: COLORS.bad, lg: (n) => n * Math.LOG10E * Math.LN2 },
];
const CUSTOM_COLOR = COLORS.violet;
const SAMPLES = 240;
const OPERATIONS_PER_SECOND = 9;
const SECONDS_PER_YEAR = 7.499;
const UNIVERSE_YEARS = 10.14;
const TABLE_SIZES = [100, 1000, 2000, 10000];

function formatOperations(lg) {
  if (lg < 6) return Math.round(10 ** lg).toLocaleString("ru-RU");
  if (lg > 1e4) return `10${superscript(Math.round(lg))}`;
  const exponent = Math.floor(lg);
  return `${(10 ** (lg - exponent)).toFixed(1).replace(".", ",")}·10${superscript(exponent)}`;
}

function formatTime(lg) {
  const seconds = lg - OPERATIONS_PER_SECOND;
  if (seconds >= SECONDS_PER_YEAR) {
    const years = seconds - SECONDS_PER_YEAR;
    if (years > UNIVERSE_YEARS) return "дольше возраста Вселенной";
    return years < 4 ? `${Math.round(10 ** years).toLocaleString("ru-RU")} лет` : `${formatOperations(years)} лет`;
  }
  const t = 10 ** seconds;
  if (t < 1e-6) return `${(t * 1e9).toFixed(t * 1e9 < 10 ? 1 : 0)} нс`;
  if (t < 1e-3) return `${(t * 1e6).toFixed(1)} мкс`;
  if (t < 1) return `${(t * 1e3).toFixed(1)} мс`;
  if (t < 60) return `${t.toFixed(1)} с`;
  if (t < 3600) return `${(t / 60).toFixed(1)} мин`;
  if (t < 86400) return `${(t / 3600).toFixed(1)} ч`;
  return `${Math.round(t / 86400)} сут`;
}

function timeTone(lg) {
  const seconds = lg - OPERATIONS_PER_SECOND;
  return seconds < 0 ? "good" : seconds < 3.556 ? "warm" : "bad";
}

const state = { lgN: 3, formula: null, curves: null };

function currentN() {
  return Math.max(10, Math.round(10 ** state.lgN));
}

function customSeries() {
  return state.formula ? state.curves?.series.find((item) => item.id === "custom") : undefined;
}

const redraw = setupCanvas($("#complexity-chart"), (ctx, width, height) => {
  fillBackground(ctx, width, height);
  const n = currentN();
  const left = 48;
  const right = 50;
  const top = 10;
  const bottom = 24;
  const visible = customSeries()?.log10.filter(Number.isFinite) ?? [];
  const yMax = Math.max(2 * Math.log10(n) * 1.08, 2, ...visible);
  const yMin = Math.min(0, ...visible);
  const X = (x) => left + ((x - 1) / (n - 1)) * (width - left - right);
  const Y = (value) => top + (1 - (value - yMin) / (yMax - yMin)) * (height - top - bottom);
  const step = Math.max(1, Math.ceil((yMax - yMin) / 6));
  ctx.lineWidth = 1;
  for (let k = Math.ceil(yMin / step) * step; k <= yMax; k += step) {
    ctx.strokeStyle = COLORS.line;
    polyline(ctx, [
      [left, Y(k)],
      [width - right, Y(k)],
    ]);
    text(ctx, `10${superscript(k)}`, 6, Y(k) + 4);
  }
  [1, Math.round(n / 2), n].forEach((x, index) =>
    text(ctx, x.toLocaleString("ru-RU"), X(x), height - 6, { align: ["left", "center", "right"][index] }),
  );
  const drawCurve = (points, color, label, dashed = false) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.setLineDash(dashed ? [6, 4] : []);
    ctx.beginPath();
    let last = null;
    let started = false;
    for (const [x, value] of points) {
      if (value === null) {
        started = false;
        continue;
      }
      if (x > n) continue;
      if (value > yMax) {
        if (started) {
          ctx.lineTo(X(x), Y(yMax));
          last = [X(x), Y(yMax) + 10];
        }
        break;
      }
      if (started) ctx.lineTo(X(x), Y(value));
      else ctx.moveTo(X(x), Y(value));
      started = true;
      last = [X(x), Y(value)];
    }
    ctx.stroke();
    ctx.setLineDash([]);
    if (last) {
      text(ctx, label, Math.min(last[0] + 6, width - right + 6), Math.max(14, Math.min(height - bottom, last[1] + 4)), {
        color,
        weight: 600,
      });
    }
  };
  CLASSES.forEach((growth) =>
    drawCurve(
      Array.from({ length: SAMPLES + 1 }, (_, i) => {
        const x = 1 + ((n - 1) * i) / SAMPLES;
        return [x, growth.lg(x)];
      }),
      growth.color,
      growth.label,
    ),
  );
  const series = customSeries();
  if (series?.log10 && state.curves) {
    drawCurve(
      state.curves.n.map((x, index) => [x, series.log10[index]]),
      CUSTOM_COLOR,
      "f(n)",
      true,
    );
  }
});

const loader = createLoader({
  delay: 120,
  onStart: () => { state.curves = null; showError($("#complexity-error"), null); },
  onData: (data) => {
    state.curves = data;
    showError($("#complexity-error"), null);
    render();
  },
  onError: (error) => showError($("#complexity-error"), error),
});

function row(color, label, example, lg, overflow = false) {
  return `<tr>
  <td><span class="legend__mark legend__mark--dot" style="color: ${color}; margin-right: 6px"></span>${label}</td>
  <td style="text-align: left">${example}</td>
  <td>${overflow ? "&gt; 10³⁰⁸" : formatOperations(lg)}</td>
  <td>${chip(formatTime(lg), timeTone(lg))}</td>
</tr>`;
}

function render() {
  const n = currentN();
  const series = customSeries();
  const fresh = state.curves !== null && state.curves.n[state.curves.n.length - 1] === n;
  const customLast = fresh ? (series?.log10?.[series.log10.length - 1] ?? null) : null;
  const rows = CLASSES.map((growth) => row(growth.color, growth.label, escapeHtml(growth.example), growth.lg(n)));
  if (series && customLast !== null) {
    rows.push(row(CUSTOM_COLOR, "f(n)", texHtml(series.latex), customLast, customLast >= 400));
  }
  $("#complexity-table").innerHTML = rows.join("");
  document.querySelectorAll("#complexity-presets [data-lg]").forEach((button) => {
    button.classList.toggle("button--active", Number(button.dataset.lg) === state.lgN);
  });
  redraw();
}

function load() {
  const n = currentN();
  const body = state.formula
    ? { n_max: n, points: SAMPLES, expression: state.formula.expression, spacing: "linear" }
    : null;
  loader(body ? JSON.stringify(body) : null, (signal) => request("/complexity/curves/", body, signal));
  render();
}

const setN = bindSlider(
  $("#complexity-n"),
  (value) => {
    state.lgN = value;
    load();
  },
  (value) => Math.max(10, Math.round(10 ** value)).toLocaleString("ru-RU"),
);

$("#complexity-presets").addEventListener("click", (event) => {
  const button = event.target.closest("[data-lg]");
  if (button) {
    state.lgN = Number(button.dataset.lg);
    setN(state.lgN);
    load();
  }
});

bindFormulaInput($("#complexity-formula"), "n", (parsed) => {
  state.formula = parsed;
  load();
});

$("#complexity-measure").addEventListener("click", () => {
  const n = currentN();
  const size = Math.max(10, Math.min(n, 3000));
  const data = Array.from({ length: size }, () => Math.random());
  let started = performance.now();
  const bubble = data.slice();
  for (let i = 0; i < size; i += 1) {
    for (let j = 0; j < size - 1 - i; j += 1) {
      if (bubble[j] > bubble[j + 1]) {
        const swap = bubble[j];
        bubble[j] = bubble[j + 1];
        bubble[j + 1] = swap;
      }
    }
  }
  const bubbleTime = performance.now() - started;
  started = performance.now();
  data.slice().sort((a, b) => a - b);
  const sortTime = performance.now() - started;
  $("#complexity-measurement").textContent =
    `Замер в вашем браузере, n = ${size.toLocaleString("ru-RU")}${n > 3000 ? " (пузырёк ограничен 3000 элементами)" : ""}: ` +
    `пузырёк ${bubbleTime.toFixed(1)} мс, sort() ${sortTime.toFixed(2)} мс. ` +
    `Разница примерно ×${Math.round(bubbleTime / Math.max(sortTime, 0.01))}.`;
});

async function loadSorts() {
  try {
    const report = await request("/complexity/sorts/");
    $("#complexity-sorts").innerHTML = report.algorithms
      .map((algorithm) => {
        const cells = TABLE_SIZES.map((size) => {
          const point = algorithm.points.find((item) => item.n === size);
          return `<td>${point ? point.comparisons.toLocaleString("ru-RU") : "—"}</td>`;
        }).join("");
        return `<tr><td>${escapeHtml(algorithm.title)}, ${escapeHtml(algorithm.complexity)}</td>${cells}</tr>`;
      })
      .join("");
  } catch (error) {
    showError($("#complexity-sorts-error"), error);
  }
}

render();
loadSorts();
