import { arrow, COLORS, polyline, setupCanvas, text } from "../core/canvas.js";
import { $, renderMetrics, showError } from "../core/ui.js";

const presets = { 2: [[3, 2], [1, 4]], 3: [[2, 1, 3], [0, 4, 1], [1, 2, 2]] };
const size = $("#size");
const inputs = $("#matrix-input");
const error = $("#error");
let matrix;
let step = 0;
const format = (n) => (Math.round(n * 1e6) / 1e6 || 0).toLocaleString("ru", { maximumFractionDigits: 6 });
function diagonals(n) {
  if (n === 2) return [{ columns: [0, 1], sign: 1 }, { columns: [1, 0], sign: -1 }];
  return [1, -1].flatMap((sign) => Array.from({ length: 3 }, (_, start) => ({
    columns: Array.from({ length: 3 }, (_, row) => start + (sign > 0 ? row : 2 - row)),
    sign,
  })));
}
function product({ columns }) {
  return columns.reduce((value, col, row) => value * matrix[row][col % matrix.length], 1);
}
const redraw = setupCanvas($("#matrix-scene"), (ctx, w, h) => {
  const n = matrix.length;
  const count = n === 3 ? 5 : 2;
  const cell = Math.min(80, (w - 38) / count);
  const x = (w - cell * (count - 1)) / 2;
  const y = h / 2 - cell * (n - 1) / 2;
  const path = diagonals(n)[step];
  const color = path.sign > 0 ? COLORS.good : COLORS.warm;
  ctx.strokeStyle = ctx.fillStyle = color;
  ctx.lineWidth = 3;
  const first = path.columns[0];
  const last = path.columns[n - 1];
  arrow(ctx, x + first * cell, y, x + last * cell, y + (n - 1) * cell);
  if (n === 3) {
    ctx.strokeStyle = COLORS.lineStrong;
    const divider = x + 2.5 * cell;
    polyline(ctx, [[divider, y - 36], [divider, y + 2 * cell + 36]]);
    text(ctx, "Повтор первых двух столбцов", w/2, y + 2 * cell + 56, {align:"center"});
  }
  matrix.forEach((row, i) => {
    row.forEach((_, j) => {
      const field = inputs.children[i * n + j];
      field.style.left = (x + j * cell) + "px";
      field.style.top = (y + i * cell) + "px";
      field.style.width = Math.min(64, cell - 8) + "px";
      field.classList.toggle("determinant-active", path.columns[i] === j);
    });
    for (let col = n; col < count; col += 1) {
      const px = x + col * cell;
      const py = y + i * cell;
      const active = path.columns[i] === col;
      ctx.fillStyle = active ? COLORS.accentSoft : COLORS.surface;
      ctx.fillRect(px - 22, py - 15, 44, 30);
      text(ctx, format(row[col % n]), px, py, {
        align: "center", baseline: "middle", size: 17,
        color: active ? color : col >= n ? COLORS.muted : COLORS.ink,
      });
    }
  });
});
function render() {
  const paths = diagonals(matrix.length);
  const current = paths[step];
  const signed = paths.map((path) => path.sign * product(path));
  const terms = current.columns.map((col, row) => format(matrix[row][col % matrix.length])).join(" × ");
  const sign = current.sign > 0 ? "+" : "−";
  $("#step").textContent = "Шаг " + (step + 1) + " из " + paths.length + " · " + sign + " (" + terms + ") = " + format(signed[step]);
  renderMetrics($("#metrics"), [
    { label: "Сумма показанных слагаемых", value: format(signed.slice(0, step + 1).reduce((a,b) => a+b)) },
    { label: "Определитель", value: step === paths.length - 1 ? format(signed.reduce((a,b) => a+b)) : "После последнего шага" },
  ]);
  const minor = $("#minor-example");
  if (matrix.length === 3) {
    const minors = matrix[0].map((_, column) => {
      const [[a, b], [c, d]] = matrix.slice(1).map((row) => row.filter((_, j) => j !== column));
      return a * d - b * c;
    });
    const cofactors = minors.map((value, column) => column === 1 ? -value : value);
    const total = cofactors.reduce((sum, value, column) => sum + matrix[0][column] * value, 0);
    minor.textContent = "Разложение по первой строке. Миноры M₁₁, M₁₂, M₁₃: " + minors.join(", ") +
      ". Дополнения C₁₁, C₁₂, C₁₃: " + cofactors.join(", ") + ". det A = " +
      matrix[0].map((value, column) => value + " × (" + cofactors[column] + ")").join(" + ") + " = " + total + ".";
  } else {
    minor.textContent = "Разложение по первой строке: det A = " + matrix[0][0] + " × " + matrix[1][1] +
      " − " + matrix[0][1] + " × " + matrix[1][0] + ".";
  }
  $("#next").disabled = step === paths.length - 1;
  redraw();
}
function reset() {
  matrix = presets[size.value].map((row) => [...row]);
  step = 0;
  inputs.replaceChildren();
  matrix.forEach((row, i) => row.forEach((value, j) => {
    const field = document.createElement("input");
    field.type = "number";
    field.className = "input";
    field.min = "-99";
    field.max = "99";
    field.step = "1";
    field.required = true;
    field.value = value;
    field.setAttribute("aria-label", "Строка " + (i + 1) + ", столбец " + (j + 1));
    field.addEventListener("input", () => {
      if (!field.validity.valid) {
        showError(error, "Введите целое число от −99 до 99.");
        return;
      }
      showError(error, null);
      matrix[i][j] = field.valueAsNumber;
      step = 0;
      render();
    });
    field.addEventListener("blur", () => { if (!field.validity.valid) field.value = matrix[i][j]; });
    inputs.append(field);
  }));
  showError(error, null);
  render();
}
$("#next").addEventListener("click", () => { step += 1; render(); });
$("#reset").addEventListener("click", reset);
size.addEventListener("change", reset);
reset();
