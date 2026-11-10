// Панель модуля «Линейные преобразования». Расчёт выполняется в браузере.
import { api } from "../../shared/api.js";
import { $, $$, bindSlider, escapeHtml, fmt, reducedMotion, setFacts, setStatus } from "../../shared/dom.js";
import { createScene } from "./scene.js";

const FALLBACK_PRESETS = [
  { id: "identity", title: "Тождественное", matrix: [[1, 0], [0, 1]] },
  { id: "scale", title: "Растяжение ×2", matrix: [[2, 0], [0, 2]] },
  { id: "stretch_x", title: "Растяжение по x", matrix: [[2, 0], [0, 1]] },
  { id: "rotation", title: "Поворот 90°", matrix: [[0, -1], [1, 0]] },
  { id: "shear", title: "Сдвиг", matrix: [[1, 1], [0, 1]] },
  { id: "reflection", title: "Отражение", matrix: [[1, 0], [0, -1]] },
  { id: "projection", title: "Проекция на x", matrix: [[1, 0], [0, 0]] },
  { id: "symmetric", title: "Симметричная", matrix: [[2, 1], [1, 2]] },
];

/** Эффективная матрица M·R(θ) и её характеристики; совпадает с /api/linear/analyze/. */
export function analyze(user, angleDeg) {
  const t = (angleDeg * Math.PI) / 180;
  const [cs, sn] = [Math.cos(t), Math.sin(t)];
  const [a0, b0, c0, d0] = user;
  const m = [a0 * cs + b0 * sn, -a0 * sn + b0 * cs, c0 * cs + d0 * sn, -c0 * sn + d0 * cs];
  const [a, b, c, d] = m;
  const det = a * d - b * c;
  const trace = a + d;
  const disc = trace * trace - 4 * det;
  let eigen;
  let eigenvectors = [];
  const eigenReal = disc >= -1e-12;
  if (eigenReal) {
    const root = Math.sqrt(Math.max(disc, 0));
    eigen = [(trace + root) / 2, (trace - root) / 2];
    eigenvectors = eigen.map((l) => {
      let v = Math.abs(b) > 1e-12 ? [b, l - a] : Math.abs(c) > 1e-12 ? [l - d, c] : null;
      if (!v) v = Math.abs(l - a) < 1e-12 ? [1, 0] : [0, 1];
      const n = Math.hypot(v[0], v[1]);
      return [v[0] / n, v[1] / n];
    });
  } else {
    const im = Math.sqrt(-disc) / 2;
    eigen = [
      { re: trace / 2, im },
      { re: trace / 2, im: -im },
    ];
  }
  const orientation = Math.abs(det) < 1e-9 ? "degenerate" : det > 0 ? "preserved" : "reversed";
  return { m, det, trace, eigen, eigenReal, eigenvectors, orientation };
}

const ORIENTATION = {
  preserved: "сохраняется",
  reversed: "меняется (отражение)",
  degenerate: "вырождено — плоскость сжата",
};

function eigenText(value) {
  if (typeof value === "number") return fmt(value);
  const sign = value.im < 0 ? "−" : "+";
  return `${fmt(value.re)} ${sign} ${fmt(Math.abs(value.im))}i`;
}

export function mount(section) {
  const canvas = $(section, ".scene-canvas");
  const scene = createScene(canvas);
  const cells = $$(section, ".matrix-input .input");
  const angle = $(section, "#linear-angle");
  const facts = $(section, ".facts");
  const formula = $(section, '[data-role="formula"]');
  const callout = $(section, '[data-role="callout"]');
  const status = $(section, ".status");
  const chips = $(section, '[data-role="presets"]');

  let current = [1, 0, 0, 1];
  let frame = 0;

  const readMatrix = () => cells.map((cell) => (Number.isFinite(cell.valueAsNumber) ? cell.valueAsNumber : 0));

  function render(matrix) {
    const info = analyze(matrix, Number(angle.value));
    scene.draw(info.m, info);
    const [a, b, c, d] = info.m.map((v) => fmt(v, 2));
    formula.textContent = `A·R(θ) = (${a}  ${b}; ${c}  ${d}),  det = ad − bc = ${fmt(info.det)}`;
    setFacts(facts, [
      ["det A", fmt(info.det)],
      ["След tr A", fmt(info.trace)],
      ["λ₁", eigenText(info.eigen[0])],
      ["λ₂", eigenText(info.eigen[1])],
      ["Площадь", `× ${fmt(Math.abs(info.det))}`],
      ["Ориентация", ORIENTATION[info.orientation]],
    ]);
    let note;
    if (info.orientation === "degenerate") {
      note = "<strong>det = 0:</strong> плоскость сплющена в прямую или точку, обратной матрицы нет.";
    } else if (!info.eigenReal) {
      note = "<strong>Комплексные λ:</strong> вещественных собственных направлений нет — преобразование содержит поворот.";
    } else {
      note = `<strong>Проверка:</strong> λ₁·λ₂ = ${escapeHtml(fmt(info.eigen[0] * info.eigen[1]))} = det, λ₁ + λ₂ = ${escapeHtml(fmt(info.eigen[0] + info.eigen[1]))} = tr.`;
    }
    callout.innerHTML = note;
    setStatus(status, info.orientation === "degenerate" ? "warm" : "good", info.orientation === "degenerate" ? "Вырождено" : "Готово");
  }

  function setMatrix(target, animate = true) {
    cancelAnimationFrame(frame);
    target.forEach((v, i) => {
      cells[i].value = v;
    });
    if (!animate || reducedMotion()) {
      current = target;
      render(current);
      return;
    }
    const from = current;
    const start = performance.now();
    const step = (now) => {
      const t = Math.min((now - start) / 450, 1);
      const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      current = from.map((v, i) => v + (target[i] - v) * e);
      render(current);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  function showPresets(presets) {
    chips.innerHTML = presets
      .map((p) => `<button type="button" class="button" data-matrix="${p.matrix.flat().join(",")}">${escapeHtml(p.title)}</button>`)
      .join("");
  }

  chips.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-matrix]");
    if (!button) return;
    $$(chips, ".button").forEach((b) => b.classList.toggle("button--active", b === button));
    setMatrix(button.dataset.matrix.split(",").map(Number));
  });
  cells.forEach((cell) =>
    cell.addEventListener("input", () => {
      $$(chips, ".button").forEach((b) => b.classList.remove("button--active"));
      cancelAnimationFrame(frame);
      current = readMatrix();
      render(current);
    }),
  );
  bindSlider(angle, $(section, ".slider-label output"), (v) => `${v}°`);
  angle.addEventListener("input", () => render(current));

  showPresets(FALLBACK_PRESETS);
  api("linear/presets/")
    .then((data) => showPresets(data.presets))
    .catch(() => {});
  setMatrix([1, 0, 0, 1], false);
  setMatrix([2, 1, 1, 2]);

  return () => cancelAnimationFrame(frame);
}
