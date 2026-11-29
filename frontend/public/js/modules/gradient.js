import { createLoader, request } from "../core/api.js";
import { COLORS, dot, fillBackground, pointerPosition, polyline, setupCanvas, text } from "../core/canvas.js";
import { escapeHtml, formatNumber, superscript } from "../core/format.js";
import { createTimer, prefersReducedMotion } from "../core/motion.js";
import { $, bindFormulaInput, bindSlider, chip, renderMetrics, renderTex, showError } from "../core/ui.js";
import { renderContours } from "./gradient-contours.js";

const LOSS = "loss";
const CUSTOM = "custom";
const EXPERIMENT = "ravine";
const LOSS_BOUNDS = [-3.4, 3.4, -2.6, 2.6];
const CUSTOM_BOUNDS = [-3, 3, -3, 3];
const THRESHOLD = 1e-4;
const FRAME_MS = 45;
const LOSS_DEFAULTS = { start: [-2.6, 1.8], rate: 0.12, steps: 60 };

const STATUS = {
  converged: { text: "сошлось", tone: "good" },
  diverged: { text: "расходится", tone: "bad" },
  undefined: { text: "вне области определения", tone: "bad" },
  max_steps: { text: "лимит итераций", tone: "warm" },
};

const state = {
  mode: LOSS,
  k: 8,
  custom: null,
  presets: [],
  settings: { ...LOSS_DEFAULTS, start: [...LOSS_DEFAULTS.start] },
  result: null,
  shown: null,
  pendingRun: false,
  contours: null,
};

const sceneCanvas = $("#gradient-scene");
const errorElement = $("#gradient-error");
const exactRate = $("#gradient-exact-rate");

const timer = createTimer(() => {
  const length = state.result?.path.length ?? 0;
  if (state.shown === null || state.shown + 1 >= length) {
    state.shown = null;
    timer.stop();
  } else {
    state.shown += 1;
  }
  redrawScene();
  redrawLoss();
}, FRAME_MS);

function lossExpression(k) {
  return `0.5*(x^2 + ${k}*y^2)`;
}

function runAnimation() {
  timer.stop();
  if (prefersReducedMotion() || !state.result) {
    state.shown = null;
  } else {
    state.shown = 1;
    timer.start();
  }
  redrawScene();
  redrawLoss();
}

const loader = createLoader({
  onStart: () => {
    $("#gradient-loading").hidden = state.result !== null;
  },
  onData: (data) => {
    state.result = data;
    $("#gradient-loading").hidden = true;
    showError(errorElement, null);
    if (state.pendingRun) {
      state.pendingRun = false;
      runAnimation();
    } else {
      render();
    }
  },
  onError: (error) => {
    $("#gradient-loading").hidden = true;
    showError(errorElement, error);
  },
});

function requestBody() {
  const { mode, settings, k, custom } = state;
  const common = { start: settings.start, learning_rate: settings.rate, steps: settings.steps, grid_size: 100 };
  if (mode === LOSS) {
    return { ...common, expression: lossExpression(k), bounds: LOSS_BOUNDS };
  }
  if (mode === CUSTOM) {
    return custom ? { ...common, expression: custom.expression, bounds: CUSTOM_BOUNDS } : null;
  }
  return { ...common, preset: mode };
}

function load() {
  timer.stop();
  state.shown = null;
  const body = requestBody();
  loader(body ? JSON.stringify(body) : null, (signal) => request("/gradient/descent/", body, signal));
  render();
}

function losses() {
  return state.result ? state.result.path.map((point) => point.f) : [];
}

const redrawScene = setupCanvas(sceneCanvas, (ctx, width, height) => {
  fillBackground(ctx, width, height, COLORS.surface);
  const { result } = state;
  if (!result) {
    return;
  }
  const isLoss = state.mode === LOSS;
  const [x0, x1, y0, y1] = result.bounds;
  const X = (x) => ((x - x0) / (x1 - x0)) * width;
  const Y = (y) => height - ((y - y0) / (y1 - y0)) * height;
  const cache = state.contours;
  if (!cache || cache.grid !== result.grid || cache.width !== width || cache.height !== height) {
    state.contours = {
      grid: result.grid,
      width,
      height,
      image: renderContours(result.grid, result.log_scale, width, height, window.devicePixelRatio || 1),
    };
  }
  ctx.drawImage(state.contours.image, 0, 0, width, height);

  ctx.strokeStyle = COLORS.lineStrong;
  ctx.lineWidth = 1;
  if (x0 < 0 && x1 > 0) {
    polyline(ctx, [
      [X(0), 0],
      [X(0), height],
    ]);
  }
  if (y0 < 0 && y1 > 0) {
    polyline(ctx, [
      [0, Y(0)],
      [width, Y(0)],
    ]);
  }
  const labels = isLoss ? ["w₁", "w₂"] : ["x", "y"];
  text(ctx, labels[0], width - 22, Y(Math.max(y0, Math.min(y1, 0))) - 6);
  text(ctx, labels[1], X(Math.max(x0, Math.min(x1, 0))) + 6, 14);

  const visible = result.path.slice(0, state.shown ?? result.path.length);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.clip();
  ctx.strokeStyle = COLORS.warm;
  ctx.fillStyle = COLORS.warm;
  ctx.lineWidth = 2;
  polyline(
    ctx,
    visible.map((point) => [X(point.x), Y(point.y)]),
  );
  visible.forEach((point) => dot(ctx, X(point.x), Y(point.y), 2.6));
  ctx.restore();

  const first = result.path[0];
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(X(first.x), Y(first.y), 6, 0, Math.PI * 2);
  ctx.stroke();
  if (isLoss) {
    ctx.fillStyle = COLORS.good;
    dot(ctx, X(0), Y(0), 4.5);
  }
});

const redrawLoss = setupCanvas($("#gradient-loss"), (ctx, width, height) => {
  fillBackground(ctx, width, height, COLORS.surface);
  const values = losses();
  const finite = values.filter((value) => value !== null && Number.isFinite(value));
  if (!state.result || finite.length === 0) {
    return;
  }
  const positive = finite.every((value) => value > 0);
  const pad = 40;
  const total = Math.max(1, state.settings.steps);
  const scaled = values.map((value) => (value === null ? null : positive ? Math.log10(Math.max(value, 1e-8)) : value));
  const known = scaled.filter((value) => value !== null);
  const top = positive ? Math.max(1, Math.ceil(Math.max(...known))) : Math.max(...known);
  const bottom = positive ? -8 : Math.min(...known);
  const span = top - bottom || 1;
  const PX = (index) => pad + (index / total) * (width - pad - 10);
  const PY = (value) => 8 + ((top - value) / span) * (height - 26);
  ctx.strokeStyle = COLORS.line;
  ctx.lineWidth = 1;
  const ticks = positive ? [top, Math.round((top + bottom) / 2), bottom] : [top, (top + bottom) / 2, bottom];
  ticks.forEach((tick) => {
    polyline(ctx, [
      [pad, PY(tick)],
      [width - 10, PY(tick)],
    ]);
    text(ctx, positive ? `10${superscript(tick)}` : formatNumber(tick, 2), 4, PY(tick) + 4);
  });
  text(ctx, "итерации →", width - 10, height - 4, { align: "right" });
  ctx.strokeStyle = COLORS.accent;
  ctx.lineWidth = 2;
  const limit = state.shown ?? scaled.length;
  polyline(
    ctx,
    scaled.slice(0, limit).map((value, index) => [PX(index), PY(Math.max(bottom, Math.min(top, value ?? top)))]),
  );
});

function renderFormula() {
  const formula = $("#formula");
  formula.innerHTML = '<div data-tex="f"></div><div data-tex="rule"></div>';
  const [first, second] = formula.querySelectorAll("div");
  const { result } = state;
  if (state.mode === LOSS) {
    renderTex(first, `L(w_1, w_2) = \\tfrac12\\left(w_1^2 + ${state.k}\\,w_2^2\\right)`, true);
    renderTex(second, "w \\leftarrow w - \\eta\\,\\nabla L(w)", true);
  } else if (result && state.mode !== LOSS) {
    renderTex(first, `f(x, y) = ${result.latex}`, true);
    renderTex(second, `\\nabla f = \\left(${result.gradient_latex[0]},\\; ${result.gradient_latex[1]}\\right)`, true);
  } else {
    renderTex(first, "x \\leftarrow x - \\eta\\,\\nabla f(x)", true);
    second.remove();
  }
}

function render() {
  const { mode, k, result, settings } = state;
  const isLoss = mode === LOSS;
  const values = losses();
  const finite = values.filter((value) => value !== null && Number.isFinite(value));
  const positive = finite.length > 0 && finite.every((value) => value > 0);
  $("#gradient-loss-label").textContent = positive ? "потери (лог. шкала)" : "значение функции";

  const limit = 2 / k;
  const firstBelow = values.findIndex((value) => value !== null && value < THRESHOLD);
  const finalLoss = result?.final.f ?? null;
  let status = result ? STATUS[result.status] : null;
  if (result && isLoss) {
    const diverging = settings.rate >= limit || (finalLoss !== null && finite.length > 0 && finalLoss > finite[0]);
    status = diverging
      ? STATUS.diverged
      : firstBelow >= 0 || result.status === "converged"
        ? STATUS.converged
        : STATUS.max_steps;
  }
  renderMetrics(
    $("#metrics"),
    result
      ? [
          { label: "Статус", value: "", chip: status },
          isLoss
            ? { label: "Шагов до L < 10⁻⁴", value: firstBelow >= 0 ? String(firstBelow) : "—" }
            : { label: "Итераций", value: String(result.iterations) },
          {
            label: isLoss ? "Итоговые потери" : "f в конце",
            value:
              finalLoss === null
                ? "—"
                : Math.abs(finalLoss) > 1e5
                  ? "> 10⁵"
                  : formatNumber(finalLoss, Math.abs(finalLoss) >= 100 ? 1 : 6),
          },
        ]
      : [],
  );

  $("#gradient-loss-controls").hidden = !isLoss;
  $("#gradient-preset-controls").hidden = isLoss;
  $("#gradient-formula").hidden = mode !== CUSTOM;
  $("#gradient-experiment").hidden = mode !== EXPERIMENT;
  $("#gradient-edge").hidden = !isLoss;
  $("#gradient-run").disabled = !result;
  const preset = state.presets.find((item) => item.id === mode);
  const note = $("#gradient-note");
  note.hidden = !preset;
  note.textContent = preset ? preset.note : "";
  $("#gradient-limit").hidden = !isLoss;
  $("#gradient-limit").innerHTML = isLoss
    ? `Спуск устойчив, пока η &lt; 2/k. Сейчас граница: <strong>η &lt; ${limit.toFixed(3)}</strong>${settings.rate >= limit ? ` ${chip("η за границей", "bad")}` : ""}`
    : "";
  $("#gradient-start").textContent =
    `Старт: (${formatNumber(settings.start[0], 3)}; ${formatNumber(settings.start[1], 3)}). Щёлкните по полю, чтобы начать из другой точки.`;
  const facts = $("#gradient-facts");
  facts.hidden = !result || isLoss;
  if (result && !isLoss) {
    facts.innerHTML = `<dt>Конечная точка</dt><dd>(${escapeHtml(formatNumber(result.final.x, 4))}; ${escapeHtml(
      formatNumber(result.final.y, 4),
    )})</dd><dt>|∇f| в конце</dt><dd>${escapeHtml(formatNumber(result.final.gradient_norm, 6))}</dd>`;
  }
  renderFormula();
  redrawScene();
  redrawLoss();
}

const setRate = bindSlider(
  $("#gradient-rate"),
  (value) => {
    state.settings.rate = value;
    load();
  },
  (value) => value.toFixed(3),
);
const setK = bindSlider($("#gradient-k"), (value) => {
  state.k = value;
  load();
});
const setEpochs = bindSlider($("#gradient-epochs"), (value) => {
  state.settings.steps = value;
  load();
});
exactRate.addEventListener("change", () => {
  if (!exactRate.reportValidity()) {
    exactRate.value = String(state.settings.rate);
    return;
  }
  state.settings.rate = exactRate.valueAsNumber;
  load();
});
const setSteps = bindSlider($("#gradient-steps"), (value) => {
  state.settings.steps = value;
  load();
});

function choose(id) {
  state.mode = id;
  const preset = state.presets.find((item) => item.id === id);
  if (id === LOSS) {
    state.settings = { ...LOSS_DEFAULTS, start: [...LOSS_DEFAULTS.start] };
    setRate(state.settings.rate);
    setEpochs(state.settings.steps);
    setK(state.k);
  } else {
    state.settings = preset
      ? { start: [...preset.start], rate: preset.learning_rate, steps: preset.steps }
      : { start: [-1.5, 2], rate: 0.1, steps: 200 };
    exactRate.value = String(state.settings.rate);
    setSteps(state.settings.steps);
  }
  load();
}

$("#gradient-function").addEventListener("change", (event) => choose(event.target.value));

document.querySelectorAll("#gradient-experiment [data-rate]").forEach((button) => {
  button.addEventListener("click", () => {
    const preset = state.presets.find((item) => item.id === EXPERIMENT);
    state.settings = { start: [...preset.start], rate: Number(button.dataset.rate), steps: preset.steps };
    exactRate.value = String(state.settings.rate);
    setSteps(state.settings.steps);
    state.pendingRun = false;
    load();
  });
});

bindFormulaInput($("#gradient-formula"), "xy", (parsed) => {
  state.custom = parsed;
  if (state.mode === CUSTOM) {
    load();
  }
});

$("#gradient-run").addEventListener("click", runAnimation);
$("#gradient-edge").addEventListener("click", () => {
  state.settings.rate = Number(Math.min(0.4, (2 / state.k) * 1.03).toFixed(3));
  setRate(state.settings.rate);
  load();
});

sceneCanvas.addEventListener("click", (event) => {
  if (!state.result) {
    return;
  }
  const { x, y, width, height } = pointerPosition(event);
  const [x0, x1, y0, y1] = state.result.bounds;
  state.settings.start = [
    Number((x0 + (x / width) * (x1 - x0)).toFixed(3)),
    Number((y1 - (y / height) * (y1 - y0)).toFixed(3)),
  ];
  state.pendingRun = true;
  load();
});

async function init() {
  load();
  try {
    const data = await request("/gradient/presets/");
    state.presets = data.presets;
  } catch (error) {
    showError(errorElement, error);
    return;
  }
  const select = $("#gradient-function");
  const options = state.presets.map((item) => `<option value="${item.id}">${escapeHtml(item.title)}</option>`).join("");
  select.querySelector(`option[value="${CUSTOM}"]`).insertAdjacentHTML("beforebegin", options);
  render();
}

init();
