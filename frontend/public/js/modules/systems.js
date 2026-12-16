import { $, renderMetrics, showError } from "../core/ui.js";

const initial = [[1, 1, 3], [2, -1, 0]];
const zero = (value) => Math.abs(value) < 1e-10;
const rowName = (row) => row === 0 ? "R₁" : "R₂";
const format = (n) => (Math.round(n * 1e6) / 1e6 || 0).toLocaleString("ru", { maximumFractionDigits: 6 });
let matrix = initial.map((row) => [...row]);
let highlighted = -1;
const error = $("#error");
const next = $("#next");
const rows = matrix.map((row, i) => {
  const tr = document.createElement("tr");
  $("#system-matrix").append(tr);
  const fields = row.map((_, j) => {
    const td = document.createElement("td");
    tr.append(td);
    const input = document.createElement("input");
    input.type = "text";
    input.inputMode = "decimal";
    input.className = "input";
    input.setAttribute("aria-label", "Строка " + (i + 1) + ", столбец " + ["x", "y", "b"][j]);
    td.append(input);
    input.addEventListener("input", () => {
      const raw = input.value.trim().replace(",", ".");
      const value = Number(raw);
      if (!raw || !Number.isFinite(value) || Math.abs(value) > 1e7) {
        input.setCustomValidity("Введите число от −10⁷ до 10⁷.");
        syncControls();
        return;
      }
      input.setCustomValidity("");
      matrix[i][j] = value;
      highlighted = -1;
      showError(error, null);
      render("Коэффициент изменён. Можно продолжить методом Гаусса.");
    });
    input.addEventListener("blur", () => {
      if (!input.validity.valid) {
        input.value = String(matrix[i][j]);
        input.setCustomValidity("");
        syncControls();
      }
    });
    return input;
  });
  return { tr, fields };
});

function gaussStep() {
  let row = 0;
  for (let col = 0; col < 2 && row < 2; col += 1) {
    if (zero(matrix[row][col])) {
      if (row === 0 && !zero(matrix[1][col])) return ["swap", 0, 1, "R₁ ↔ R₂"];
      continue;
    }
    const pivot = matrix[row][col];
    if (!zero(pivot - 1)) return ["scale", row, 1 / pivot, rowName(row) + " ← " + rowName(row) + " / (" + format(pivot) + ")"];
    const other = 1 - row;
    const value = matrix[other][col];
    if (!zero(value)) return ["add", other, -value, rowName(other) + " ← " + rowName(other) + " + (" +
      format(-value) + ") · " + rowName(row)];
    row += 1;
  }
  return null;
}

function solution() {
  const empty = ([a, b]) => zero(a) && zero(b);
  if (matrix.some((row) => empty(row) && !zero(row[2]))) return "Система не имеет решений.";
  if (matrix.some(empty)) return "У системы бесконечно много решений.";
  return "Решение системы: x = " + format(matrix[0][2]) + ", y = " + format(matrix[1][2]) + ".";
}

function syncControls() {
  const invalid = rows.some(({ fields }) => fields.some((input) => !input.validity.valid));
  next.disabled = invalid || !gaussStep();
  $("#apply").disabled = invalid;
}
function render(message) {
  $("#step").textContent = message;
  renderMetrics($("#metrics"), matrix.map(([a, b, c], i) => ({
    label: "Уравнение " + (i + 1),
    value: format(a) + "x + (" + format(b) + ")y = " + format(c),
  })));
  rows.forEach(({ tr, fields }, i) => {
    tr.classList.toggle("system-row-active", i === highlighted);
    fields.forEach((field, j) => {
      if (document.activeElement !== field) field.value = String(matrix[i][j]);
    });
  });
  syncControls();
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
  const step = gaussStep();
  if (step && transform(...step) && !gaussStep()) {
    render(step[3] + ". " + solution());
  }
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
  if (transform(op, row, factor, label) && !gaussStep()) render(label + ". " + solution());
});
$("#reset").addEventListener("click", () => {
  matrix = initial.map((row) => [...row]);
  highlighted = -1;
  rows.forEach(({ fields }) => fields.forEach((input) => input.setCustomValidity("")));
  showError(error, null);
  render("Измените числа в матрице, выберите операцию или выполните следующий шаг Гаусса.");
});
render("Измените числа в матрице, выберите операцию или выполните следующий шаг Гаусса.");
