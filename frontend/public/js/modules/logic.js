import { COLORS, fillBackground, setupCanvas, text } from "../core/canvas.js";
import { $, chip, renderMetrics } from "../core/ui.js";
import { evaluate, inputsForRow, layout, parse } from "./logic-parser.js";

const PRESETS = {
  sql: { expression: "(A and B) or C", note: "A — возраст ≥ 18, B — оплата прошла, C — администратор." },
  sum: { expression: "A xor B", note: "A и B — складываемые биты. S = 1, когда ровно один из них равен 1." },
  carry: { expression: "A and B", note: "Перенос в старший разряд: 1 + 1 = 10₂." },
  mux: {
    expression: "(A and not C) or (B and C)",
    note: "При C = 0 на выход идёт A, при C = 1 — B. Так процессор выбирает источник данных.",
  },
  morgan: { expression: "not (A and B)", note: "Введите (not A) or (not B): таблица истинности совпадёт." },
};
const CUSTOM_NOTE = "Операции: and, or, xor, not и скобки. Переменные A, B, C.";
const VARIABLES = ["A", "B", "C"];
const SYMBOL = { and: "&", or: "1", xor: "=1", not: "1" };
const GATE_WIDTH = 42;

const state = { tree: parse(PRESETS.sql.expression), inputs: { A: 1, B: 0, C: 1 } };

const canvas = $("#logic-canvas");
const expression = $("#logic-expression");
const preset = $("#logic-preset");
const errorElement = $("#logic-error");

function draw(ctx, width, height) {
  fillBackground(ctx, width, height);
  const { root, leaves } = layout(state.tree, state.inputs);
  const x0 = 36;
  const xEnd = width - 80;
  const columnWidth = (xEnd - x0) / Math.max(root.depth, 1);
  const rowHeight = (height - 16) / leaves;
  const position = (item) => [item.depth ? x0 + item.depth * columnWidth : x0, 8 + (item.row + 0.5) * rowHeight];
  const outlet = (item) => {
    const [x, y] = position(item);
    return [x + (item.depth ? GATE_WIDTH / 2 + (item.node.type === "not" ? 8 : 0) : 20), y];
  };
  const wire = (from, to, value) => {
    ctx.strokeStyle = value ? COLORS.accent : COLORS.muted;
    ctx.lineWidth = value ? 2.5 : 1.5;
    ctx.globalAlpha = value ? 1 : 0.6;
    const middle = (from[0] + to[0]) / 2;
    ctx.beginPath();
    ctx.moveTo(from[0], from[1]);
    ctx.lineTo(middle, from[1]);
    ctx.lineTo(middle, to[1]);
    ctx.lineTo(to[0], to[1]);
    ctx.stroke();
    ctx.globalAlpha = 1;
  };
  const label = { color: COLORS.ink, size: 12, weight: 600, align: "center", baseline: "middle" };
  const drawNode = (item) => {
    const [x, y] = position(item);
    if (!item.depth) {
      ctx.fillStyle = item.value ? COLORS.accent : COLORS.surface;
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.rect(x - 20, y - 12, 40, 24);
      ctx.fill();
      ctx.stroke();
      const caption = item.node.type === "var" ? `${item.node.name}=${item.value}` : String(item.value);
      text(ctx, caption, x, y + 1, { ...label, color: item.value ? COLORS.surface : COLORS.ink });
      return;
    }
    item.children.forEach((child, index) => {
      drawNode(child);
      const offset = item.children.length === 1 ? 0 : index ? 10 : -10;
      wire(outlet(child), [x - GATE_WIDTH / 2, y + offset], child.value);
    });
    const gateHeight = item.children.length === 1 ? 28 : 40;
    ctx.fillStyle = COLORS.surface;
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.rect(x - GATE_WIDTH / 2, y - gateHeight / 2, GATE_WIDTH, gateHeight);
    ctx.fill();
    ctx.stroke();
    if (item.node.type === "not") {
      ctx.beginPath();
      ctx.arc(x + GATE_WIDTH / 2 + 4, y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    text(ctx, SYMBOL[item.node.type], x, y + 1, { ...label, size: 14, color: item.value ? COLORS.accent : COLORS.ink });
  };
  drawNode(root);
  const end = outlet(root);
  const lampX = width - 34;
  wire(end, [lampX - 14, end[1]], root.value);
  ctx.fillStyle = root.value ? COLORS.good : COLORS.surface;
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(lampX, end[1], 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  text(ctx, "F", lampX, end[1] + 1, { ...label, size: 13, color: root.value ? COLORS.surface : COLORS.ink });
}

const redraw = setupCanvas(canvas, draw);

function render() {
  const { tree, inputs } = state;
  const rows = Array.from({ length: 8 }, (_, row) => {
    const values = inputsForRow(row);
    return { row, values, result: evaluate(tree, values) };
  });

  $("#logic-table").innerHTML = rows
    .map(({ row, values, result }) => {
      const current = VARIABLES.every((name) => values[name] === inputs[name]);
      return `<tr data-row="${row}"${current ? ' class="is-current"' : ""}><td>${values.A}</td><td>${values.B}</td><td>${values.C}</td><td${result ? ' class="is-one"' : ""}>${result}</td></tr>`;
    })
    .join("");

  const ones = rows.filter((row) => row.result === 1);
  const sdnf =
    ones.length === 8
      ? "1"
      : ones.length === 0
        ? "0"
        : ones.map(({ values }) => `(${VARIABLES.map((name) => (values[name] ? name : `¬${name}`)).join("∧")})`).join(" ∨ ");
  $("#logic-sdnf").textContent = `СДНФ: F = ${sdnf}`;

  document.querySelectorAll("#logic-inputs [data-input]").forEach((button) => {
    const name = button.dataset.input;
    button.setAttribute("aria-pressed", String(inputs[name] === 1));
    button.textContent = `${name} = ${inputs[name]}`;
  });

  const { leaves, gates } = layout(tree, inputs);
  canvas.style.height = `${Math.max(260, 70 * leaves)}px`;
  const output = evaluate(tree, inputs);
  renderMetrics($("#metrics"), [
    { label: "Выход F", value: String(output), chip: output ? { text: "истина", tone: "good" } : { text: "ложь", tone: "neutral" } },
    { label: "Единиц в таблице", value: `${ones.length} из 8` },
    { label: "Логических элементов", value: String(gates) },
  ]);
  redraw();
}

function setExpression(source) {
  try {
    state.tree = parse(source);
    expression.classList.remove("input--invalid");
    errorElement.hidden = true;
  } catch (error) {
    expression.classList.add("input--invalid");
    errorElement.hidden = false;
    errorElement.innerHTML = chip(error.message, "bad");
  }
  render();
}

preset.addEventListener("change", () => {
  const item = PRESETS[preset.value];
  $("#logic-note").textContent = item ? item.note : CUSTOM_NOTE;
  if (item) {
    expression.value = item.expression;
    setExpression(item.expression);
  }
});

expression.addEventListener("input", () => {
  preset.value = "custom";
  $("#logic-note").textContent = CUSTOM_NOTE;
  setExpression(expression.value);
});

$("#logic-inputs").addEventListener("click", (event) => {
  const button = event.target.closest("[data-input]");
  if (button) {
    const name = button.dataset.input;
    state.inputs = { ...state.inputs, [name]: state.inputs[name] ? 0 : 1 };
    render();
  }
});

$("#logic-table").addEventListener("click", (event) => {
  const row = event.target.closest("tr[data-row]");
  if (row) {
    state.inputs = inputsForRow(Number(row.dataset.row));
    render();
  }
});

$("#logic-note").textContent = PRESETS.sql.note;
render();
