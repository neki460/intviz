// Панель модуля «Градиентный спуск». Траекторию и сетку значений считает сервер.
import { api } from "../../shared/api.js";
import { $, bindSlider, debounce, escapeHtml, fmt, reducedMotion, setFacts, setStatus } from "../../shared/dom.js";
import { createScene } from "./scene.js";

const CUSTOM = "custom";
const STATUS = {
  converged: ["good", "Сошёлся", "Градиент почти нулевой — найдена стационарная точка."],
  max_steps: ["warm", "Шаги закончились", "Минимум ещё не достигнут: увеличьте число шагов или шаг η."],
  diverged: ["bad", "Расходится", "Шаг слишком большой: значения функции растут без ограничений."],
  undefined: ["bad", "Вне области", "Траектория вышла за область определения функции."],
};

// Ползунок 0…100 ↔ η от 10⁻⁴ до 1 по логарифмической шкале.
const toRate = (t) => 10 ** (-4 + (4 * t) / 100);
const fromRate = (rate) => Math.round(((Math.log10(rate) + 4) * 100) / 4);
const rateText = (value) => String(Number(value.toPrecision(2))).replace(".", ",");

export function mount(section) {
  const el = {
    select: $(section, "#gradient-function"),
    formula: $(section, "#gradient-formula"),
    preview: $(section, ".formula-preview"),
    x0: $(section, "#gradient-x0"),
    y0: $(section, "#gradient-y0"),
    rate: $(section, "#gradient-rate"),
    steps: $(section, "#gradient-steps"),
    facts: $(section, ".facts"),
    formulaCard: $(section, '[data-role="formula"]'),
    callout: $(section, '[data-role="callout"]'),
    status: $(section, ".status"),
  };
  let presets = [];
  let rate = 0.1; // точное значение η: ползунок с логарифмической шкалой его только округляет
  let result = null;
  let frame = 0;
  let alive = true;
  const scene = createScene($(section, ".scene-canvas"), (x, y) => {
    el.x0.value = x.toFixed(2);
    el.y0.value = y.toFixed(2);
    run();
  });

  const rateOutput = $(section, 'label[for="gradient-rate"] output');
  const updateRate = () => {
    rateOutput.textContent = rateText(rate);
  };
  el.rate.addEventListener("input", () => {
    rate = toRate(Number(el.rate.value));
    updateRate();
  });
  const updateSteps = bindSlider(el.steps, $(section, 'label[for="gradient-steps"] output'));
  const preset = () => presets.find((p) => p.id === el.select.value) ?? null;

  function applyPreset(p) {
    el.formula.value = p.expression;
    el.x0.value = p.start[0];
    el.y0.value = p.start[1];
    rate = p.learning_rate;
    el.rate.value = fromRate(rate);
    el.steps.value = p.steps;
    updateRate();
    updateSteps();
    checkFormula();
  }

  const checkFormula = debounce(async () => {
    const text = el.formula.value.trim();
    if (!text) {
      el.preview.innerHTML = "";
      return;
    }
    try {
      const parsed = await api("formulas/parse/", { expression: text, variables: "xy" });
      if (!alive) return;
      el.formula.classList.remove("input--invalid");
      el.preview.innerHTML =
        `<div>f = <code>${escapeHtml(parsed.latex)}</code></div>` +
        `<div>∂f/∂x = <code>${escapeHtml(parsed.gradient.x)}</code></div>` +
        `<div>∂f/∂y = <code>${escapeHtml(parsed.gradient.y)}</code></div>`;
    } catch (error) {
      if (!alive) return;
      el.formula.classList.add("input--invalid");
      el.preview.innerHTML = `<span class="error">${escapeHtml(error.message)}</span>`;
    }
  }, 350);

  function animate() {
    cancelAnimationFrame(frame);
    const total = result.path.length;
    if (reducedMotion() || total < 3) {
      scene.draw(result);
      return;
    }
    const duration = Math.min(400 + total * 8, 2200);
    const begin = performance.now();
    const step = (now) => {
      const t = Math.min((now - begin) / duration, 1);
      scene.draw(result, Math.max(1, Math.ceil(t * total)));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  function showResult() {
    const [kind, title, text] = STATUS[result.status] ?? ["neutral", result.status, ""];
    setStatus(el.status, kind, title);
    el.formulaCard.textContent = `w ← w − ${rateText(rate)}·∇f(w),  f = ${result.expression}`;
    setFacts(el.facts, [
      ["Итераций", String(result.iterations)],
      ["Точка", `(${fmt(result.final.x)}; ${fmt(result.final.y)})`],
      ["f в точке", fmt(result.final.f)],
      ["|∇f|", fmt(result.final.gradient_norm)],
      ["Шаг η", rateText(rate)],
    ]);
    const note = preset() && el.formula.value.trim() === preset().expression ? preset().note : "";
    el.callout.innerHTML =
      `<strong>${escapeHtml(title)}.</strong> ${escapeHtml(text)}` + (note ? `<br />${escapeHtml(note)}` : "");
  }

  async function run() {
    const p = preset();
    const custom = el.formula.value.trim();
    const body = {
      start: [Number(el.x0.value) || 0, Number(el.y0.value) || 0],
      learning_rate: rate,
      steps: Number(el.steps.value),
      grid_size: 80,
    };
    if (p && custom === p.expression) body.preset = p.id;
    else body.expression = custom;
    setStatus(el.status, "neutral", "Расчёт…");
    try {
      result = await api("gradient/descent/", body);
      if (!alive) return;
      showResult();
      animate();
    } catch (error) {
      if (!alive) return;
      setStatus(el.status, "bad", "Ошибка");
      el.callout.innerHTML = `<span class="error">${escapeHtml(error.message)}</span>`;
    }
  }

  el.select.addEventListener("change", () => {
    const p = preset();
    if (p) {
      applyPreset(p);
      run();
    } else {
      el.formula.focus();
    }
  });
  el.formula.addEventListener("input", () => {
    const p = preset();
    if (p && el.formula.value.trim() !== p.expression) el.select.value = CUSTOM;
    checkFormula();
  });
  el.formula.addEventListener("keydown", (event) => {
    if (event.key === "Enter") run();
  });
  section.querySelector('[data-action="run"]').addEventListener("click", run);
  section.querySelector('[data-action="reset"]').addEventListener("click", () => {
    el.select.value = presets[0]?.id ?? CUSTOM;
    if (presets[0]) applyPreset(presets[0]);
    run();
  });

  scene.draw(null);
  api("gradient/presets/")
    .then((data) => {
      if (!alive) return;
      presets = data.presets;
      // Розенброк — первым: это основной пример модуля.
      presets.sort((a, b) => (b.id === "rosenbrock") - (a.id === "rosenbrock"));
      el.select.innerHTML =
        presets.map((p) => `<option value="${p.id}">${escapeHtml(p.title)}</option>`).join("") +
        `<option value="${CUSTOM}">Своя формула</option>`;
      applyPreset(presets[0]);
      run();
    })
    .catch((error) => {
      setStatus(el.status, "bad", "Нет связи");
      el.callout.innerHTML = `<span class="error">${escapeHtml(error.message)}</span>`;
    });

  return () => {
    alive = false;
    cancelAnimationFrame(frame);
    checkFormula.cancel();
  };
}
