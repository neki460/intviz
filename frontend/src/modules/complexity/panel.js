// Панель модуля «Рост функций». Значения функций и замеры сортировок считает сервер.
import { api } from "../../shared/api.js";
import { $, bindSlider, debounce, escapeHtml, fmt, setFacts, setStatus } from "../../shared/dom.js";
import { createScene } from "./scene.js";

const AGE_OF_UNIVERSE = 4.35e17;

export function duration(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return "переполнение";
  if (seconds > AGE_OF_UNIVERSE) return "дольше возраста Вселенной";
  const units = [
    [3.156e7, "лет"],
    [86400, "сут"],
    [3600, "ч"],
    [60, "мин"],
    [1, "с"],
    [1e-3, "мс"],
    [1e-6, "мкс"],
    [1e-9, "нс"],
  ];
  for (const [size, name] of units) {
    if (seconds >= size) return `${fmt(seconds / size, 1)} ${name}`;
  }
  return "< 1 нс";
}

export function mount(section) {
  const scene = createScene($(section, ".scene-canvas"));
  const sortSelect = $(section, "#complexity-sort");
  const formula = $(section, "#complexity-formula");
  const slider = $(section, "#complexity-n");
  const facts = $(section, ".facts");
  const callout = $(section, '[data-role="callout"]');
  const formulaCard = $(section, '[data-role="formula"]');
  const status = $(section, ".status");
  let sorts = null;
  let curves = null;
  let alive = true;
  let request = 0;

  const nMax = () => Math.round(10 ** Number(slider.value));
  bindSlider(slider, $(section, ".slider-label output"), () => nMax().toLocaleString("ru-RU"));
  const selectedSort = () => sorts?.algorithms.find((a) => a.id === sortSelect.value) ?? null;

  function showFacts() {
    if (!curves) return;
    const pairs = curves.series.map((s) => [
      s.id === "custom" ? `T(n) = ${s.title}` : s.title,
      duration(s.seconds),
    ]);
    const sort = selectedSort();
    if (sort) {
      const point = [...sort.points].reverse().find((p) => p.n <= curves.n_max) ?? sort.points[0];
      pairs.push([`${sort.title} (${sort.complexity})`, `${point.comparisons.toLocaleString("ru-RU")} сравнений при n = ${point.n.toLocaleString("ru-RU")}`]);
    }
    setFacts(facts, pairs);
    formulaCard.textContent = `t = T(n) / 10⁹,  n = ${curves.n_max.toLocaleString("ru-RU")}`;
    const quad = curves.series.find((s) => s.id === "n2");
    const nlog = curves.series.find((s) => s.id === "n_log_n");
    const ratio = quad.values.at(-1) / nlog.values.at(-1);
    callout.innerHTML =
      `<strong>n² / (n log n) ≈ ${escapeHtml(fmt(ratio, 0))}.</strong> Во столько раз квадратичный алгоритм ` +
      `медленнее при n = ${escapeHtml(curves.n_max.toLocaleString("ru-RU"))}. Константы и железо меняют время в разы, асимптотика — на порядки.`;
  }

  const load = debounce(async () => {
    const ticket = ++request;
    setStatus(status, "neutral", "Расчёт…");
    try {
      const data = await api("complexity/curves/", {
        n_max: nMax(),
        points: 160,
        expression: formula.value.trim(),
        spacing: "log",
      });
      if (!alive || ticket !== request) return;
      curves = data;
      formula.classList.remove("input--invalid");
      scene.draw(curves, selectedSort());
      showFacts();
      setStatus(status, "good", "Готово");
    } catch (error) {
      if (!alive || ticket !== request) return;
      formula.classList.toggle("input--invalid", error.code?.startsWith("formula"));
      setStatus(status, "bad", "Ошибка");
      callout.innerHTML = `<span class="error">${escapeHtml(error.message)}</span>`;
    }
  }, 300);

  slider.addEventListener("input", load);
  formula.addEventListener("input", load);
  sortSelect.addEventListener("change", () => {
    scene.draw(curves, selectedSort());
    showFacts();
  });
  $(section, '[data-role="examples"]').addEventListener("click", (event) => {
    const button = event.target.closest("button[data-expr]");
    if (!button) return;
    formula.value = button.dataset.expr;
    load();
  });

  api("complexity/sorts/")
    .then((data) => {
      if (!alive) return;
      sorts = data;
      sortSelect.innerHTML += data.algorithms
        .map((a) => `<option value="${a.id}">${escapeHtml(a.title)} — ${escapeHtml(a.complexity)}</option>`)
        .join("");
      sortSelect.value = "merge";
      if (curves) {
        scene.draw(curves, selectedSort());
        showFacts();
      }
    })
    .catch(() => {});
  load();

  return () => {
    alive = false;
    load.cancel();
  };
}
