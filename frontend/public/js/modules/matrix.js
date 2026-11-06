import { COLORS, dot, fillBackground, polyline, setupCanvas, text } from "../core/canvas.js";
import { formatNumber } from "../core/format.js";
import { createTween } from "../core/motion.js";
import { $, bindNumberInput, renderMetrics } from "../core/ui.js";

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

const HOUSE = [
  [-0.6, 0, -0.6],
  [0.6, 0, -0.6],
  [0.6, 0, 0.6],
  [-0.6, 0, 0.6],
  [-0.6, 1, -0.6],
  [0.6, 1, -0.6],
  [0.6, 1, 0.6],
  [-0.6, 1, 0.6],
  [-0.6, 1.6, 0],
  [0.6, 1.6, 0],
];
const EDGES = [
  [0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4],
  [0, 4], [1, 5], [2, 6], [3, 7], [4, 8], [7, 8], [5, 9], [6, 9], [8, 9],
];
const DOOR = [
  [-0.18, 0, 0.6],
  [0.18, 0, 0.6],
  [0.18, 0.55, 0.6],
  [-0.18, 0.55, 0.6],
];

function multiply(a, b) {
  const result = new Array(16).fill(0);
  for (let i = 0; i < 4; i += 1) {
    for (let j = 0; j < 4; j += 1) {
      for (let k = 0; k < 4; k += 1) {
        result[i * 4 + j] += a[i * 4 + k] * b[k * 4 + j];
      }
    }
  }
  return result;
}

function apply(m, [x, y, z]) {
  return [0, 1, 2, 3].map((i) => m[i * 4] * x + m[i * 4 + 1] * y + m[i * 4 + 2] * z + m[i * 4 + 3]);
}

function rotation(axis, degrees) {
  const angle = (degrees * Math.PI) / 180;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  if (axis === "x") return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, 0, 0, 0, 1];
  if (axis === "y") return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1];
  return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

const PRESETS = {
  rx: rotation("x", 30),
  ry: rotation("y", 30),
  rz: rotation("z", 30),
  scale: [1.5, 0, 0, 0, 0, 1.5, 0, 0, 0, 0, 1.5, 0, 0, 0, 0, 1],
  translate: [1, 0, 0, 1, 0, 1, 0, 0.5, 0, 0, 1, 0, 0, 0, 0, 1],
  shear: [1, 0.6, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  flip: [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  flat: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  perspective: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0.45, 1],
  reset: IDENTITY,
};

function determinant3(m) {
  return (
    m[0] * (m[5] * m[10] - m[6] * m[9]) - m[1] * (m[4] * m[10] - m[6] * m[8]) + m[2] * (m[4] * m[9] - m[5] * m[8])
  );
}

const state = { matrix: IDENTITY.slice(), camera: { yaw: -0.6, pitch: 0.35 } };
const tween = createTween();
const canvas = $("#matrix-canvas");

function draw(ctx, width, height) {
  fillBackground(ctx, width, height);
  const { matrix, camera } = state;
  const cy = Math.cos(camera.yaw);
  const sy = Math.sin(camera.yaw);
  const cp = Math.cos(camera.pitch);
  const sp = Math.sin(camera.pitch);
  const focal = Math.min(width, height) * 1.9;
  const distance = 9;
  const project = ([x, y, z]) => {
    const x1 = cy * x + sy * z;
    const z1 = -sy * x + cy * z;
    const y2 = cp * y - sp * z1;
    const z2 = sp * y + cp * z1;
    const depth = Math.max(0.5, distance - z2);
    return [width / 2 + (focal * x1) / depth, height * 0.62 - (focal * y2) / depth];
  };
  const segment = (a, b, color, lineWidth, dash = []) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.setLineDash(dash);
    polyline(ctx, [project(a), project(b)]);
    ctx.setLineDash([]);
  };
  for (let i = -3; i <= 3; i += 1) {
    segment([i, 0, -3], [i, 0, 3], COLORS.line, 1);
    segment([-3, 0, i], [3, 0, i], COLORS.line, 1);
  }
  [
    [[2.8, 0, 0], "x"],
    [[0, 2.6, 0], "y"],
    [[0, 0, 2.8], "z"],
  ].forEach(([point, label]) => {
    segment([0, 0, 0], point, COLORS.muted, 1);
    const [px, py] = project(point);
    text(ctx, label, px + 4, py - 4);
  });
  EDGES.forEach(([a, b]) => segment(HOUSE[a], HOUSE[b], COLORS.muted, 1.2, [4, 4]));

  const transform = (point) => {
    const [x, y, z, w] = apply(matrix, point);
    const safe = Math.abs(w) < 0.05 ? (w < 0 ? -0.05 : 0.05) : w;
    return [x / safe, y / safe, z / safe];
  };
  const moved = HOUSE.map(transform);
  const door = DOOR.map(transform).map(project);
  ctx.fillStyle = COLORS.ink;
  ctx.globalAlpha = 0.3;
  ctx.beginPath();
  door.forEach(([x, y], index) => (index ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
  EDGES.forEach(([a, b]) => segment(moved[a], moved[b], COLORS.ink, 2.2));

  const origin = transform([0, 0, 0]);
  [
    [[1, 0, 0], COLORS.accent, "e₁′"],
    [[0, 1, 0], COLORS.good, "e₂′"],
    [[0, 0, 1], COLORS.warm, "e₃′"],
  ].forEach(([basis, color, label]) => {
    const end = transform(basis);
    segment(origin, end, color, 3);
    const [px, py] = project(end);
    ctx.fillStyle = color;
    dot(ctx, px, py, 4);
    text(ctx, label, px + 6, py - 6, { color, size: 12, weight: 600 });
  });
}

const redraw = setupCanvas(canvas, draw);

const cells = $("#matrix-cells");
const setters = state.matrix.map((value, index) => {
  const input = document.createElement("input");
  input.className = `input${index % 4 === 3 && index < 12 ? " cell--translation" : index >= 12 ? " cell--projective" : ""}`;
  input.inputMode = "decimal";
  input.value = String(value);
  input.setAttribute("aria-label", `m${Math.floor(index / 4) + 1}${(index % 4) + 1}`);
  cells.append(input);
  return bindNumberInput(input, {
    min: -100,
    max: 100,
    onChange: (next) => {
      tween.stop();
      state.matrix[index] = next;
      render(false);
    },
  });
});

function render(syncInputs = true) {
  const { matrix } = state;
  if (syncInputs) {
    matrix.forEach((value, index) => setters[index](Number(value.toFixed(2))));
  }
  const det = determinant3(matrix);
  const perspective =
    Math.abs(matrix[12]) + Math.abs(matrix[13]) + Math.abs(matrix[14]) > 1e-6 || Math.abs(matrix[15] - 1) > 1e-6;
  renderMetrics($("#metrics"), [
    { label: "det 3×3 (объём ×)", value: formatNumber(det, 2) },
    {
      label: "Сдвиг (tx, ty, tz)",
      value: `(${formatNumber(matrix[3], 1)}; ${formatNumber(matrix[7], 1)}; ${formatNumber(matrix[11], 1)})`,
    },
    {
      label: "Ориентация",
      value: "",
      chip:
        Math.abs(det) < 0.02
          ? { text: "схлопнута", tone: "bad" }
          : det < 0
            ? { text: "зеркальная", tone: "warm" }
            : perspective
              ? { text: "перспектива", tone: "warm" }
              : { text: "сохранена", tone: "good" },
    },
  ]);
  redraw();
}

$("#matrix-presets").addEventListener("click", (event) => {
  const button = event.target.closest("[data-preset]");
  if (!button) {
    return;
  }
  const target = PRESETS[button.dataset.preset];
  const reset = button.dataset.preset === "reset";
  const from = state.matrix.slice();
  const to = reset || !$("#matrix-accumulate").checked ? target.slice() : multiply(target, from);
  tween.run(650, (t) => {
    state.matrix = from.map((value, index) => value + (to[index] - value) * t);
    render();
  });
});

let drag = null;
canvas.addEventListener("pointerdown", (event) => {
  drag = { x: event.clientX, y: event.clientY, ...state.camera };
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener("pointermove", (event) => {
  if (!drag) {
    return;
  }
  state.camera = {
    yaw: drag.yaw + (event.clientX - drag.x) * 0.01,
    pitch: Math.max(-0.2, Math.min(1.2, drag.pitch + (event.clientY - drag.y) * 0.01)),
  };
  redraw();
});
const endDrag = () => {
  drag = null;
};
canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", endDrag);

render();
