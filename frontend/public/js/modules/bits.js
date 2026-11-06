import { minus, superscript } from "../core/format.js";
import { $, chip, renderMetrics } from "../core/ui.js";

const state = { width: 8, value: 178, flag: "" };

function toSigned(value, width) {
  return value >= 2 ** (width - 1) ? value - 2 ** width : value;
}

/** Результат операции над беззнаковым значением и сообщение о переполнении. */
function operate(value, width, operation) {
  const modulus = 2 ** width;
  const half = modulus / 2;
  const signed = toSigned(value, width);
  switch (operation) {
    case "inc":
      return {
        value: (value + 1) % modulus,
        flag:
          value === modulus - 1
            ? `Беззнаковое переполнение: ${value} + 1 = 0`
            : signed === half - 1
              ? `Знаковое переполнение: ${signed} + 1 = −${half}`
              : "",
      };
    case "dec":
      return {
        value: (value - 1 + modulus) % modulus,
        flag:
          value === 0
            ? `Беззнаковое переполнение: 0 − 1 = ${modulus - 1}`
            : signed === -half
              ? `Знаковое переполнение: −${half} − 1 = ${half - 1}`
              : "",
      };
    case "shl":
      return { value: (value * 2) % modulus, flag: value >= half ? "Старший бит потерян при сдвиге влево" : "" };
    case "shr":
      return { value: Math.floor(value / 2), flag: "" };
    case "not":
      return { value: modulus - 1 - value, flag: "" };
    case "neg":
      return {
        value: (modulus - value) % modulus,
        flag: signed === -half ? `−(−${half}) не помещается в int${width}: результат снова −${half}` : "",
      };
    default:
      return { value, flag: "" };
  }
}

const bitsElement = $("#bits");
const input = $("#bits-input");
const flagElement = $("#bits-flag");

function set(value, flag = "", syncInput = true) {
  state.value = value;
  state.flag = flag;
  if (syncInput) {
    input.value = String(value);
  }
  render();
}

function render() {
  const { width, value } = state;
  const modulus = 2 ** width;
  const half = modulus / 2;

  bitsElement.innerHTML = "";
  for (let bit = width - 1; bit >= 0; bit -= 1) {
    const on = Math.floor(value / 2 ** bit) % 2 === 1;
    const button = document.createElement("button");
    button.type = "button";
    button.className = `bit${bit === width - 1 ? " bit--sign" : ""}`;
    button.setAttribute("aria-pressed", String(on));
    button.setAttribute("aria-label", `Бит ${bit}`);
    button.innerHTML = `${on ? 1 : 0}<small>2${superscript(bit)}</small>`;
    button.addEventListener("click", () => set(on ? value - 2 ** bit : value + 2 ** bit));
    bitsElement.append(button);
  }

  const binary = value
    .toString(2)
    .padStart(width, "0")
    .replace(/(.{4})(?=.)/g, "$1 ");
  $("#bits-repr").innerHTML = `bin: <strong>${binary}</strong>\noct: 0o${value.toString(8)}\nx = Σ bᵢ·2ⁱ`;
  $("#bits-caption").textContent =
    `Оранжевая рамка — знаковый бит: в дополнительном коде его вес −2${superscript(width - 1)}, ` +
    `диапазон int${width}: от −${half} до ${half - 1}.`;

  flagElement.hidden = !state.flag;
  flagElement.innerHTML = state.flag ? chip(state.flag, "warm") : "";

  renderMetrics($("#metrics"), [
    { label: "Без знака", value: String(value) },
    { label: "Со знаком", value: minus(toSigned(value, width)) },
    { label: "HEX", value: `0x${value.toString(16).toUpperCase().padStart(width / 4, "0")}` },
  ]);
}

$("#bits-width").addEventListener("change", (event) => {
  state.width = Number(event.target.value);
  set(state.value % 2 ** state.width);
});

input.addEventListener("input", () => {
  const raw = input.value;
  if (!/^\s*-?\d+\s*$/.test(raw)) {
    return;
  }
  const parsed = Number.parseInt(raw, 10);
  const modulus = 2 ** state.width;
  const half = modulus / 2;
  set(
    ((parsed % modulus) + modulus) % modulus,
    parsed >= modulus || parsed < -half
      ? `Число ${minus(parsed)} не помещается в ${state.width} бит: сохранены младшие биты`
      : "",
    false,
  );
});

$("#bits-ops").addEventListener("click", (event) => {
  const button = event.target.closest("[data-op]");
  if (button) {
    const result = operate(state.value, state.width, button.dataset.op);
    set(result.value, result.flag);
  }
});

$("#bits-special").addEventListener("click", (event) => {
  const button = event.target.closest("[data-special]");
  if (!button) {
    return;
  }
  const modulus = 2 ** state.width;
  const values = { max: modulus / 2 - 1, min: modulus / 2, "minus-one": modulus - 1, zero: 0 };
  set(values[button.dataset.special]);
});

render();
