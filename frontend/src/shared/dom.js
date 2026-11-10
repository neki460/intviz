// Небольшие помощники для панелей управления.
export const $ = (root, selector) => root.querySelector(selector);
export const $$ = (root, selector) => [...root.querySelectorAll(selector)];

export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function debounce(fn, delay = 250) {
  let timer = 0;
  const wrapped = (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
  wrapped.cancel = () => clearTimeout(timer);
  return wrapped;
}

export function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/** Статус в панели: kind — good | bad | neutral | warm. */
export function setStatus(el, kind, text) {
  el.className = `status status--${kind}`;
  el.textContent = text;
}

/** Заполняет <dl class="facts"> парами [название, значение]. */
export function setFacts(dl, pairs) {
  dl.innerHTML = pairs.map(([dt, dd]) => `<dt>${escapeHtml(dt)}</dt><dd>${escapeHtml(dd)}</dd>`).join("");
}

export function fmt(value, digits = 3) {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  if (!Number.isFinite(value)) return value > 0 ? "∞" : "−∞";
  const abs = Math.abs(value);
  if (abs !== 0 && (abs >= 1e6 || abs < 1e-3)) return value.toExponential(2).replace("-", "−");
  const text = Number(value.toFixed(digits)).toString();
  return text.replace("-", "−").replace(".", ",");
}

/** Связывает ползунок с <output> внутри .slider-label. */
export function bindSlider(input, output, format = (v) => v) {
  const update = () => {
    output.textContent = format(Number(input.value));
  };
  input.addEventListener("input", update);
  update();
  return update;
}
