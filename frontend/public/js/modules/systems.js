import { $, renderMetrics, showError } from "../core/ui.js";

const example = "x + y = 3\n2x - y = 0";
const zero = (value) => Math.abs(value) < 1e-10;
const rowName = (row) => "R" + "₁₂₃₄₅₆"[row];
const format = (n) => (Math.round(n * 1e6) / 1e6 || 0).toLocaleString("ru", { maximumFractionDigits: 6 });
const error = $("#error");
const inputError = $("#equations-error");
const next = $("#next");
const rowSelect = $("#row");
const otherSelect = $("#other-row");
const operation = $("#operation");
let matrix;
let names;
let rows;
let highlighted = -1;

function parseSide(side) {
  const values = new Map();
  if (!side) throw new Error("Заполните обе части уравнения.");
  const term = /([+-]?)(?:(\d+(?:\.\d+)?|\.\d+)(?:\/(\d+(?:\.\d+)?|\.\d+))?)?(\*?)(x[1-6]|[xyzuvw])?/gy;
  let end = 0;
  while (end < side.length) {
    const match = term.exec(side);
    if (!match || match[0] === "" || (end && !match[1]) || (match[4] && (!match[2] || !match[5])) ||
      (!match[2] && !match[5])) throw new Error("Допустимы линейные слагаемые, например 2x, -y или 1/2*x3.");
    const [, sign, numerator, denominator, , name = ""] = match;
    const value = (sign === "-" ? -1 : 1) * Number(numerator ?? 1) / Number(denominator ?? 1);
    if (!Number.isFinite(value) || Math.abs(value) > 1e7) throw new Error("Проверьте величину коэффициента и знаменатель.");
    values.set(name, (values.get(name) ?? 0) + value);
    end = term.lastIndex;
  }
  return values;
}

function parseSystem(source) {
  const lines = source.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (!lines.length || lines.length > 6) throw new Error("Введите от одного до шести уравнений, по одному на строке.");
  const unknowns = new Set();
  const equations = lines.map((line, i) => {
    try {
      const parts = line.toLowerCase().replace(/\s/g, "").replace(/−/g, "-").replace(/,/g, ".").split("=");
      if (parts.length !== 2) throw new Error("В строке должен быть один знак =.");
      const left = parseSide(parts[0]);
      const right = parseSide(parts[1]);
      for (const [name, value] of right) left.set(name, (left.get(name) ?? 0) - value);
      for (const name of left.keys()) if (name) unknowns.add(name);
      return left;
    } catch (problem) {
      throw new Error("Уравнение " + (i + 1) + ". " + problem.message);
    }
  });
  const variables = [...unknowns].sort((a, b) => {
    const order = ["x","y","z","u","v","w","x1","x2","x3","x4","x5","x6"];
    return order.indexOf(a) - order.indexOf(b);
  });
  if (!variables.length || variables.length > 6) throw new Error("Используйте от одной до шести переменных.");
  const values = equations.map((line) => [...variables.map((name) => line.get(name) ?? 0), -(line.get("") ?? 0)]);
  if (values.flat().some((k) => Math.abs(k) > 1e7)) throw new Error("Суммарные коэффициенты превышают 10⁷.");
  return [variables, values];
}

function gaussStep() {
  let row = 0;
  for (let col = 0; col < names.length && row < matrix.length; col += 1) {
    if (zero(matrix[row][col])) {
      const replacement = matrix.findIndex((line, i) => i > row && !zero(line[col]));
      if (replacement >= 0) return ["swap", row, replacement, 1, rowName(row) + " ↔ " + rowName(replacement)];
      continue;
    }
    const pivot = matrix[row][col];
    if (!zero(pivot - 1)) return ["scale", row, row, 1 / pivot, rowName(row) + " ← " + rowName(row) + " / (" + format(pivot) + ")"];
    const other = matrix.findIndex((line, i) => i !== row && !zero(line[col]));
    if (other >= 0) {
      const factor = -matrix[other][col];
      return ["add", other, row, factor, rowName(other) + " ← " + rowName(other) + " + (" + format(factor) + ") · " + rowName(row)];
    }
    row += 1;
  }
  return null;
}

function solution() {
  const pivots = matrix.map((row) => row.slice(0, -1).findIndex((value) => !zero(value)));
  if (matrix.some((row, i) => pivots[i] < 0 && !zero(row.at(-1)))) return "Система не имеет решений.";
  if (pivots.filter((col) => col >= 0).length < names.length) return "У системы бесконечно много решений.";
  return "Решение системы: " + names.map((name, col) => name + " = " + format(matrix[pivots.indexOf(col)].at(-1))).join(", ") + ".";
}

function syncControls() {
  const invalid = rows.some(({ fields }) => fields.some((input) => !input.validity.valid));
  next.disabled = invalid || !gaussStep();
  $("#apply").disabled = invalid || (operation.value !== "scale" && matrix.length < 2);
  otherSelect.disabled = operation.value === "scale";
  $("#factor").disabled = operation.value === "swap";
}

function render(message) {
  $("#step").textContent = message;
  renderMetrics($("#metrics"), matrix.map((row, i) => ({
    label: "Уравнение " + (i + 1),
    value: names.map((name, j) => "(" + format(row[j]) + ")" + name).join(" + ") + " = " + format(row.at(-1)),
  })));
  rows.forEach(({ tr, fields }, i) => {
    tr.classList.toggle("system-row-active", i === highlighted);
    fields.forEach((field, j) => {
      if (document.activeElement !== field) field.value = String(matrix[i][j]);
    });
  });
  syncControls();
}

function transform(op, row, other, factor, label) {
  const updated = matrix.map((line) => [...line]);
  if (op === "swap") {
    [updated[row], updated[other]] = [updated[other], updated[row]];
  } else {
    updated[row] = matrix[row].map((value, i) =>
      op === "scale" ? value * factor : value + factor * matrix[other][i]);
  }
  if (updated.flat().some((value) => !Number.isFinite(value))) {
    showError(error, "Коэффициенты слишком велики для численного расчёта.");
    return;
  }
  showError(error, null);
  matrix = updated;
  highlighted = row;
  render(label + ". " + (gaussStep() ? "Правая часть преобразована вместе с коэффициентами." : solution()));
}

function buildMatrix(source) {
  [names, matrix] = parseSystem(source);
  highlighted = -1;
  showError(error, null);
  const columns = [...names, "b"];
  const head = $("#system-head");
  const body = $("#system-matrix");
  head.replaceChildren(...columns.map((name) => {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = name;
    return th;
  }));
  body.replaceChildren();
  rows = matrix.map((row, i) => {
    const tr = body.insertRow();
    const fields = row.map((_, j) => {
      const input = document.createElement("input");
      input.type = "text";
      input.inputMode = "decimal";
      input.className = "input";
      input.setAttribute("aria-label", "Строка " + (i + 1) + ", столбец " + columns[j]);
      tr.insertCell().append(input);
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
        render(gaussStep() ? "Коэффициент изменён. Можно продолжить методом Гаусса." : solution());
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
  for (const select of [rowSelect, otherSelect]) {
    select.replaceChildren(...matrix.map((_, i) => new Option(rowName(i), String(i))));
  }
  otherSelect.selectedIndex = matrix.length > 1 ? 1 : 0;
  render(gaussStep() ? "Система загружена. Выполните следующий шаг Гаусса или выберите операцию." : solution());
}

next.addEventListener("click", () => {
  const step = gaussStep();
  if (step) transform(...step);
});
operation.addEventListener("change", syncControls);
$("#apply").addEventListener("click", () => {
  const op = operation.value;
  const row = Number(rowSelect.value);
  const other = Number(otherSelect.value);
  const factor = $("#factor").valueAsNumber;
  if (op !== "scale" && row === other) {
    showError(error, "Выберите две разные строки.");
    return;
  }
  if (op !== "swap" && (!Number.isFinite(factor) || (op === "scale" && factor === 0))) {
    showError(error, "Введите число. При масштабировании множитель должен быть ненулевым.");
    return;
  }
  const r = rowName(row);
  const s = rowName(other);
  const label = {swap: r + " ↔ " + s, scale: r + " ← " + format(factor) + " · " + r,
    add: r + " ← " + r + " + (" + format(factor) + ") · " + s}[op];
  transform(op, row, other, factor, label);
});
const equations = $("#equations");
$("#equations-form").addEventListener("submit", (event) => {
  event.preventDefault();
  try {
    buildMatrix(equations.value);
    showError(inputError, null);
  } catch (problem) {
    showError(inputError, problem.message);
  }
});
$("#reset").addEventListener("click", () => {
  equations.value = example;
  showError(inputError, null);
  buildMatrix(example);
});
equations.value = example;
buildMatrix(example);
