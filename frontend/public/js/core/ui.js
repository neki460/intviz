import { createLoader, errorText, request } from "./api.js";
import { escapeHtml } from "./format.js";

export function $(selector, root = document) {
  const element = root.querySelector(selector);
  if (!element) {
    throw new Error(`Элемент ${selector} не найден`);
  }
  return element;
}

export function chip(text, tone) {
  return `<span class="status status--${tone}">${escapeHtml(text)}</span>`;
}

/** Формула KaTeX в элементе; библиотека подключается на странице скриптом vendor/katex. */
export function renderTex(element, tex, block = false) {
  if (window.katex) {
    window.katex.render(tex, element, { displayMode: block, throwOnError: false, output: "html" });
  } else {
    element.textContent = tex;
  }
}

export function texHtml(tex, block = false) {
  return window.katex
    ? window.katex.renderToString(tex, { displayMode: block, throwOnError: false, output: "html" })
    : escapeHtml(tex);
}

/** Карточки метрик под сценой. items: [{ label, value, chip: { text, tone } | null }]. */
export function renderMetrics(element, items) {
  element.innerHTML = items
    .map(
      (item) => `<div class="metric">
  <dt>${escapeHtml(item.label)}</dt>
  <dd><span class="metric__value">${escapeHtml(item.value)}</span>${item.chip ? chip(item.chip.text, item.chip.tone) : ""}</dd>
</div>`,
    )
    .join("");
}

/**
 * Связывает ползунок с подписью значения. format(value) задаёт текст подписи.
 * Возвращает функцию set(value) для изменения ползунка из кода.
 */
export function bindSlider(input, onChange, format = (value) => String(value)) {
  const output = input.closest(".field")?.querySelector("output");
  const show = () => {
    if (output) {
      output.textContent = format(Number(input.value));
    }
  };
  input.addEventListener("input", () => {
    show();
    onChange(Number(input.value));
  });
  show();
  return (value) => {
    input.value = String(value);
    show();
  };
}

export function showError(element, error) {
  if (error) {
    element.textContent = typeof error === "string" ? error : errorText(error);
    element.hidden = false;
  } else {
    element.textContent = "";
    element.hidden = true;
  }
}

/** Поле формулы с проверкой на сервере и предпросмотром. onParsed получает разбор или null. */
export function bindFormulaInput(field, variables, onParsed) {
  const input = $("input", field);
  const preview = $(".formula-preview", field);
  const error = $(".error", field);
  let parsed = null;

  const loader = createLoader({
    delay: 300,
    onStart: () => {
      preview.innerHTML = '<span class="hint">Проверяю формулу…</span>';
    },
    onData: (data) => {
      parsed = data;
      input.classList.remove("input--invalid");
      showError(error, null);
      preview.hidden = false;
      if (data) {
        renderTex(preview, data.latex);
      } else {
        preview.innerHTML = '<span class="hint">Предпросмотр формулы</span>';
      }
      onParsed(data);
    },
    onError: (failure) => {
      parsed = null;
      input.classList.add("input--invalid");
      preview.hidden = true;
      showError(error, failure);
      onParsed(null);
    },
  });

  const check = () => {
    const value = input.value.trim();
    loader(value ? `${variables}:${value}` : null, (signal) =>
      request("/formulas/parse/", { expression: value, variables }, signal),
    );
  };
  input.addEventListener("input", check);
  check();
  return () => parsed;
}

/** Числовое поле, в котором можно набрать «-», «0.» и другие промежуточные значения. */
export function bindNumberInput(input, { min, max, onChange }) {
  const valid = (text) => {
    const number = Number(text.replace(",", "."));
    return (
      text.trim() !== "" &&
      Number.isFinite(number) &&
      (min === undefined || number >= min) &&
      (max === undefined || number <= max)
    );
  };
  let value = Number(input.value);
  input.addEventListener("input", () => {
    const ok = valid(input.value);
    input.classList.toggle("input--invalid", !ok);
    if (ok) {
      value = Number(input.value.replace(",", "."));
      onChange(value);
    }
  });
  input.addEventListener("blur", () => {
    input.value = String(Number(value.toFixed(6)));
    input.classList.remove("input--invalid");
  });
  return (next) => {
    value = next;
    if (document.activeElement !== input) {
      input.value = String(Number(next.toFixed(6)));
      input.classList.remove("input--invalid");
    }
  };
}
