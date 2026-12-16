import { createLoader, request } from "../core/api.js";
import { COLORS, fillBackground, pointerPosition, polyline, setupCanvas, text } from "../core/canvas.js";
import { escapeHtml } from "../core/format.js";
import { createTimer, prefersReducedMotion } from "../core/motion.js";
import { $, renderMetrics, showError } from "../core/ui.js";

const ORIGINAL_NODES = [
  ["СПб", 0.08, 0.1],
  ["Москва", 0.22, 0.45],
  ["Н. Новгород", 0.42, 0.28],
  ["Казань", 0.57, 0.42],
  ["Екатеринбург", 0.78, 0.2],
  ["Новосибирск", 0.93, 0.5],
  ["Самара", 0.58, 0.68],
  ["Воронеж", 0.24, 0.74],
  ["Ростов", 0.36, 0.94],
  ["Челябинск", 0.8, 0.74],
];

const NODES = ORIGINAL_NODES.map((node) => [...node]);

const INITIAL_EDGES = [
  [0, 1, 9], [0, 2, 14], [1, 2, 6], [1, 7, 7], [1, 6, 13], [2, 3, 5], [3, 4, 11], [3, 6, 5],
  [4, 5, 18], [4, 9, 3], [6, 9, 12], [9, 5, 20], [7, 8, 7], [7, 6, 11], [8, 6, 15], [1, 3, 12],
].map(([u, v, weight]) => ({ u, v, weight, down: false }));

const STEP_MS = 500;

const state = {
  edges: INITIAL_EDGES.map((edge) => ({ ...edge })),
  source: 0,
  target: 5,
  data: null,
  step: null,
};

const canvas = $("#graph-canvas");

function edgeKey(a, b) {
  return `${Math.min(a, b)}-${Math.max(a, b)}`;
}

function lastStep() {
  return state.data ? state.data.steps.length : 0;
}

function currentStep() {
  return state.step === null ? lastStep() : Math.min(state.step, lastStep());
}

/** Состояние алгоритма на шаге: 0 — начало, i — после посещения i-й вершины. */
function snapshot() {
  const names = NODES.map((_, index) => String(index));
  const step = currentStep();
  if (!state.data || step === 0) {
    return {
      distances: Object.fromEntries(names.map((name) => [name, name === String(state.source) ? 0 : null])),
      previous: Object.fromEntries(names.map((name) => [name, null])),
      visited: new Set(),
      active: null,
      relaxations: [],
    };
  }
  const item = state.data.steps[step - 1];
  return {
    distances: item.distances,
    previous: item.previous,
    visited: new Set(item.visited),
    active: item.current,
    relaxations: item.relaxations,
  };
}

function route(current) {
  const distance = current.distances[String(state.target)];
  if (distance === null || distance === undefined) {
    return null;
  }
  const nodes = [state.target];
  const keys = new Set();
  let node = String(state.target);
  while (node !== String(state.source) && current.previous[node] !== null && current.previous[node] !== undefined) {
    const previous = current.previous[node];
    keys.add(edgeKey(Number(previous), Number(node)));
    nodes.unshift(Number(previous));
    node = previous;
  }
  return { distance, nodes, keys };
}

function position(index, width, height) {
  return [44 + NODES[index][1] * (width - 88), 30 + NODES[index][2] * (height - 60)];
}

const redraw = setupCanvas(canvas, (ctx, width, height) => {
  fillBackground(ctx, width, height);
  const current = snapshot();
  const path = route(current);
  const step = currentStep();
  const radius = width < 520 ? 7 : 10;
  state.edges.forEach((edge) => {
    const a = position(edge.u, width, height);
    const b = position(edge.v, width, height);
    const onRoute = path?.keys.has(edgeKey(edge.u, edge.v)) ?? false;
    ctx.setLineDash(edge.down ? [5, 5] : []);
    ctx.strokeStyle = edge.down ? COLORS.bad : onRoute ? COLORS.accent : COLORS.muted;
    ctx.globalAlpha = onRoute || edge.down ? 1 : 0.45;
    ctx.lineWidth = onRoute ? 4 : 1.5;
    polyline(ctx, [a, b]);
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);
    const label = edge.down ? "×" : String(edge.weight);
    const mx = (a[0] + b[0]) / 2;
    const my = (a[1] + b[1]) / 2;
    ctx.font = "600 11px ui-monospace, monospace";
    const labelWidth = ctx.measureText(label).width + 8;
    ctx.fillStyle = COLORS.surface;
    ctx.fillRect(mx - labelWidth / 2, my - 8, labelWidth, 16);
    text(ctx, label, mx, my + 0.5, {
      color: edge.down ? COLORS.bad : onRoute ? COLORS.accent : COLORS.muted,
      weight: 600,
      align: "center",
      baseline: "middle",
    });
  });
  NODES.forEach(([name], index) => {
    const [x, y] = position(index, width, height);
    const key = index === state.source || index === state.target;
    const id = String(index);
    if (current.active === id && step < lastStep()) {
      ctx.strokeStyle = COLORS.warm;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, radius + 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = current.visited.has(id) ? COLORS.accent : COLORS.surface;
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = key ? 3 : 1.5;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    text(ctx, name, x, y - radius - 6, { color: COLORS.ink, size: 12, weight: key ? 600 : 400, mono: false, align: "center" });
    const distance = current.distances[id];
    text(ctx, distance === null || distance === undefined ? "∞" : `${distance} мс`, x, y + radius + 4, {
      align: "center",
      baseline: "top",
    });
  });
});

const timer = createTimer(() => {
  if (state.step === null || state.step >= lastStep()) {
    timer.stop();
    state.step = null;
  } else {
    state.step += 1;
  }
  render();
}, STEP_MS);

function render() {
  const current = snapshot();
  const path = route(current);
  const step = currentStep();
  const last = lastStep();
  renderMetrics($("#metrics"), [
    { label: "Задержка маршрута", value: path ? `${path.distance} мс` : "нет пути" },
    { label: "Переходов", value: path ? String(path.nodes.length - 1) : "—" },
    {
      label: "Шаг алгоритма",
      value: `${step} / ${last}`,
      chip: step < last ? { text: "поиск", tone: "warm" } : { text: "готово", tone: "good" },
    },
  ]);
  $("#graph-route").textContent = path
    ? `Маршрут: ${path.nodes.map((index) => NODES[index][0]).join(" → ")}`
    : "Узел назначения пока недостижим.";

  const log = $("#graph-log");
  if (step === 0) {
    log.innerHTML = '<p class="hint">Начало: расстояние до источника 0, до остальных узлов ∞.</p>';
  } else {
    const items = current.relaxations.map((item) => {
      const name = NODES[Number(item.to)][0];
      const textValue = item.improved
        ? `${name}: ${item.old ?? "∞"} → ${item.new}`
        : `${name}: остаётся ${item.old ?? "∞"}, путь через узел даёт ${item.new}`;
      return `<li${item.improved ? ' class="improved"' : ""}>${escapeHtml(textValue)}</li>`;
    });
    if (items.length === 0) {
      items.push('<li class="hint">Непосещённых соседей нет.</li>');
    }
    const active = current.active !== null ? NODES[Number(current.active)][0] : "—";
    log.innerHTML = `<ul class="step-log"><li>Посещаем <strong>${escapeHtml(active)}</strong></li>${items.join("")}</ul>`;
  }
  $("#graph-animate").disabled = !state.data;
  $("#graph-next").disabled = !state.data || step === last;
  const edgeWeights = new Map(state.edges.filter((edge) => !edge.down)
    .map((edge) => [edgeKey(edge.u, edge.v), edge.weight]));
  const labels = NODES.map(([name]) => "<th>" + escapeHtml(name) + "</th>").join("");
  const grid = NODES.map(([name], row) => "<tr><th>" + escapeHtml(name) + "</th>" +
    NODES.map((_, col) => "<td>" + (edgeWeights.get(edgeKey(row, col)) ?? "–") + "</td>").join("") + "</tr>").join("");
  $("#graph-matrix").innerHTML = "<thead><tr><th></th>" + labels + "</tr></thead><tbody>" + grid + "</tbody>";
  redraw();
}

let lastKey;
const loader = createLoader({
  onData: (data) => {
    state.data = data;
    state.step = 0;
    timer.stop();
    showError($("#graph-error"), null);
    render();
  },
  onError: (error) => showError($("#graph-error"), error),
});

function load() {
  const body = {
    nodes: NODES.map((_, index) => String(index)),
    edges: state.edges
      .filter((edge) => !edge.down)
      .map((edge) => ({ source: String(edge.u), target: String(edge.v), weight: edge.weight })),
    source: String(state.source),
    directed: false,
  };
  const key = JSON.stringify(body);
  if (key !== lastKey) {
    lastKey = key;
    timer.stop();
    state.data = null;
    state.step = 0;
  }
  loader(key, (signal) => request("/graphs/dijkstra/", body, signal));
  render();
}

const sourceSelect = $("#graph-source");
const targetSelect = $("#graph-target");
const edgeFrom = $("#graph-edge-from");
const edgeTo = $("#graph-edge-to");
const vertexName = $("#graph-vertex-name");
function populateNames() {
  const options = NODES.map(([name], index) => `<option value="${index}">${escapeHtml(name)}</option>`).join("");
  for (const [select, value] of [[sourceSelect, state.source], [targetSelect, state.target],
    [edgeFrom, edgeFrom.value || 0], [edgeTo, edgeTo.value || 1]]) {
    select.innerHTML = options;
    select.value = String(value);
  }
  vertexName.value = NODES[state.source][0];
}
function changeEdge(remove) {
  const u = Number(edgeFrom.value);
  const v = Number(edgeTo.value);
  const input = $("#graph-edge-weight");
  if (u === v || (!remove && !input.validity.valid) || (!remove && !Number.isInteger(input.valueAsNumber))) {
    showError($("#graph-error"), "Выберите разные вершины и целый вес от 0 до 10 000 мс.");
    return;
  }
  const key = edgeKey(u, v);
  state.edges = state.edges.filter((edge) => edgeKey(edge.u, edge.v) !== key);
  if (!remove) state.edges.push({ u, v, weight: input.valueAsNumber, down: false });
  showError($("#graph-error"), null);
  load();
}
$("#graph-save-edge").addEventListener("click", () => changeEdge(false));
$("#graph-delete-edge").addEventListener("click", () => changeEdge(true));
vertexName.addEventListener("change", () => {
  const name = vertexName.value.trim();
  if (name) NODES[state.source][0] = name;
  populateNames();
  render();
});
populateNames();
sourceSelect.addEventListener("change", () => {
  state.source = Number(sourceSelect.value);
  populateNames();
  load();
});
targetSelect.addEventListener("change", () => {
  state.target = Number(targetSelect.value);
  render();
});

$("#graph-animate").addEventListener("click", () => {
  timer.stop();
  if (prefersReducedMotion()) {
    state.step = null;
  } else {
    state.step = 0;
    timer.start();
  }
  render();
});

$("#graph-next").addEventListener("click", () => {
  timer.stop();
  const step = currentStep();
  state.step = step >= lastStep() ? 0 : step + 1;
  render();
});

$("#graph-random").addEventListener("click", () => {
  state.edges = state.edges.map((edge) => ({ ...edge, weight: 3 + Math.floor(Math.random() * 18) }));
  load();
});

$("#graph-restore").addEventListener("click", () => {
  state.edges = INITIAL_EDGES.map((edge) => ({ ...edge }));
  NODES.forEach((node, i) => { node[0] = ORIGINAL_NODES[i][0]; });
  populateNames();
  load();
});

canvas.addEventListener("click", (event) => {
  const { x, y, width, height } = pointerPosition(event);
  let best = null;
  let bestDistance = 12;
  state.edges.forEach((edge, index) => {
    const [x1, y1] = position(edge.u, width, height);
    const [x2, y2] = position(edge.v, width, height);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
    const distance = Math.hypot(x - x1 - t * dx, y - y1 - t * dy);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  });
  if (best !== null) {
    state.edges = state.edges.map((edge, index) => (index === best ? { ...edge, down: !edge.down } : edge));
    load();
  }
});

load();
