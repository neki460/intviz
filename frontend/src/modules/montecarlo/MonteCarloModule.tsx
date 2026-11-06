import code from "@content/code/montecarlo.py?raw";
import content from "@content/montecarlo.md?raw";
import { useCallback, useEffect, useRef, useState } from "react";

import { Canvas, COLORS, fillBackground, polyline, text } from "../../shared/canvas";
import { Legend, type MetricItem } from "../../shared/controls";
import { ModulePage } from "../../shared/ModulePage";
import { useInterval } from "../../shared/motion";
import { Tex } from "../../shared/Tex";

const MAX_SHOWN = 30_000;
const MAX_TOTAL = 1_000_000;
const QUARTER = Math.PI / 4;

interface State {
  total: number;
  inside: number;
  shown: number;
  points: Float32Array;
  hits: Uint8Array;
  history: [number, number][];
}

function emptyState(): State {
  return {
    total: 0,
    inside: 0,
    shown: 0,
    points: new Float32Array(2 * MAX_SHOWN),
    hits: new Uint8Array(MAX_SHOWN),
    history: [],
  };
}

export default function MonteCarloModule() {
  const state = useRef<State>(emptyState());
  const [, setVersion] = useState(0);
  const [running, setRunning] = useState(false);

  const throwPoints = useCallback((count: number) => {
    const current = state.current;
    for (let i = 0; i < count && current.total < MAX_TOTAL; i += 1) {
      const x = Math.random();
      const y = Math.random();
      const hit = x * x + y * y <= 1;
      current.total += 1;
      if (hit) current.inside += 1;
      if (current.shown < MAX_SHOWN) {
        current.points[2 * current.shown] = x;
        current.points[2 * current.shown + 1] = y;
        current.hits[current.shown] = hit ? 1 : 0;
        current.shown += 1;
      }
    }
    if (current.history.length >= 400) {
      current.history = current.history.filter((_, index) => index % 2 === 0);
    }
    if (current.total > 0) {
      current.history.push([current.total, (4 * current.inside) / current.total]);
    }
    if (current.total >= MAX_TOTAL) {
      setRunning(false);
    }
    setVersion((value) => value + 1);
  }, []);

  useEffect(() => {
    if (state.current.total === 0) {
      throwPoints(1000);
    }
  }, [throwPoints]);

  useInterval(() => throwPoints(state.current.total < 50_000 ? 250 : 2500), running ? 50 : null);

  const reset = () => {
    setRunning(false);
    state.current = emptyState();
    throwPoints(100);
  };

  const { total, inside } = state.current;
  const estimate = total ? (4 * inside) / total : 0;
  const sigma = 4 * Math.sqrt((QUARTER * (1 - QUARTER)) / Math.max(total, 1));
  const deviation = Math.abs(estimate - Math.PI);

  const drawField = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    fillBackground(ctx, width, height);
    const current = state.current;
    const size = Math.min(width, height) - 24;
    if (size <= 0) {
      return;
    }
    const left = (width - size) / 2;
    const top = 12;
    ctx.fillStyle = COLORS.surface;
    ctx.fillRect(left, top, size, size);
    ([
      [1, COLORS.accent],
      [0, COLORS.warm],
    ] as const).forEach(([flag, color]) => {
      ctx.fillStyle = color;
      for (let i = 0; i < current.shown; i += 1) {
        if (current.hits[i] === flag) {
          ctx.fillRect(left + current.points[2 * i] * size - 1.5, top + size - current.points[2 * i + 1] * size - 1.5, 3, 3);
        }
      }
    });
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(left, top + size, size, -Math.PI / 2, 0);
    ctx.stroke();
    ctx.strokeRect(left, top, size, size);
    if (current.total > MAX_SHOWN) {
      text(ctx, "на поле первые 30 000 точек, в расчёте все", left + 8, top + size - 8, { color: COLORS.ink, size: 12, mono: false });
    }
  };

  const drawConvergence = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    fillBackground(ctx, width, height, COLORS.surface);
    const history = state.current.history;
    const spread = history.reduce((max, [n, value]) => (n >= 50 ? Math.max(max, Math.abs(value - Math.PI)) : max), 0.02);
    const range = Math.min(0.6, spread * 1.3);
    const low = Math.PI - range;
    const high = Math.PI + range;
    const PX = (n: number) => 34 + ((Math.log10(n) - 1) / 5) * (width - 44);
    const PY = (value: number) => 6 + ((high - Math.max(low, Math.min(high, value))) / (high - low)) * (height - 22);
    ctx.strokeStyle = COLORS.good;
    ctx.lineWidth = 1.5;
    polyline(ctx, [
      [34, PY(Math.PI)],
      [width - 10, PY(Math.PI)],
    ]);
    ctx.strokeStyle = COLORS.muted;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    [1, -1].forEach((sign) => {
      polyline(
        ctx,
        Array.from({ length: 61 }, (_, i) => {
          const n = 10 ** (1 + (5 * i) / 60);
          return [PX(n), PY(Math.PI + sign * 8 * Math.sqrt((QUARTER * (1 - QUARTER)) / n))] as [number, number];
        }),
      );
    });
    ctx.setLineDash([]);
    ctx.strokeStyle = COLORS.accent;
    ctx.lineWidth = 2;
    polyline(
      ctx,
      history.filter(([n]) => n >= 10).map(([n, value]) => [PX(n), PY(value)] as [number, number]),
    );
    text(ctx, "π", 22, PY(Math.PI) + 4);
    text(ctx, high.toFixed(2), 2, 12);
    text(ctx, low.toFixed(2), 2, height - 18);
    text(ctx, "10", PX(10) - 6, height - 2);
    text(ctx, "10³", PX(1e3) - 8, height - 2);
    text(ctx, "N = 10⁶", width - 10, height - 2, { align: "right" });
  };

  const metrics: MetricItem[] = [
    { label: "Точек N", value: total.toLocaleString("ru-RU") },
    { label: "Оценка π", value: estimate.toFixed(5) },
    {
      label: "Отклонение",
      value: deviation.toFixed(4),
      chip: deviation <= 2 * sigma ? { text: "в пределах 2σ", tone: "good" } : { text: "случайный выброс", tone: "warm" },
    },
  ];

  const scene = (
    <div className="scene-stack">
      <Canvas draw={drawField} height={420} label="Случайные точки в квадрате и четверть круга" />
      <Canvas draw={drawConvergence} height={140} label="Сходимость оценки π" />
      <Legend
        items={[
          { color: COLORS.accent, label: "внутри круга", kind: "dot" },
          { color: COLORS.warm, label: "снаружи", kind: "dot" },
          { color: COLORS.good, label: "точное π" },
          { color: COLORS.muted, label: "коридор ±2σ", kind: "dash" },
        ]}
      />
    </div>
  );

  const panel = (
    <>
      <div className="chips">
        {[100, 1000, 10000].map((count) => (
          <button key={count} type="button" className="button" onClick={() => throwPoints(count)} disabled={total >= MAX_TOTAL}>
            +{count.toLocaleString("ru-RU")}
          </button>
        ))}
      </div>
      <div className="row">
        <button
          type="button"
          className="button button--primary"
          onClick={() => setRunning(!running)}
          disabled={!running && total >= MAX_TOTAL}
        >
          {running ? "Остановить" : "Бросать непрерывно"}
        </button>
        <button type="button" className="button" onClick={reset}>
          Сбросить
        </button>
      </div>
      <p className="hint">На поле рисуются первые 30 000 точек, а считаются все, до 1 000 000.</p>
      <p className="hint">Ожидаемая погрешность σ = {sigma.toFixed(4)}: чтобы уменьшить её в 10 раз, нужно в 100 раз больше точек.</p>
    </>
  );

  return (
    <ModulePage
      path="montecarlo"
      title="Метод Монте-Карло: число π из случайных точек"
      subtitle="Бросаем случайные точки в квадрат 1×1. Доля точек внутри четверти круга стремится к π/4. Точность растёт медленно: для ещё одного верного знака нужно в 100 раз больше точек."
      content={content}
      code={code}
      formula={
        <>
          <Tex tex="P(x^2 + y^2 \le 1) = \pi / 4" block />
          <Tex tex="\pi \approx 4 \cdot N_{\text{внутри}} / N,\quad \sigma \propto 1/\sqrt{N}" block />
        </>
      }
      scene={scene}
      metrics={metrics}
      panel={panel}
    />
  );
}
