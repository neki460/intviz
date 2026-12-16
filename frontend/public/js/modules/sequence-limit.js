import { createLoader, request } from "../core/api.js";
import { COLORS, dot, polyline, setupCanvas, text } from "../core/canvas.js";
import { $, bindSlider, renderMetrics, renderTex, showError } from "../core/ui.js";

const presets = {
  approach: ["2 + 1/n", 2],
  alternate: ["2 + (-1)^n/n", 2],
  diverge: ["(-1)^n", 0],
};
const example = $("#sequence-example");
const expression = $("#sequence-expression");
const target = $("#sequence-target");
const epsilon = $("#sequence-epsilon");
const count = $("#sequence-count");
const error = $("#sequence-error");
const loading = $("#sequence-loading");
const format = (value) => value.toLocaleString("ru", { maximumFractionDigits: 4 });
let submitted = expression.value;
let values = [];

const redraw = setupCanvas($("#sequence-scene"), (ctx, width, height) => {
  const a = target.valueAsNumber;
  const e = epsilon.valueAsNumber;
  if (!target.validity.valid) return;
  const finite = values.filter(Number.isFinite);
  const radius = Math.max(e * 1.65, ...finite.map((value) => Math.abs(value - a)));
  const y = (value) => height / 2 - (value - a) / radius * (height / 2 - 30);
  const left = 40;
  const right = width - 18;
  const x = (n) => left + (n - 1) / Math.max(1, Number(count.value) - 1) * (right - left);
  ctx.fillStyle = COLORS.good + "25";
  ctx.fillRect(left, y(a + e), right - left, y(a - e) - y(a + e));
  ctx.strokeStyle = COLORS.lineStrong;
  polyline(ctx, [[left, 22], [left, height - 23], [right, height - 23]]);
  text(ctx, "aₙ", 10, 22);
  text(ctx, "1", left, height - 7);
  text(ctx, count.value + "  n", right, height - 7, { align: "right" });
  for (const [level, label, color] of [
    [a, "A", COLORS.violet],
    [a + e, "A+ε", COLORS.good],
    [a - e, "A−ε", COLORS.good],
  ]) {
    ctx.strokeStyle = color;
    ctx.setLineDash(label === "A" ? [] : [5, 4]);
    polyline(ctx, [[left, y(level)], [right, y(level)]]);
    ctx.setLineDash([]);
  }
  for (const [index, value] of values.entries()) {
    if (!Number.isFinite(value)) continue;
    ctx.fillStyle = COLORS.accent;
    dot(ctx, x(index + 1), y(value), values.length > 100 ? 2 : 3.5);
  }
  const centerY = y(a);
  ctx.fillStyle = COLORS.violet;
  dot(ctx, left, centerY, 4);
  const labelGap = Math.max(15, Math.abs(y(a + e) - centerY));
  for (const [label, offset, color] of [["A+ε", -labelGap, COLORS.good], ["A", 0, COLORS.violet], ["A−ε", labelGap, COLORS.good]]) {
    text(ctx, label, left - 5, centerY + offset, { align: "right", baseline: "middle", color });
  }
});
function update() {
  const a = target.valueAsNumber;
  const e = epsilon.valueAsNumber;
  const lastOutside = values.findLastIndex((value) => value === null || value <= a - e || value >= a + e);
  renderMetrics($("#sequence-metrics"), target.validity.valid ? [
    { label: "Предел A", value: format(a) },
    { label: "ε-окрестность (A−ε, A+ε)", value: "(" + format(a - e) + "; " + format(a + e) + ")" },
    { label: "Все показанные члены внутри начиная с", value: values.length && lastOutside + 1 < values.length ? "n = " + (lastOutside + 2) : "—" },
  ] : []);
  redraw();
}
const loader = createLoader({
  onStart() {
    loading.hidden = false;
    values = [];
    showError(error, null);
    update();
  },
  onData(data) {
    loading.hidden = true;
    values = data.values;
    renderTex($("#sequence-formula"), "a_n = " + data.latex, true);
    update();
  },
  onError(problem) {
    loading.hidden = true;
    showError(error, problem);
  },
});
function load() {
  const body = { expression: submitted, count: count.valueAsNumber };
  loader(JSON.stringify(body), (signal) => request("/sequence/terms/", body, signal));
}
function submit() {
  submitted = expression.value;
  load();
}
$("#sequence-input").addEventListener("submit", (event) => {
  event.preventDefault();
  submit();
});
expression.addEventListener("input", () => { example.value = "custom"; });
example.addEventListener("change", () => {
  const preset = presets[example.value];
  if (!preset) {
    expression.focus();
    return;
  }
  [expression.value, target.value] = preset;
  update();
  submit();
});
target.addEventListener("input", update);
bindSlider(epsilon, update, format);
bindSlider(count, load);
update();
load();
