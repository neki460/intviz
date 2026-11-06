import code from "@content/code/gradient.py?raw";
import content from "@content/gradient.md?raw";
import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";

import { errorText, request } from "../../shared/api";
import { Canvas, COLORS, dot, fillBackground, pointerPosition, polyline, superscript, text } from "../../shared/canvas";
import { Chip, Legend, Slider, type MetricItem, type Tone } from "../../shared/controls";
import { FormulaInput, type ParsedFormula } from "../../shared/FormulaInput";
import { ModulePage } from "../../shared/ModulePage";
import { prefersReducedMotion, useInterval } from "../../shared/motion";
import { formatNumber, Tex } from "../../shared/Tex";
import { useRequest } from "../../shared/useRequest";
import { renderContours, type Grid } from "./contours";

interface Preset {
  id: string;
  title: string;
  expression: string;
  bounds: [number, number, number, number];
  start: [number, number];
  learning_rate: number;
  steps: number;
  log_scale: boolean;
  note: string;
}

interface Descent {
  expression: string;
  latex: string;
  gradient_latex: [string, string];
  status: "converged" | "diverged" | "undefined" | "max_steps";
  iterations: number;
  path: { x: number; y: number; f: number | null }[];
  final: { x: number; y: number; f: number | null; gradient_norm: number | null };
  bounds: [number, number, number, number];
  grid: Grid;
  log_scale: boolean;
}

const LOSS = "loss";
const CUSTOM = "custom";
const LOSS_BOUNDS: [number, number, number, number] = [-3.4, 3.4, -2.6, 2.6];
const THRESHOLD = 1e-4;
const FRAME_MS = 45;

const STATUS: Record<Descent["status"], { text: string; tone: Tone }> = {
  converged: { text: "сошлось", tone: "good" },
  diverged: { text: "расходится", tone: "bad" },
  undefined: { text: "вне области определения", tone: "bad" },
  max_steps: { text: "медленно", tone: "warm" },
};

interface Settings {
  start: [number, number];
  rate: number;
  steps: number;
}

const LOSS_DEFAULTS: Settings = { start: [-2.6, 1.8], rate: 0.12, steps: 60 };

function lossExpression(k: number): string {
  return `0.5*(x^2 + ${k}*y^2)`;
}

export default function GradientModule() {
  const presets = useRequest<{ presets: Preset[] }>("presets", (signal) =>
    request<{ presets: Preset[] }>("/gradient/presets/", undefined, signal),
  );
  const [mode, setMode] = useState(LOSS);
  const [k, setK] = useState(8);
  const [customText, setCustomText] = useState("x^2 + 3*y^2 + x*y");
  const [custom, setCustom] = useState<ParsedFormula | null>(null);
  const [settings, setSettings] = useState<Settings>(LOSS_DEFAULTS);
  const [shown, setShown] = useState<number | null>(null);
  const pendingRun = useRef(false);
  const contourCache = useRef<{ grid: Grid; width: number; height: number; image: HTMLCanvasElement } | null>(null);

  const presetList = (presets.data?.presets ?? []).filter((item) => item.id !== "ravine");
  const preset = presetList.find((item) => item.id === mode);
  const isLoss = mode === LOSS;
  const { start, rate, steps } = settings;

  const choose = (id: string) => {
    setMode(id);
    setShown(null);
    const next = presetList.find((item) => item.id === id);
    if (id === LOSS) {
      setSettings(LOSS_DEFAULTS);
    } else if (next) {
      setSettings({ start: next.start, rate: next.learning_rate, steps: next.steps });
    } else {
      setSettings({ start: [-1.5, 2], rate: 0.1, steps: 200 });
    }
  };

  const body = isLoss
    ? { expression: lossExpression(k), start, learning_rate: rate, steps, bounds: LOSS_BOUNDS, grid_size: 100 }
    : mode === CUSTOM
      ? custom && { expression: custom.expression, start, learning_rate: rate, steps, bounds: [-3, 3, -3, 3], grid_size: 100 }
      : { preset: mode, start, learning_rate: rate, steps, grid_size: 100 };
  const descent = useRequest<Descent>(body ? JSON.stringify(body) : null, (signal) =>
    request<Descent>("/gradient/descent/", body, signal),
  );
  const result = descent.data;
  const pathLength = result?.path.length ?? 0;

  const runAnimation = useCallback(() => {
    setShown(prefersReducedMotion() ? null : 1);
  }, []);

  useEffect(() => {
    if (result && pendingRun.current) {
      pendingRun.current = false;
      runAnimation();
    }
  }, [result, runAnimation]);

  useInterval(
    () => setShown((value) => (value === null || value + 1 >= pathLength ? null : value + 1)),
    shown === null ? null : FRAME_MS,
  );

  const onParsed = useCallback((formula: ParsedFormula | null) => setCustom(formula), []);

  const update = (patch: Partial<Settings>) => {
    setShown(null);
    setSettings((current) => ({ ...current, ...patch }));
  };

  const drawScene = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    fillBackground(ctx, width, height, COLORS.surface);
    if (!result) {
      return;
    }
    const [x0, x1, y0, y1] = result.bounds;
    const X = (x: number) => ((x - x0) / (x1 - x0)) * width;
    const Y = (y: number) => height - ((y - y0) / (y1 - y0)) * height;
    const cache = contourCache.current;
    if (!cache || cache.grid !== result.grid || cache.width !== width || cache.height !== height) {
      contourCache.current = {
        grid: result.grid,
        width,
        height,
        image: renderContours(result.grid, result.log_scale, width, height, window.devicePixelRatio || 1),
      };
    }
    ctx.drawImage(contourCache.current!.image, 0, 0, width, height);

    ctx.strokeStyle = COLORS.lineStrong;
    ctx.lineWidth = 1;
    if (x0 < 0 && x1 > 0) {
      polyline(ctx, [
        [X(0), 0],
        [X(0), height],
      ]);
    }
    if (y0 < 0 && y1 > 0) {
      polyline(ctx, [
        [0, Y(0)],
        [width, Y(0)],
      ]);
    }
    const labels = isLoss ? ["w₁", "w₂"] : ["x", "y"];
    text(ctx, labels[0], width - 22, Y(Math.max(y0, Math.min(y1, 0))) - 6);
    text(ctx, labels[1], X(Math.max(x0, Math.min(x1, 0))) + 6, 14);

    const visible = result.path.slice(0, shown ?? result.path.length);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.clip();
    ctx.strokeStyle = COLORS.warm;
    ctx.fillStyle = COLORS.warm;
    ctx.lineWidth = 2;
    polyline(
      ctx,
      visible.map((point) => [X(point.x), Y(point.y)]),
    );
    visible.forEach((point) => dot(ctx, X(point.x), Y(point.y), 2.6));
    ctx.restore();

    const first = result.path[0];
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(X(first.x), Y(first.y), 6, 0, Math.PI * 2);
    ctx.stroke();
    if (isLoss) {
      ctx.fillStyle = COLORS.good;
      dot(ctx, X(0), Y(0), 4.5);
    }
  };

  const losses = result ? result.path.map((point) => point.f) : [];
  const finite = losses.filter((value): value is number => value !== null && Number.isFinite(value));
  const positive = finite.length > 0 && finite.every((value) => value > 0);

  const drawLoss = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    fillBackground(ctx, width, height, COLORS.surface);
    if (!result || finite.length === 0) {
      return;
    }
    const pad = 40;
    const total = Math.max(1, steps);
    const values = losses.map((value) =>
      value === null ? null : positive ? Math.log10(Math.max(value, 1e-8)) : value,
    );
    const known = values.filter((value): value is number => value !== null);
    const top = positive ? Math.max(1, Math.ceil(Math.max(...known))) : Math.max(...known);
    const bottom = positive ? -8 : Math.min(...known);
    const span = top - bottom || 1;
    const PX = (index: number) => pad + (index / total) * (width - pad - 10);
    const PY = (value: number) => 8 + ((top - value) / span) * (height - 26);
    ctx.strokeStyle = COLORS.line;
    ctx.lineWidth = 1;
    const ticks = positive ? [top, Math.round((top + bottom) / 2), bottom] : [top, (top + bottom) / 2, bottom];
    ticks.forEach((tick) => {
      polyline(ctx, [
        [pad, PY(tick)],
        [width - 10, PY(tick)],
      ]);
      text(ctx, positive ? `10${superscript(tick)}` : formatNumber(tick, 2), 4, PY(tick) + 4);
    });
    text(ctx, "итерации →", width - 10, height - 4, { align: "right" });
    ctx.strokeStyle = COLORS.accent;
    ctx.lineWidth = 2;
    const limit = shown ?? values.length;
    polyline(
      ctx,
      values
        .slice(0, limit)
        .map((value, index) => [PX(index), PY(Math.max(bottom, Math.min(top, value ?? top)))] as [number, number]),
    );
  };

  const onSceneClick = (event: MouseEvent<HTMLCanvasElement>) => {
    if (!result) {
      return;
    }
    const { x, y, width, height } = pointerPosition(event);
    const [x0, x1, y0, y1] = result.bounds;
    const worldX = x0 + (x / width) * (x1 - x0);
    const worldY = y1 - (y / height) * (y1 - y0);
    pendingRun.current = true;
    update({ start: [Number(worldX.toFixed(3)), Number(worldY.toFixed(3))] });
  };

  const limit = 2 / k;
  const firstBelow = losses.findIndex((value) => value !== null && value < THRESHOLD);
  const finalLoss = result?.final.f ?? null;
  let status = result ? STATUS[result.status] : null;
  if (result && isLoss) {
    const diverging = rate >= limit || (finalLoss !== null && finite.length > 0 && finalLoss > finite[0]);
    status = diverging
      ? STATUS.diverged
      : firstBelow >= 0 || result.status === "converged"
        ? STATUS.converged
        : STATUS.max_steps;
  }

  const metrics: MetricItem[] = result
    ? [
        { label: "Статус", value: "", chip: status },
        isLoss
          ? { label: "Шагов до L < 10⁻⁴", value: firstBelow >= 0 ? firstBelow : "—" }
          : { label: "Итераций", value: result.iterations },
        {
          label: isLoss ? "Итоговые потери" : "f в конце",
          value:
            finalLoss === null
              ? "—"
              : Math.abs(finalLoss) > 1e5
                ? "> 10⁵"
                : formatNumber(finalLoss, Math.abs(finalLoss) >= 100 ? 1 : 6),
        },
      ]
    : [];

  const formula = isLoss ? (
    <>
      <Tex tex={`L(w_1, w_2) = \\tfrac12\\left(w_1^2 + ${k}\\,w_2^2\\right)`} block />
      <Tex tex="w \leftarrow w - \eta\,\nabla L(w)" block />
    </>
  ) : result ? (
    <>
      <Tex tex={`f(x, y) = ${result.latex}`} block />
      <Tex tex={`\\nabla f = \\left(${result.gradient_latex[0]},\\; ${result.gradient_latex[1]}\\right)`} block />
    </>
  ) : (
    <Tex tex="x \leftarrow x - \eta\,\nabla f(x)" block />
  );

  const scene = (
    <div className="scene-stack">
      <Canvas
        draw={drawScene}
        height={420}
        label="Линии уровня функции и траектория градиентного спуска"
        className="scene-canvas--click"
        onClick={onSceneClick}
      />
      <Canvas draw={drawLoss} height={150} label="Значение функции по итерациям" />
      <Legend
        items={[
          { color: COLORS.warm, label: "траектория параметров" },
          { color: COLORS.accent, label: positive ? "потери (лог. шкала)" : "значение функции" },
          { color: COLORS.ink, label: "старт: щёлкните по полю", kind: "dot" },
        ]}
      />
      {descent.error ? <div className="error">{errorText(descent.error)}</div> : null}
      {!result && !descent.error ? <p className="hint">Считаю траекторию…</p> : null}
    </div>
  );

  const panel = (
    <>
      <div className="field">
        <label htmlFor="gradient-function">Функция</label>
        <select id="gradient-function" className="select" value={mode} onChange={(event) => choose(event.target.value)}>
          <option value={LOSS}>Функция потерь ½(w₁² + k·w₂²)</option>
          {presetList.map((item) => (
            <option key={item.id} value={item.id}>
              {item.title}
            </option>
          ))}
          <option value={CUSTOM}>Своя формула</option>
        </select>
        {preset ? <p className="hint">{preset.note}</p> : null}
      </div>
      {mode === CUSTOM ? (
        <FormulaInput
          label="f(x, y) ="
          value={customText}
          variables="xy"
          onChange={setCustomText}
          onParsed={onParsed}
          placeholder="например, x^2 + 3*y^2"
          hint="Доступны sin, cos, tan, exp, log, sqrt, abs, pi, e. Область: [−3; 3] × [−3; 3]."
        />
      ) : null}
      {isLoss ? (
        <>
          <Slider
            label="Скорость обучения η"
            value={rate}
            min={0.01}
            max={0.4}
            step={0.005}
            display={rate.toFixed(3)}
            onChange={(value) => update({ rate: value })}
          />
          <Slider label="Вытянутость «оврага» k" value={k} min={1} max={20} step={0.5} onChange={(value) => {
            setShown(null);
            setK(value);
          }} />
          <Slider
            label="Число итераций (эпох)"
            value={steps}
            min={5}
            max={150}
            step={1}
            onChange={(value) => update({ steps: value })}
          />
        </>
      ) : (
        <>
          <Slider
            label="Шаг обучения η"
            value={Math.log10(rate)}
            min={-4}
            max={0.5}
            step={0.01}
            display={formatNumber(rate, 4)}
            onChange={(value) => update({ rate: Number((10 ** value).toPrecision(2)) })}
          />
          <Slider
            label="Максимум шагов"
            value={steps}
            min={1}
            max={1000}
            step={1}
            onChange={(value) => update({ steps: value })}
          />
        </>
      )}
      <div className="row">
        <button type="button" className="button button--primary" onClick={runAnimation} disabled={!result}>
          Запустить обучение
        </button>
        {isLoss ? (
          <button type="button" className="button" onClick={() => update({ rate: Number(Math.min(0.4, limit * 1.03).toFixed(3)) })}>
            η на границе
          </button>
        ) : null}
      </div>
      {isLoss ? (
        <p className="hint">
          Спуск устойчив, пока η &lt; 2/k. Сейчас граница: <strong>η &lt; {limit.toFixed(3)}</strong>
          {rate >= limit ? (
            <>
              {" "}
              <Chip tone="bad">η за границей</Chip>
            </>
          ) : null}
        </p>
      ) : null}
      <p className="hint">
        Старт: ({formatNumber(start[0], 3)}; {formatNumber(start[1], 3)}). Щёлкните по полю, чтобы начать из другой
        точки.
      </p>
      {result && !isLoss ? (
        <dl className="facts">
          <dt>Конечная точка</dt>
          <dd>
            ({formatNumber(result.final.x, 4)}; {formatNumber(result.final.y, 4)})
          </dd>
          <dt>|∇f| в конце</dt>
          <dd>{formatNumber(result.final.gradient_norm, 6)}</dd>
        </dl>
      ) : null}
      <p className="hint">Траекторию и сетку значений считает сервер: SymPy строит градиент, NumPy выполняет шаги.</p>
    </>
  );

  return (
    <ModulePage
      path="gradient"
      title="Градиентный спуск: как обучается нейросеть"
      subtitle="Функция потерь показана линиями уровня. На каждом шаге модель сдвигает параметры против градиента. Щёлкните по полю, чтобы выбрать стартовую точку."
      content={content}
      code={code}
      formula={formula}
      scene={scene}
      metrics={metrics}
      panel={panel}
    />
  );
}
