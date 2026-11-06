import code from "@content/code/graphs.py?raw";
import content from "@content/graphs.md?raw";
import { useEffect, useMemo, useState, type MouseEvent } from "react";

import { errorText, request } from "../../shared/api";
import { Canvas, COLORS, fillBackground, pointerPosition, polyline, text } from "../../shared/canvas";
import { Legend, type MetricItem } from "../../shared/controls";
import { ModulePage } from "../../shared/ModulePage";
import { prefersReducedMotion, useInterval } from "../../shared/motion";
import { Tex } from "../../shared/Tex";
import { useRequest } from "../../shared/useRequest";

interface Relaxation {
  from: string;
  to: string;
  weight: number;
  old: number | null;
  new: number | null;
  improved: boolean;
}

interface Step {
  current: string;
  visited: string[];
  relaxations: Relaxation[];
  distances: Record<string, number | null>;
  previous: Record<string, string | null>;
}

interface Result {
  source: string;
  steps: Step[];
}

interface Edge {
  u: number;
  v: number;
  weight: number;
  initial: number;
  down: boolean;
}

const NODES: [string, number, number][] = [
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

const INITIAL_EDGES: Edge[] = (
  [
    [0, 1, 9], [0, 2, 14], [1, 2, 6], [1, 7, 7], [1, 6, 13], [2, 3, 5], [3, 4, 11], [3, 6, 5],
    [4, 5, 18], [4, 9, 3], [6, 9, 12], [9, 5, 20], [7, 8, 7], [7, 6, 11], [8, 6, 15], [1, 3, 12],
  ] as [number, number, number][]
).map(([u, v, weight]) => ({ u, v, weight, initial: weight, down: false }));

const STEP_MS = 500;

function edgeKey(a: number, b: number): string {
  return `${Math.min(a, b)}-${Math.max(a, b)}`;
}

export default function GraphsModule() {
  const [edges, setEdges] = useState<Edge[]>(INITIAL_EDGES);
  const [source, setSource] = useState(0);
  const [target, setTarget] = useState(5);
  const [step, setStep] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);

  const body = useMemo(
    () => ({
      nodes: NODES.map((_, index) => String(index)),
      edges: edges.filter((edge) => !edge.down).map((edge) => ({ source: String(edge.u), target: String(edge.v), weight: edge.weight })),
      source: String(source),
      directed: false,
    }),
    [edges, source],
  );
  const result = useRequest<Result>(JSON.stringify(body), (signal) => request<Result>("/graphs/dijkstra/", body, signal));
  const data = result.data;

  // Шаг 0 — начальное состояние, шаг i — после посещения i-й вершины.
  const last = data ? data.steps.length : 0;
  const current = step === null ? last : Math.min(step, last);

  useEffect(() => {
    setStep(null);
    setPlaying(false);
  }, [data]);

  useInterval(
    () => {
      if (step === null || step >= last) {
        setPlaying(false);
        setStep(null);
      } else {
        setStep(step + 1);
      }
    },
    playing ? STEP_MS : null,
  );

  const state = useMemo(() => {
    const names = NODES.map((_, index) => String(index));
    if (!data || current === 0) {
      const distances = Object.fromEntries(names.map((name) => [name, name === String(source) ? 0 : null]));
      return {
        distances,
        previous: Object.fromEntries(names.map((name) => [name, null])) as Record<string, string | null>,
        visited: new Set<string>(),
        active: null as string | null,
        relaxations: [] as Relaxation[],
      };
    }
    const snapshot = data.steps[current - 1];
    return {
      distances: snapshot.distances,
      previous: snapshot.previous,
      visited: new Set(snapshot.visited),
      active: snapshot.current,
      relaxations: snapshot.relaxations,
    };
  }, [data, current, source]);

  const route = useMemo(() => {
    const distance = state.distances[String(target)];
    if (distance === null || distance === undefined) {
      return null;
    }
    const nodes = [target];
    const keys = new Set<string>();
    let node = String(target);
    while (node !== String(source) && state.previous[node] !== null && state.previous[node] !== undefined) {
      const previous = state.previous[node] as string;
      keys.add(edgeKey(Number(previous), Number(node)));
      nodes.unshift(Number(previous));
      node = previous;
    }
    return { distance, nodes, keys };
  }, [state, source, target]);

  const position = (index: number, width: number, height: number): [number, number] => [
    44 + NODES[index][1] * (width - 88),
    30 + NODES[index][2] * (height - 60),
  ];

  const draw = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    fillBackground(ctx, width, height);
    const radius = width < 520 ? 7 : 10;
    edges.forEach((edge) => {
      const a = position(edge.u, width, height);
      const b = position(edge.v, width, height);
      const onRoute = route?.keys.has(edgeKey(edge.u, edge.v)) ?? false;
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
      ctx.font = `600 11px ui-monospace, monospace`;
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
      const key = index === source || index === target;
      const id = String(index);
      if (state.active === id && current < last) {
        ctx.strokeStyle = COLORS.warm;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, radius + 5, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = state.visited.has(id) ? COLORS.accent : COLORS.surface;
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = key ? 3 : 1.5;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      text(ctx, name, x, y - radius - 6, { color: COLORS.ink, size: 12, weight: key ? 600 : 400, mono: false, align: "center" });
      const distance = state.distances[id];
      text(ctx, distance === null || distance === undefined ? "∞" : `${distance} мс`, x, y + radius + 4, {
        align: "center",
        baseline: "top",
      });
    });
  };

  const onCanvasClick = (event: MouseEvent<HTMLCanvasElement>) => {
    const { x, y, width, height } = pointerPosition(event);
    let best: number | null = null;
    let bestDistance = 12;
    edges.forEach((edge, index) => {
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
      const chosen = best;
      setEdges(edges.map((edge, index) => (index === chosen ? { ...edge, down: !edge.down } : edge)));
    }
  };

  const animate = () => {
    if (prefersReducedMotion()) {
      setStep(null);
      return;
    }
    setStep(0);
    setPlaying(true);
  };

  const nextStep = () => {
    setPlaying(false);
    setStep(current >= last ? 0 : current + 1);
  };

  const randomize = () =>
    setEdges(edges.map((edge) => ({ ...edge, weight: 3 + Math.floor(Math.random() * 18) })));
  const restore = () => setEdges(INITIAL_EDGES);

  const metrics: MetricItem[] = [
    { label: "Задержка маршрута", value: route ? `${route.distance} мс` : "нет пути" },
    { label: "Переходов", value: route ? route.nodes.length - 1 : "—" },
    {
      label: "Шаг алгоритма",
      value: `${current} / ${last}`,
      chip: current < last ? { text: "поиск", tone: "warm" } : { text: "готово", tone: "good" },
    },
  ];

  const scene = (
    <div className="scene-stack">
      <Canvas
        draw={draw}
        height={460}
        label="Сеть дата-центров и кратчайший маршрут"
        className="scene-canvas--click"
        onClick={onCanvasClick}
      />
      <Legend
        items={[
          { color: COLORS.accent, label: "кратчайший маршрут и посещённые узлы" },
          { color: COLORS.warm, label: "текущий узел", kind: "dot" },
          { color: COLORS.bad, label: "отключённый канал", kind: "dash" },
        ]}
      />
      <p className="scene-caption">
        {route
          ? `Маршрут: ${route.nodes.map((index) => NODES[index][0]).join(" → ")}`
          : "Узел назначения пока недостижим."}
      </p>
      {result.error ? <div className="error">{errorText(result.error)}</div> : null}
    </div>
  );

  const panel = (
    <>
      <div className="row">
        <div className="field">
          <label htmlFor="graph-source">Откуда</label>
          <select id="graph-source" className="select" value={source} onChange={(event) => setSource(Number(event.target.value))}>
            {NODES.map(([name], index) => (
              <option key={name} value={index}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="graph-target">Куда</label>
          <select id="graph-target" className="select" value={target} onChange={(event) => setTarget(Number(event.target.value))}>
            {NODES.map(([name], index) => (
              <option key={name} value={index}>
                {name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="chips">
        <button type="button" className="button button--primary" onClick={animate} disabled={!data}>
          Анимировать
        </button>
        <button type="button" className="button" onClick={nextStep} disabled={!data}>
          Следующий шаг
        </button>
        <button type="button" className="button" onClick={randomize}>
          Случайные задержки
        </button>
        <button type="button" className="button" onClick={restore}>
          Восстановить сеть
        </button>
      </div>
      <div>
        <h3>Что произошло на шаге</h3>
        {current === 0 ? (
          <p className="hint">Начало: расстояние до источника 0, до остальных узлов ∞.</p>
        ) : (
          <ul className="step-log">
            <li>
              Посещаем <strong>{state.active !== null ? NODES[Number(state.active)][0] : "—"}</strong>
            </li>
            {state.relaxations.length === 0 ? <li className="hint">Непосещённых соседей нет.</li> : null}
            {state.relaxations.map((item) => (
              <li key={`${item.from}-${item.to}`} className={item.improved ? "improved" : undefined}>
                {item.improved
                  ? `${NODES[Number(item.to)][0]}: ${item.old ?? "∞"} → ${item.new}`
                  : `${NODES[Number(item.to)][0]}: остаётся ${item.old ?? "∞"}, путь через узел даёт ${item.new}`}
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="hint">Щёлкните по каналу на схеме, чтобы отключить или включить его. Алгоритм выполняет сервер.</p>
    </>
  );

  return (
    <ModulePage
      path="graphs"
      title="Алгоритм Дейкстры: как пакет находит маршрут"
      subtitle="Узлы — дата-центры, на рёбрах задержка канала в миллисекундах. Алгоритм на каждом шаге берёт ближайший непосещённый узел и уточняет расстояния до его соседей."
      content={content}
      code={code}
      formula={
        <>
          <Tex tex="u = \arg\min_{v \notin S} d[v]" block />
          <Tex tex="d[v] \leftarrow \min\bigl(d[v],\ d[u] + w(u, v)\bigr)" block />
        </>
      }
      scene={scene}
      metrics={metrics}
      panel={panel}
    />
  );
}
