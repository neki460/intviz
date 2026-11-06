import { createLoader, request } from "../core/api.js";
import { escapeHtml } from "../core/format.js";
import { $, chip, renderMetrics, showError } from "../core/ui.js";

const state = { p: 61, q: 53, e: 17, message: "МИРЭА", maxLength: 16, data: null };

const pSelect = $("#rsa-p");
const qSelect = $("#rsa-q");
const eSelect = $("#rsa-e");
const messageInput = $("#rsa-message");

function gcd(a, b) {
  return b ? gcd(b, a % b) : a;
}

function visible(char) {
  return char === " " ? "␣" : escapeHtml(char);
}

function render() {
  const { data } = state;
  const equal = state.p === state.q;
  $("#rsa-equal").hidden = !equal;
  $("#rsa-result").hidden = !data || equal;
  $("#rsa-loading").hidden = Boolean(data) || equal;
  $("#rsa-warning").hidden = !data?.too_large || equal;
  eSelect.disabled = !data || equal;
  if (!data || equal) {
    renderMetrics($("#metrics"), []);
    return;
  }
  eSelect.innerHTML = data.exponents.map((value) => `<option value="${value}">${value}</option>`).join("");
  eSelect.value = String(data.e);
  $("#rsa-keys").innerHTML =
    `n = p·q = <strong>${data.n}</strong>\nφ(n) = (p−1)(q−1) = ${data.phi}\n` +
    `d = e⁻¹ mod φ = <strong>${data.d}</strong>\nпроверка: e·d mod φ = ${data.check}`;
  $("#rsa-euclid").textContent =
    "Алгоритм Евклида для (φ, e):" +
    data.euclid.map((step) => `\n${step.dividend} = ${step.quotient}·${step.divisor} + ${step.remainder}`).join("");
  $("#rsa-table").innerHTML = data.rows
    .map((row) => {
      const cells = row.too_large
        ? `<td colspan="3">${chip("m ≥ n", "bad")}</td>`
        : `<td><strong>${row.cipher}</strong></td><td>${row.decrypted}</td><td>${visible(row.result)}</td>`;
      return `<tr><td>${visible(row.char)}</td><td>${row.code}</td>${cells}</tr>`;
    })
    .join("");
  renderMetrics($("#metrics"), [
    { label: "Открытый ключ (e, n)", value: `(${data.e}, ${data.n})` },
    { label: "Закрытый ключ d", value: String(data.d) },
    { label: "Взлом перебором", value: `${data.brute_force} попыток` },
  ]);
}

const loader = createLoader({
  onData: (data) => {
    state.data = data;
    showError($("#rsa-error"), null);
    render();
  },
  onError: (error) => {
    showError($("#rsa-error"), error);
  },
});

function load() {
  const body = { p: state.p, q: state.q, e: state.e, message: state.message };
  loader(state.p === state.q ? null : JSON.stringify(body), (signal) => request("/rsa/keys/", body, signal));
  render();
}

function changePrimes() {
  state.p = Number(pSelect.value);
  state.q = Number(qSelect.value);
  const phi = (state.p - 1) * (state.q - 1);
  if (state.e === null || state.e >= phi || gcd(state.e, phi) !== 1) {
    state.e = null;
  }
  load();
}

pSelect.addEventListener("change", changePrimes);
qSelect.addEventListener("change", changePrimes);
eSelect.addEventListener("change", () => {
  state.e = Number(eSelect.value);
  load();
});
messageInput.addEventListener("input", () => {
  state.message = Array.from(messageInput.value).slice(0, state.maxLength).join("");
  load();
});

async function init() {
  load();
  try {
    const data = await request("/rsa/primes/");
    state.maxLength = data.max_message;
    const options = data.primes.map((value) => `<option value="${value}">${value}</option>`).join("");
    pSelect.innerHTML = options;
    qSelect.innerHTML = options;
    pSelect.value = String(state.p);
    qSelect.value = String(state.q);
  } catch (error) {
    showError($("#rsa-error"), error);
  }
}

init();
