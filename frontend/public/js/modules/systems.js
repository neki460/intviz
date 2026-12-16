import { COLORS, polyline, setupCanvas, text } from "../core/canvas.js";
import { $, renderMetrics, showError } from "../core/ui.js";

const initial = [[1, 1, 3], [2, -1, 0]];
const steps = [
  ["add", 1, -2, "R₂ ← R₂ − 2R₁"],
  ["scale", 1, -1 / 3, "R₂ ← −⅓R₂"],
  ["add", 0, -1, "R₁ ← R₁ − R₂"],
];
const format = (n) => (Math.round(n * 1e6) / 1e6 || 0).toLocaleString("ru", { maximumFractionDigits: 6 });
let matrix = initial.map((row) => [...row]);
let guideIndex = 0;
let highlighted = -1;
const error = $("#error");
const next = $("#next");
const redraw = setupCanvas($("#matrix-scene"), (ctx, w, h) => {
  const size = Math.min(96, (w - 48) / 3);
  const x = w / 2 - size;
  const y = h / 2 - 35;
  if (highlighted >= 0) {
    ctx.fillStyle = COLORS.accentSoft;
    ctx.fillRect(x - size / 2, y + highlighted * 70 - 30, size * 3, 60);
  }
  ctx.strokeStyle = COLORS.lineStrong;
  polyline(ctx, [[x + size * 1.5, y - 52], [x + size * 1.5, y + 108]]);
  ["x", "y", "b"].forEach((label, col) => text(ctx, label, x + col * size, y - 43, { align: "center", size: 15 }));
  matrix.forEach((row, i) => row.forEach((value, col) =>
    text(ctx, format(value), x + col * size, y + 70 * i, {
      align: "center", baseline: "middle", size: 20, color: COLORS.ink,
    })));
});
function render(message) {
  $("#step").textContent = message;
  renderMetrics($("#metrics"), matrix.map(([a, b, c], i) => ({
    label: "Уравнение " + (i + 1),
    value: format(a) + "x + (" + format(b) + ")y = " + format(c),
  })));
  redraw();
}
function transform(op, row, factor, label) {
  const other = 1 - row;
  const updated = matrix.map((line) => [...line]);
  if (op === "swap") {
    [updated[row], updated[other]] = [updated[other], updated[row]];
  } else {
    updated[row] = matrix[row].map((value, i) =>
      op === "scale" ? value * factor : value + factor * matrix[other][i]);
  }
  if (updated.flat().some((value) => !Number.isFinite(value) || Math.abs(value) > 1e7)) {
    showError(error, "Слишком большие коэффициенты. Выберите меньший множитель.");
    return false;
  }
  showError(error, null);
  matrix = updated;
  highlighted = row;
  render(label + (op === "swap" ? ". Строки переставлены." : ". Правая часть также изменилась по тому же правилу."));
  return true;
}
next.addEventListener("click", () => {
  const [op, row, factor, label] = steps[guideIndex];
  if (!transform(op, row, factor, label)) return;
  guideIndex += 1;
  next.disabled = guideIndex === steps.length;
  if (next.disabled) render(label + ". Решение системы: x = 1, y = 2.");
});
$("#apply").addEventListener("click", () => {
  const op = $("#operation").value;
  const row = Number($("#row").value);
  const factor = $("#factor").valueAsNumber;
  if (op !== "swap" && (!Number.isFinite(factor) || (op === "scale" && factor === 0))) {
    showError(error, "Введите число. При масштабировании множитель должен быть ненулевым.");
    return;
  }
  const r = row === 0 ? "R₁" : "R₂";
  const other = row === 0 ? "R₂" : "R₁";
  const label = {swap: r + " ↔ " + other, scale: r + " ← " + format(factor) + " · " + r,
    add: r + " ← " + r + " + (" + format(factor) + ") · " + other}[op];
  if (transform(op, row, factor, label)) next.disabled = true;
});
$("#reset").addEventListener("click", () => {
  matrix = initial.map((row) => [...row]);
  guideIndex = 0;
  highlighted = -1;
  next.disabled = false;
  showError(error, null);
  render("Выберите операцию или пройдите решение методом Гаусса.");
});
render("Выберите операцию или пройдите решение методом Гаусса.");
