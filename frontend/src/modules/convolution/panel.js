// Панель модуля «Свёртка». Свёртку считает сервер (SciPy), браузер только рисует.
import { api } from "../../shared/api.js";
import { $, $$, bindSlider, debounce, escapeHtml, fmt, setFacts, setStatus } from "../../shared/dom.js";
import { createScene } from "./scene.js";

const MODE_TITLES = { clip: "обрезка до 0…255", abs: "модуль |g|", normalize: "нормировка в 0…255" };

export function mount(section) {
  const cells = $$(section, ".matrix-input .input");
  const sample = $(section, "#conv-sample");
  const strength = $(section, "#conv-strength");
  const chips = $(section, '[data-role="kernels"]');
  const toggles = $$(section, ".toggles .button");
  const facts = $(section, ".facts");
  const callout = $(section, '[data-role="callout"]');
  const caption = $(section, '[data-role="caption"]');
  const status = $(section, ".status");
  let kernels = [];
  let mode = "clip";
  let last = null;
  let alive = true;
  let request = 0;

  const scene = createScene($(section, ".scene-canvas"), (hover) => {
    if (!hover || !last) {
      caption.textContent = "Наведите указатель на изображение, чтобы увидеть расчёт одного пикселя.";
      return;
    }
    const { width, height, source, result } = last;
    const at = (r, c) => source[Math.min(Math.max(r, 0), height - 1) * width + Math.min(Math.max(c, 0), width - 1)];
    const k = readKernel();
    let sum = 0;
    for (let i = -1; i <= 1; i += 1) for (let j = -1; j <= 1; j += 1) sum += k[1 - i][1 - j] * at(hover.row + i, hover.col + j);
    caption.textContent = `Пиксель (${hover.row}, ${hover.col}): Σ K·f = ${fmt(sum, 1)} → показано ${result[hover.row * width + hover.col]}`;
  });

  bindSlider(strength, $(section, ".slider-label output"), (v) => `${v}%`);

  const readKernel = () => {
    const values = cells.map((c) => (Number.isFinite(c.valueAsNumber) ? c.valueAsNumber : 0));
    return [values.slice(0, 3), values.slice(3, 6), values.slice(6, 9)];
  };

  function setMode(next) {
    mode = next;
    toggles.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
  }

  function setKernel(kernel) {
    kernel.flat().forEach((v, i) => {
      cells[i].value = Number(v.toFixed(4));
    });
  }

  const apply = debounce(async () => {
    const ticket = ++request;
    const kernel = readKernel();
    setStatus(status, "neutral", "Расчёт…");
    try {
      const data = await api("convolution/apply/", {
        kernel,
        sample: sample.value || "shapes",
        mode,
        strength: Number(strength.value) / 100,
      });
      if (!alive || ticket !== request) return;
      last = data;
      scene.show(data);
      setFacts(facts, [
        ["Размер", `${data.width}×${data.height}`],
        ["Сумма ядра", fmt(data.kernel_sum)],
        ["Мин. отклик", fmt(data.raw_min, 1)],
        ["Макс. отклик", fmt(data.raw_max, 1)],
        ["Режим", MODE_TITLES[mode]],
      ]);
      const active = kernels.find((k) => JSON.stringify(k.kernel.flat().map((v) => +v.toFixed(4))) === JSON.stringify(kernel.flat()));
      const sumNote =
        Math.abs(data.kernel_sum - 1) < 1e-6
          ? "Сумма весов равна 1 — средняя яркость сохраняется."
          : Math.abs(data.kernel_sum) < 1e-6
            ? "Сумма весов равна 0 — на ровных участках отклик нулевой, остаются только перепады."
            : "Сумма весов не равна 1 — изображение станет светлее или темнее.";
      callout.innerHTML = `${active ? `<strong>${escapeHtml(active.title)}.</strong> ${escapeHtml(active.note)} ` : ""}${sumNote}`;
      setStatus(status, "good", "Готово");
    } catch (error) {
      if (!alive) return;
      setStatus(status, "bad", "Ошибка");
      callout.innerHTML = `<span class="error">${escapeHtml(error.message)}</span>`;
    }
  }, 150);

  chips.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-id]");
    if (!button) return;
    const kernel = kernels.find((k) => k.id === button.dataset.id);
    $$(chips, ".button").forEach((b) => b.classList.toggle("button--active", b === button));
    setKernel(kernel.kernel);
    setMode(kernel.mode);
    apply();
  });
  cells.forEach((c) =>
    c.addEventListener("input", () => {
      $$(chips, ".button").forEach((b) => b.classList.remove("button--active"));
      apply();
    }),
  );
  toggles.forEach((b) =>
    b.addEventListener("click", () => {
      setMode(b.dataset.mode);
      apply();
    }),
  );
  strength.addEventListener("input", apply);
  sample.addEventListener("change", apply);

  api("convolution/presets/")
    .then((data) => {
      if (!alive) return;
      kernels = data.kernels;
      sample.innerHTML = data.samples.map((s) => `<option value="${s.id}">${escapeHtml(s.title)}</option>`).join("");
      chips.innerHTML = kernels
        .map((k) => `<button type="button" class="button" data-id="${k.id}">${escapeHtml(k.title)}</button>`)
        .join("");
      chips.querySelector('[data-id="laplacian"]')?.click();
    })
    .catch((error) => {
      setStatus(status, "bad", "Нет связи");
      callout.innerHTML = `<span class="error">${escapeHtml(error.message)}</span>`;
    });

  return () => {
    alive = false;
    apply.cancel();
  };
}
