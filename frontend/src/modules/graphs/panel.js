// Панель модуля «Графы». Сервер выполняет Дейкстру и возвращает запись каждого шага.
import { api } from "../../shared/api.js";
import { $, escapeHtml, reducedMotion, setFacts, setStatus } from "../../shared/dom.js";
import { GRAPHS } from "./presets.js";
import { createScene } from "./scene.js";

const STEP_MS = 900;

function stepText(step, index) {
  const updates = step.relaxations.filter((r) => r.improved);
  const changes = updates.length
    ? updates.map((r) => `${r.to}: ${r.old ?? "∞"} → ${r.new}`).join(", ")
    : "улучшений нет";
  return `Шаг ${index + 1}: берём ${step.current} (d = ${step.distances[step.current]}); ${changes}`;
}

export function mount(section) {
  const scene = createScene($(section, ".scene-canvas"));
  const preset = $(section, "#graphs-preset");
  const source = $(section, "#graphs-source");
  const target = $(section, "#graphs-target");
  const log = $(section, ".step-log");
  const facts = $(section, ".facts");
  const callout = $(section, '[data-role="callout"]');
  const status = $(section, ".status");
  const runButton = $(section, '[data-action="run"]');
  let graph = GRAPHS[0];
  let result = null;
  let timer = 0;
  let alive = true;

  preset.innerHTML = GRAPHS.map((g) => `<option value="${g.id}">${escapeHtml(g.title)}</option>`).join("");

  function pathEdges(path) {
    const set = new Set();
    for (let i = 1; i < (path?.length ?? 0); i += 1) set.add(scene.key(path[i - 1], path[i]));
    return set;
  }

  function showStep(index) {
    const step = result.steps[index];
    const improved = new Set(step.relaxations.filter((r) => r.improved).map((r) => scene.key(r.from, r.to)));
    scene.draw(graph, { ...step, improved });
    [...log.children].forEach((li, i) => {
      li.classList.toggle("is-current", i === index);
      li.style.fontWeight = i === index ? "600" : "";
      li.style.color = i > index ? "var(--muted)" : "";
    });
  }

  function showFinal() {
    const last = result.steps.at(-1);
    scene.draw(graph, { visited: last?.visited, distances: result.distances, path: pathEdges(result.path) });
    [...log.children].forEach((li) => {
      li.style.fontWeight = "";
      li.style.color = "";
    });
    const relaxations = result.steps.reduce((sum, s) => sum + s.relaxations.length, 0);
    const improved = result.steps.reduce((sum, s) => sum + s.relaxations.filter((r) => r.improved).length, 0);
    setFacts(facts, [
      ["Расстояние", result.distance === null ? "недостижима" : String(result.distance)],
      ["Путь", result.path ? result.path.join(" → ") : "—"],
      ["Шагов", String(result.steps.length)],
      ["Релаксаций", `${relaxations} (успешных ${improved})`],
    ]);
    const hops = result.path ? result.path.length - 1 : 0;
    callout.innerHTML =
      graph.id === "greedy"
        ? "<strong>Жадность по рёбрам не работает:</strong> ребро S–A самое короткое, но путь через A длиннее. Дейкстра сравнивает суммы, а не отдельные рёбра."
        : `<strong>OSPF:</strong> маршрутизатор ${escapeHtml(result.source)} запускает этот же алгоритм по стоимостям каналов и записывает в таблицу маршрутов следующий хоп${hops ? ` — ${escapeHtml(result.path[1])}` : ""}.`;
    setStatus(status, result.path ? "good" : "warm", result.path ? "Путь найден" : "Нет пути");
    runButton.disabled = false;
  }

  function fillNodes() {
    const names = Object.keys(graph.nodes);
    const options = names.map((n) => `<option value="${n}">${n}</option>`).join("");
    source.innerHTML = options;
    target.innerHTML = options;
    source.value = graph.source;
    target.value = graph.target;
  }

  function reset() {
    clearTimeout(timer);
    result = null;
    log.innerHTML = "";
    setFacts(facts, []);
    callout.textContent = "Выберите источник и цель и запустите алгоритм.";
    setStatus(status, "neutral", "Ожидание");
    runButton.disabled = false;
    scene.draw(graph);
  }

  async function run() {
    clearTimeout(timer);
    runButton.disabled = true;
    setStatus(status, "neutral", "Расчёт…");
    try {
      result = await api("graphs/dijkstra/", {
        nodes: Object.keys(graph.nodes),
        edges: graph.edges.map(([a, b, w]) => ({ source: a, target: b, weight: w })),
        source: source.value,
        target: target.value,
        directed: false,
      });
    } catch (error) {
      runButton.disabled = false;
      setStatus(status, "bad", "Ошибка");
      callout.innerHTML = `<span class="error">${escapeHtml(error.message)}</span>`;
      return;
    }
    if (!alive) return;
    log.innerHTML = result.steps.map((s, i) => `<li data-step="${i}">${escapeHtml(stepText(s, i))}</li>`).join("");
    if (reducedMotion()) {
      showFinal();
      return;
    }
    setStatus(status, "warm", "Выполняется");
    let index = 0;
    const tick = () => {
      if (!alive) return;
      if (index < result.steps.length) {
        showStep(index);
        index += 1;
        timer = setTimeout(tick, STEP_MS);
      } else {
        showFinal();
      }
    };
    tick();
  }

  log.addEventListener("click", (event) => {
    const li = event.target.closest("li[data-step]");
    if (!li || !result) return;
    clearTimeout(timer);
    showStep(Number(li.dataset.step));
    runButton.disabled = false;
    setStatus(status, "neutral", `Шаг ${Number(li.dataset.step) + 1}`);
  });
  preset.addEventListener("change", () => {
    graph = GRAPHS.find((g) => g.id === preset.value);
    fillNodes();
    reset();
  });
  source.addEventListener("change", reset);
  target.addEventListener("change", reset);
  runButton.addEventListener("click", run);

  fillNodes();
  reset();

  return () => {
    alive = false;
    clearTimeout(timer);
  };
}
