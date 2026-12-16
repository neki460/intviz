import { $ } from "../core/ui.js";

const size = $("#product-size");
const left = $("#product-a");
const right = $("#product-b");
const result = $("#product-c");
const panes = [left, right, result];
let selected = 0;
let matrices;

function render() {
  const n = Number(size.value);
  const i = Math.floor(selected / n);
  const j = selected % n;
  const [a, b] = matrices;
  [...left.children].forEach((input, k) => input.classList.toggle("product-row", Math.floor(k / n) === i));
  [...right.children].forEach((input, k) => input.classList.toggle("product-column", k % n === j));
  [...result.children].forEach((button, k) => {
    const row = Math.floor(k / n);
    const col = k % n;
    button.textContent = a[row].reduce((sum, value, t) => sum + value * b[t][col], 0);
    button.classList.toggle("button--active", k === selected);
    button.setAttribute("aria-pressed", String(k === selected));
  });
  const symbol = "C" + String(i + 1).replace(/[1-3]/g, (c) => "₀₁₂₃"[c]) +
    String(j + 1).replace(/[1-3]/g, (c) => "₀₁₂₃"[c]);
  $("#product-heading").textContent = "Как получается " + symbol;
  $("#product-caption").textContent = "Строка " + (i + 1) + " матрицы A (синяя) × столбец " + (j + 1) + " матрицы B (зелёный).";
  const terms = a[i].map((value, k) => {
    const item = document.createElement("li");
    item.textContent = "a" + (i + 1) + (k + 1) + " × b" + (k + 1) + (j + 1) + " = " +
      value + " × (" + b[k][j] + ") = " + value * b[k][j];
    return item;
  });
  $("#product-terms").replaceChildren(...terms);
  const products = a[i].map((value, k) => value * b[k][j]);
  $("#product-sum").textContent = symbol + " = " + products.join(" + ") + " = " + products.reduce((sum, value) => sum + value, 0);
}

function reset() {
  const n = Number(size.value);
  matrices = [
    [[1, 2, 0], [3, 4, 1], [1, 0, 2]],
    [[2, 0, 1], [1, 3, 0], [0, 1, 2]],
  ].map((matrix) => matrix.slice(0, n).map((row) => row.slice(0, n)));
  selected = 0;
  for (const pane of panes) {
    pane.style.setProperty("--matrix-size", n);
    pane.replaceChildren();
  }
  matrices.forEach((matrix, operand) => matrix.forEach((row, i) => row.forEach((value, j) => {
    const input = document.createElement("input");
    input.className = "input";
    input.type = "number";
    input.required = true;
    input.min = "-99";
    input.max = "99";
    input.step = "1";
    input.value = value;
    input.setAttribute("aria-label", (operand === 0 ? "A" : "B") + " строка " + (i + 1) + ", столбец " + (j + 1));
    input.addEventListener("input", () => {
      if (!input.validity.valid) return;
      row[j] = input.valueAsNumber;
      render();
    });
    input.addEventListener("change", () => { if (!input.validity.valid) input.value = row[j]; });
    panes[operand].append(input);
  })));
  for (let k = 0; k < n * n; k += 1) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "button";
    button.setAttribute("aria-label", "Элемент C" + (Math.floor(k / n) + 1) + (k % n + 1));
    button.addEventListener("click", () => { selected = k; render(); });
    result.append(button);
  }
  render();
}

$("#product-next").addEventListener("click", () => {
  selected = (selected + 1) % (Number(size.value) ** 2);
  render();
});
size.addEventListener("change", reset);
reset();
