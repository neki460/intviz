import code from "@content/code/pca.py?raw";
import content from "@content/pca.md?raw";
import { useState } from "react";

import { errorText, request } from "../../shared/api";
import { arrow, Canvas, COLORS, dot, fillBackground, polyline, text } from "../../shared/canvas";
import { Legend, Slider, type MetricItem } from "../../shared/controls";
import { ModulePage } from "../../shared/ModulePage";
import { useTween } from "../../shared/motion";
import { formatNumber, Tex } from "../../shared/Tex";
import { useRequest } from "../../shared/useRequest";

interface Analysis {
  points: [number, number][];
  projections: [number, number][];
  mean: [number, number];
  covariance: [[number, number], [number, number]];
  eigenvalues: [number, number];
  components: [[number, number], [number, number]];
  explained: [number, number];
  loss: number;
}

const RANGE = 4.4;

function tex(value: number): string {
  return value.toFixed(2).replace(".", "{,}");
}

export default function PcaModule() {
  const [rho, setRho] = useState(0.8);
  const [scale, setScale] = useState(1);
  const [seed, setSeed] = useState(3);
  const [t, setT] = useState(0);
  const [compressed, setCompressed] = useState(false);
  const tween = useTween();

  const body = { rho, ram_scale: scale, seed, size: 160 };
  const analysis = useRequest<Analysis>(JSON.stringify(body), (signal) => request<Analysis>("/pca/analyze/", body, signal));
  const data = analysis.data;

  const toggle = () => {
    const from = t;
    const to = compressed ? 0 : 1;
    setCompressed(!compressed);
    tween.run(700, (progress) => setT(from + (to - from) * progress));
  };

  const draw = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    fillBackground(ctx, width, height);
    const scaleX = width / (2 * RANGE);
    const X = (x: number) => width / 2 + x * scaleX;
    const Y = (y: number) => height / 2 - y * scaleX;
    const yRange = (RANGE * height) / width;
    ctx.strokeStyle = COLORS.line;
    ctx.lineWidth = 1;
    for (let i = -4; i <= 4; i += 1) {
      polyline(ctx, [
        [X(i), 0],
        [X(i), height],
      ]);
    }
    for (let j = -Math.floor(yRange); j <= Math.floor(yRange); j += 1) {
      polyline(ctx, [
        [0, Y(j)],
        [width, Y(j)],
      ]);
    }
    text(ctx, "CPU, σ →", width - 8, height / 2 - 6, { align: "right" });
    text(ctx, "↑ RAM, σ", X(0) + 6, 14);
    if (!data) {
      return;
    }
    const [mx, my] = data.mean;
    const [first, second] = data.components;
    ctx.strokeStyle = COLORS.accent;
    ctx.globalAlpha = 0.35;
    ctx.setLineDash([6, 5]);
    polyline(ctx, [
      [X(mx - first[0] * 9), Y(my - first[1] * 9)],
      [X(mx + first[0] * 9), Y(my + first[1] * 9)],
    ]);
    ctx.setLineDash([]);
    data.points.forEach(([x, y], index) => {
      const [px, py] = data.projections[index];
      const cx = x + (px - x) * t;
      const cy = y + (py - y) * t;
      if (t > 0) {
        ctx.strokeStyle = COLORS.muted;
        ctx.globalAlpha = 0.3 * t;
        ctx.lineWidth = 1;
        polyline(ctx, [
          [X(x), Y(y)],
          [X(cx), Y(cy)],
        ]);
      }
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = COLORS.ink;
      dot(ctx, X(cx), Y(cy), 3);
    });
    ctx.globalAlpha = 1;
    const drawAxis = (vector: [number, number], length: number, color: string, label: string) => {
      const ex = X(mx + vector[0] * length);
      const ey = Y(my + vector[1] * length);
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 3;
      arrow(ctx, X(mx), Y(my), ex, ey);
      text(ctx, label, ex + 6, ey - 6, { color, size: 12, weight: 600 });
    };
    drawAxis(first, 2 * Math.sqrt(data.eigenvalues[0]), COLORS.accent, "PC1");
    drawAxis(second, Math.max(2 * Math.sqrt(Math.max(data.eigenvalues[1], 0)), 0.15), COLORS.warm, "PC2");
  };

  const lossPercent = data ? data.loss * 100 : 0;
  const metrics: MetricItem[] = data
    ? [
        { label: "PC1 объясняет", value: `${(data.explained[0] * 100).toFixed(1)}%` },
        {
          label: "Потеря при сжатии",
          value: `${lossPercent.toFixed(1)}%`,
          chip:
            lossPercent < 10
              ? { text: "сжатие выгодно", tone: "good" }
              : lossPercent < 30
                ? { text: "терпимо", tone: "warm" }
                : { text: "много потерь", tone: "bad" },
        },
        { label: "Признаков", value: t > 0.5 ? "2 → 1" : "2" },
      ]
    : [];

  const formula = data ? (
    <>
      <Tex
        tex={`\\Sigma = \\begin{pmatrix} ${tex(data.covariance[0][0])} & ${tex(data.covariance[0][1])} \\\\ ${tex(data.covariance[1][0])} & ${tex(data.covariance[1][1])} \\end{pmatrix}`}
        block
      />
      <Tex tex={`\\Sigma v = \\lambda v,\\quad \\lambda_1 = ${tex(data.eigenvalues[0])},\\ \\lambda_2 = ${tex(data.eigenvalues[1])}`} block />
    </>
  ) : (
    <Tex tex="\Sigma v = \lambda v" block />
  );

  const scene = (
    <div className="scene-stack">
      <Canvas draw={draw} height={440} label="Облако точек и главные компоненты" />
      <Legend
        items={[
          { color: COLORS.accent, label: "PC1: главная компонента" },
          { color: COLORS.warm, label: "PC2" },
          { color: COLORS.ink, label: "серверы (160 точек)", kind: "dot" },
        ]}
      />
      {analysis.error ? <div className="error">{errorText(analysis.error)}</div> : null}
    </div>
  );

  const panel = (
    <>
      <Slider
        label="Корреляция признаков ρ"
        value={rho}
        min={-0.95}
        max={0.95}
        step={0.05}
        display={formatNumber(rho, 2)}
        onChange={setRho}
      />
      <Slider
        label="Разброс RAM относительно CPU"
        value={scale}
        min={0.3}
        max={2}
        step={0.05}
        display={`×${scale.toFixed(2)}`}
        onChange={setScale}
      />
      <div className="row">
        <button type="button" className="button button--primary" onClick={toggle} disabled={!data}>
          {compressed ? "Вернуть 2 признака" : "Сжать до 1 признака"}
        </button>
        <button type="button" className="button" onClick={() => setSeed(seed + 1)}>
          Новая выборка
        </button>
      </div>
      <p className="hint">Сжатие проецирует каждую точку на ось PC1. Отброшенная часть — это разброс вдоль PC2.</p>
      <p className="hint">Выборку, матрицу ковариаций и собственные векторы считает сервер (NumPy, eigh).</p>
    </>
  );

  return (
    <ModulePage
      path="pca"
      title="Метод главных компонент: сжатие признаков"
      subtitle="Точки — серверы: по осям нагрузка CPU и потребление RAM в стандартных отклонениях. Собственные векторы матрицы ковариаций показывают направления наибольшего разброса."
      content={content}
      code={code}
      formula={formula}
      scene={scene}
      metrics={metrics}
      panel={panel}
    />
  );
}
