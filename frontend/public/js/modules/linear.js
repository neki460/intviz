import { createLoader, request } from "../core/api.js";
import { COLORS, dot, fillBackground, pointerPosition, polyline, setupCanvas, text } from "../core/canvas.js";
import { escapeHtml, formatNumber } from "../core/format.js";
import { createTween } from "../core/motion.js";
import { $, bindNumberInput, renderMetrics, renderTex, showError } from "../core/ui.js";

const RANGE = 2.4;
const GRID = 12;
const HANDLE_RADIUS = 14;
const ORIENTATION = {
  preserved: { text: "ориентация сохранена", tone: "good" },
  reversed: { text: "зеркальное отражение", tone: "warm" },
  collapsed: { text: "плоскость схлопнута", tone: "bad" },
};

const state = {
  matrix: [
    [1, 1],
    [0, 1],
  ],
  analysis: null,
  presets: [],
  show: { grid: true, picture: true, eigen: true },
};

const canvas = $("#linear-canvas");
const tween = createTween();
const picture = makePicture();

/** Изображение для единичного квадрата: несимметричный домик, чтобы были видны отражения. */
function makePicture() {
  const size = 240;
  const image = document.createElement("canvas");
  image.width = size;
  image.height = size;
  const ctx = image.getContext("2d");
  ctx.fillStyle = "#dbe7f3";
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "#f2c14e";
  ctx.beginPath();
  ctx.arc(190, 48, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#c25416";
  ctx.beginPath();
  ctx.moveTo(30, 120);
  ctx.lineTo(110, 50);
  ctx.lineTo(190, 120);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#8a6d4a";
  ctx.fillRect(150, 62, 18, 40);
  ctx.fillStyle = "#f7f9fb";
  ctx.fillRect(45, 120, 130, 100);
  ctx.fillStyle = "#1f4e79";
  ctx.fillRect(62, 150, 36, 70);
  ctx.fillStyle = "#7fb3d5";
  ctx.fillRect(118, 145, 40, 32);
  ctx.fillStyle = "#2b7a4b";
  ctx.fillRect(0, 220, size, 20);
  return image;
}

function view(width, height) {
  const scale = Math.min(width, height) / (2 * RANGE);
  const ox = width / 2;
  const oy = height / 2;
  return {
    scale,
    toScreen: ([x, y]) => [ox + x * scale, oy - y * scale],
    toWorld: (sx, sy) => [(sx - ox) / scale, (oy - sy) / scale],
    ox,
    oy,
  };
}

function apply([[a, b], [c, d]], [x, y]) {
  return [a * x + b * y, c * x + d * y];
}

function columns() {
  const [[a, b], [c, d]] = state.matrix;
  return [
    [a, c],
    [b, d],
  ];
}

function drawArrow(ctx, from, to, color, label) {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3;
  polyline(ctx, [from, to]);
  const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  if (length > 12) {
    ctx.beginPath();
    ctx.moveTo(to[0], to[1]);
    ctx.lineTo(to[0] - 12 * Math.cos(angle - 0.4), to[1] - 12 * Math.sin(angle - 0.4));
    ctx.lineTo(to[0] - 12 * Math.cos(angle + 0.4), to[1] - 12 * Math.sin(angle + 0.4));
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 0.25;
  dot(ctx, to[0], to[1], HANDLE_RADIUS - 4);
  ctx.globalAlpha = 1;
  ctx.lineWidth = 2;
  ctx.strokeStyle = COLORS.surface;
  ctx.beginPath();
  ctx.arc(to[0], to[1], 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  text(ctx, label, to[0] + 10, to[1] - 10, { color, size: 13, weight: 600 });
}

const redraw = setupCanvas(canvas, (ctx, width, height) => {
  fillBackground(ctx, width, height);
  const { matrix, analysis, show } = state;
  const { scale, toScreen, ox, oy } = view(width, height);
  const extent = Math.ceil(Math.max(width, height) / scale / 2) + 1;

  ctx.strokeStyle = COLORS.line;
  ctx.lineWidth = 1;
  for (let i = -extent; i <= extent; i += 1) {
    polyline(ctx, [toScreen([i, -extent]), toScreen([i, extent])]);
    polyline(ctx, [toScreen([-extent, i]), toScreen([extent, i])]);
  }
  ctx.strokeStyle = COLORS.lineStrong;
  ctx.lineWidth = 1.5;
  polyline(ctx, [toScreen([-extent, 0]), toScreen([extent, 0])]);
  polyline(ctx, [toScreen([0, -extent]), toScreen([0, extent])]);
  text(ctx, "x", width - 14, oy - 6);
  text(ctx, "y", ox + 6, 14);

  if (show.grid) {
    ctx.strokeStyle = COLORS.accent;
    ctx.globalAlpha = 0.3;
    ctx.lineWidth = 1;
    for (let i = -GRID; i <= GRID; i += 1) {
      polyline(ctx, [toScreen(apply(matrix, [i, -GRID])), toScreen(apply(matrix, [i, GRID]))]);
      polyline(ctx, [toScreen(apply(matrix, [-GRID, i])), toScreen(apply(matrix, [GRID, i]))]);
    }
    ctx.globalAlpha = 1;
  }

  const square = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ].map((point) => toScreen(apply(matrix, point)));

  if (show.picture) {
    const [[a, b], [c, d]] = matrix;
    const size = picture.width;
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.transform((scale * a) / size, (-scale * c) / size, (-scale * b) / size, (scale * d) / size, ox + scale * b, oy - scale * d);
    ctx.drawImage(picture, 0, 0);
    ctx.restore();
  }

  ctx.fillStyle = COLORS.warm;
  ctx.globalAlpha = show.picture ? 0 : 0.18;
  ctx.beginPath();
  square.forEach(([x, y], index) => (index ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = COLORS.warm;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.strokeStyle = COLORS.muted;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  polyline(ctx, [toScreen([0, 0]), toScreen([1, 0]), toScreen([1, 1]), toScreen([0, 1]), toScreen([0, 0])]);
  ctx.setLineDash([]);

  if (show.eigen && analysis) {
    ctx.strokeStyle = COLORS.violet;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    analysis.eigenvectors.forEach((item) => {
      const [vx, vy] = item.vector;
      polyline(ctx, [toScreen([-vx * 2 * extent, -vy * 2 * extent]), toScreen([vx * 2 * extent, vy * 2 * extent])]);
      const [lx, ly] = toScreen([vx * (RANGE - 0.6), vy * (RANGE - 0.6)]);
      text(ctx, `λ = ${formatNumber(item.value, 3)}`, lx + 6, ly - 6, { color: COLORS.violet, size: 12, weight: 600 });
    });
    ctx.setLineDash([]);
  }

  const origin = toScreen([0, 0]);
  const [first, second] = columns();
  drawArrow(ctx, origin, toScreen(first), COLORS.accent, "î′");
  drawArrow(ctx, origin, toScreen(second), COLORS.good, "ĵ′");
});

function complexText({ re, im }) {
  if (Math.abs(im) < 1e-9) {
    return formatNumber(re, 4);
  }
  return `${formatNumber(re, 4)} ${im < 0 ? "−" : "+"} ${formatNumber(Math.abs(im), 4)}i`;
}

function vectorText([x, y]) {
  return `(${formatNumber(x, 3)}; ${formatNumber(y, 3)})`;
}

function renderFormula() {
  const [[a, b], [c, d]] = state.matrix;
  const value = (number) => formatNumber(Number(number.toFixed(3)), 3).replace(",", "{,}").replace("−", "-");
  const formula = $("#formula");
  formula.innerHTML = "<div></div><div></div>";
  const [matrixLine, detLine] = formula.querySelectorAll("div");
  renderTex(matrixLine, `A = \\begin{pmatrix} ${value(a)} & ${value(b)} \\\\ ${value(c)} & ${value(d)} \\end{pmatrix}`, true);
  renderTex(detLine, `\\det A = ad - bc = ${value(a * d - b * c)}`, true);
}

function render() {
  renderFormula();
  const { analysis } = state;
  if (analysis) {
    const [first, second] = analysis.eigenvalues;
    renderMetrics($("#metrics"), [
      {
        label: "det A — масштаб площади",
        value: formatNumber(analysis.determinant, 3),
        chip: ORIENTATION[analysis.orientation],
      },
      { label: "λ₁", value: complexText(first) },
      { label: "λ₂", value: complexText(second) },
    ]);
    $("#linear-kind").textContent = `Тип: ${analysis.kind.title}.`;
    const vectors = analysis.every_vector_is_eigen
      ? "любой ненулевой вектор"
      : analysis.eigenvectors.length
        ? analysis.eigenvectors.map((item) => `${vectorText(item.vector)} при λ = ${formatNumber(item.value, 3)}`).join("<br>")
        : "вещественных нет: есть поворот";
    const inverse = analysis.inverse
      ? `((${analysis.inverse[0].map((v) => formatNumber(v, 3)).join("; ")}), (${analysis.inverse[1]
          .map((v) => formatNumber(v, 3))
          .join("; ")}))`
      : "не существует (det A = 0)";
    $("#linear-facts").innerHTML =
      `<dt>След tr A</dt><dd>${escapeHtml(formatNumber(analysis.trace, 4))}</dd>` +
      `<dt>Собственные векторы</dt><dd>${vectors}</dd>` +
      `<dt>Обратная A⁻¹</dt><dd>${escapeHtml(inverse)}</dd>`;
  }
  redraw();
}

const loader = createLoader({
  onData: (data) => {
    state.analysis = data;
    showError($("#linear-error"), null);
    render();
  },
  onError: (error) => showError($("#linear-error"), error),
});

function load() {
  const matrix = state.matrix.map((row) => row.map((value) => Number(value.toFixed(4))));
  loader(JSON.stringify(matrix), (signal) => request("/linear/analyze/", { matrix }, signal));
}

const cells = $("#linear-cells");
const setters = [];
for (let row = 0; row < 2; row += 1) {
  for (let column = 0; column < 2; column += 1) {
    const input = document.createElement("input");
    input.className = "input";
    input.inputMode = "decimal";
    input.value = String(state.matrix[row][column]);
    input.setAttribute("aria-label", ["a", "b", "c", "d"][row * 2 + column]);
    cells.append(input);
    setters.push(
      bindNumberInput(input, {
        min: -100,
        max: 100,
        onChange: (value) => {
          tween.stop();
          state.matrix[row][column] = value;
          load();
          render();
        },
      }),
    );
  }
}

function syncInputs() {
  state.matrix.flat().forEach((value, index) => setters[index](Number(value.toFixed(3))));
}

function setMatrix(matrix) {
  state.matrix = matrix;
  syncInputs();
  load();
  render();
}

function animateTo(target) {
  const from = state.matrix.map((row) => row.slice());
  tween.run(600, (t) => {
    setMatrix(from.map((row, i) => row.map((value, j) => value + (target[i][j] - value) * t)));
  });
}

$("#linear-presets").addEventListener("click", (event) => {
  const button = event.target.closest("[data-preset]");
  const preset = button && state.presets.find((item) => item.id === button.dataset.preset);
  if (preset) {
    animateTo(preset.matrix);
  }
});

[
  ["#linear-show-grid", "grid"],
  ["#linear-show-picture", "picture"],
  ["#linear-show-eigen", "eigen"],
].forEach(([selector, key]) => {
  $(selector).addEventListener("change", (event) => {
    state.show[key] = event.target.checked;
    redraw();
  });
});

let dragging = null;
canvas.addEventListener("pointerdown", (event) => {
  const { x, y, width, height } = pointerPosition(event);
  const { toScreen } = view(width, height);
  const tips = columns().map((point) => toScreen(point));
  const index = tips.findIndex(([tx, ty]) => Math.hypot(tx - x, ty - y) <= HANDLE_RADIUS);
  if (index >= 0) {
    dragging = index;
    tween.stop();
    canvas.setPointerCapture(event.pointerId);
  }
});
canvas.addEventListener("pointermove", (event) => {
  const { x, y, width, height } = pointerPosition(event);
  const { toScreen, toWorld } = view(width, height);
  if (dragging === null) {
    const near = columns().some((point) => {
      const [tx, ty] = toScreen(point);
      return Math.hypot(tx - x, ty - y) <= HANDLE_RADIUS;
    });
    canvas.style.cursor = near ? "grab" : "crosshair";
    return;
  }
  const [wx, wy] = toWorld(x, y).map((value) => Math.round(value * 20) / 20);
  const matrix = state.matrix.map((row) => row.slice());
  matrix[0][dragging] = Math.max(-100, Math.min(100, wx));
  matrix[1][dragging] = Math.max(-100, Math.min(100, wy));
  setMatrix(matrix);
});
const stopDragging = () => {
  dragging = null;
};
canvas.addEventListener("pointerup", stopDragging);
canvas.addEventListener("pointercancel", stopDragging);

async function init() {
  render();
  load();
  try {
    const data = await request("/linear/presets/");
    state.presets = data.presets;
    $("#linear-presets").innerHTML = data.presets
      .map((item) => `<button type="button" class="button" data-preset="${item.id}">${escapeHtml(item.title)}</button>`)
      .join("");
  } catch (error) {
    showError($("#linear-error"), error);
  }
}

init();
