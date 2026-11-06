import { seededRandom } from "../core/canvas.js";
import { escapeHtml } from "../core/format.js";
import { $, bindSlider, renderMetrics } from "../core/ui.js";

const MAX_CUSTOM = 40;
const state = { buckets: 10, set: "step10", custom: [] };

function baseKeys(set) {
  if (set === "step10") return Array.from({ length: 20 }, (_, i) => 100 + 10 * i);
  if (set === "step4") return Array.from({ length: 20 }, (_, i) => 1000 + 4 * i);
  const random = seededRandom(42);
  return Array.from({ length: 20 }, () => 1000 + Math.floor(random() * 9000));
}

function isPrime(value) {
  if (value < 2) return false;
  for (let divisor = 2; divisor * divisor <= value; divisor += 1) {
    if (value % divisor === 0) return false;
  }
  return true;
}

function gcd(a, b) {
  return b ? gcd(b, a % b) : a;
}

const draft = $("#hash-key");
const clear = $("#hash-clear");
const add = $("#hash-add");

function render() {
  const { buckets } = state;
  const keys = baseKeys(state.set).concat(state.custom);
  const table = Array.from({ length: buckets }, () => []);
  keys.forEach((key) => table[key % buckets].push(key));

  $("#hash-buckets").innerHTML = table
    .map(
      (bucket, index) =>
        `<div class="bucket"><span class="bucket__index">${index}</span>${bucket
          .map((key, position) => `<span class="key${position ? " key--collision" : ""}">${key}</span>`)
          .join("")}</div>`,
    )
    .join("");

  const lengths = table.map((bucket) => bucket.length);
  const longest = Math.max(...lengths);
  const collisions = lengths.reduce((sum, length) => sum + Math.max(0, length - 1), 0);
  renderMetrics($("#metrics"), [
    { label: "Заполнение α = n/m", value: (keys.length / buckets).toFixed(2) },
    { label: "Коллизий", value: String(collisions) },
    {
      label: "Длиннейшая цепочка",
      value: String(longest),
      chip:
        longest <= 3
          ? { text: "O(1)", tone: "good" }
          : longest <= 6
            ? { text: "медленнее", tone: "warm" }
            : { text: "≈ O(n)", tone: "bad" },
    },
  ]);

  const first = keys[0];
  $("#hash-formula").textContent = `h(k) = k mod ${buckets}\nh(${first}) = ${first} mod ${buckets} = ${first % buckets}`;
  const step = state.set === "step10" ? 10 : state.set === "step4" ? 4 : null;
  const divisor = step === null ? 1 : gcd(step, buckets);
  $("#hash-note").innerHTML =
    `m = ${buckets}: <strong>${isPrime(buckets) ? "простое" : "составное"}</strong> число. Ключей: ${keys.length}.` +
    (step === null
      ? ""
      : escapeHtml(
          ` НОД(шаг ${step}, m) = ${divisor}: ключи с этим шагом попадают не более чем в ${buckets / divisor} из ${buckets} корзин.`,
        ));
  clear.disabled = state.custom.length === 0;
  add.disabled = state.custom.length >= MAX_CUSTOM;
}

function addKey() {
  const value = Number.parseInt(draft.value, 10);
  if (Number.isFinite(value) && value >= 0 && state.custom.length < MAX_CUSTOM) {
    state.custom.push(value);
    draft.value = String(value + 1);
    render();
  }
}

bindSlider($("#hash-m"), (value) => {
  state.buckets = value;
  render();
});
$("#hash-set").addEventListener("change", (event) => {
  state.set = event.target.value;
  render();
});
add.addEventListener("click", addKey);
draft.addEventListener("keydown", (event) => {
  if (event.key === "Enter") addKey();
});
clear.addEventListener("click", () => {
  state.custom = [];
  render();
});

render();
