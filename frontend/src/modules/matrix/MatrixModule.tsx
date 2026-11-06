import code from "@content/code/matrix.py?raw";
import content from "@content/matrix.md?raw";
import { useRef, useState, type PointerEvent } from "react";

import { Canvas, COLORS, dot, fillBackground, polyline, text } from "../../shared/canvas";
import { Legend, type MetricItem } from "../../shared/controls";
import { ModulePage } from "../../shared/ModulePage";
import { useTween } from "../../shared/motion";
import { NumberInput } from "../../shared/NumberInput";
import { formatNumber, Tex } from "../../shared/Tex";

type Matrix = number[];
type Point = [number, number, number];

const IDENTITY: Matrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

const HOUSE: Point[] = [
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
const EDGES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4],
  [0, 4], [1, 5], [2, 6], [3, 7], [4, 8], [7, 8], [5, 9], [6, 9], [8, 9],
];
const DOOR: Point[] = [
  [-0.18, 0, 0.6],
  [0.18, 0, 0.6],
  [0.18, 0.55, 0.6],
  [-0.18, 0.55, 0.6],
];

function multiply(a: Matrix, b: Matrix): Matrix {
  const result = new Array<number>(16).fill(0);
  for (let i = 0; i < 4; i += 1) {
    for (let j = 0; j < 4; j += 1) {
      for (let k = 0; k < 4; k += 1) {
        result[i * 4 + j] += a[i * 4 + k] * b[k * 4 + j];
      }
    }
  }
  return result;
}

function apply(m: Matrix, [x, y, z]: Point): number[] {
  return [0, 1, 2, 3].map((i) => m[i * 4] * x + m[i * 4 + 1] * y + m[i * 4 + 2] * z + m[i * 4 + 3]);
}

function rotation(axis: "x" | "y" | "z", degrees: number): Matrix {
  const angle = (degrees * Math.PI) / 180;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  if (axis === "x") return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, 0, 0, 0, 1];
  if (axis === "y") return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1];
  return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

const PRESETS: { id: string; title: string; matrix: Matrix }[] = [
  { id: "rx", title: "Поворот X 30°", matrix: rotation("x", 30) },
  { id: "ry", title: "Поворот Y 30°", matrix: rotation("y", 30) },
  { id: "rz", title: "Поворот Z 30°", matrix: rotation("z", 30) },
  { id: "scale", title: "Масштаб ×1.5", matrix: [1.5, 0, 0, 0, 0, 1.5, 0, 0, 0, 0, 1.5, 0, 0, 0, 0, 1] },
  { id: "translate", title: "Сдвиг (1; 0.5; 0)", matrix: [1, 0, 0, 1, 0, 1, 0, 0.5, 0, 0, 1, 0, 0, 0, 0, 1] },
  { id: "shear", title: "Скос", matrix: [1, 0.6, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] },
  { id: "flip", title: "Отражение", matrix: [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] },
  { id: "flat", title: "z = 0 (det 0)", matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1] },
  { id: "perspective", title: "Перспектива", matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0.45, 1] },
];

function determinant3(m: Matrix): number {
  return (
    m[0] * (m[5] * m[10] - m[6] * m[9]) - m[1] * (m[4] * m[10] - m[6] * m[8]) + m[2] * (m[4] * m[9] - m[5] * m[8])
  );
}

export default function MatrixModule() {
  const [matrix, setMatrix] = useState<Matrix>(IDENTITY);
  const [accumulate, setAccumulate] = useState(false);
  const [camera, setCamera] = useState({ yaw: -0.6, pitch: 0.35 });
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);
  const tween = useTween();

  const applyPreset = (target: Matrix, reset = false) => {
    const from = matrix.slice();
    const to = reset || !accumulate ? target.slice() : multiply(target, from);
    tween.run(650, (t) => setMatrix(from.map((value, index) => value + (to[index] - value) * t)));
  };

  const setCell = (index: number, value: number) => {
    tween.stop();
    setMatrix((current) => current.map((item, position) => (position === index ? value : item)));
  };

  const draw = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    fillBackground(ctx, width, height);
    const cy = Math.cos(camera.yaw);
    const sy = Math.sin(camera.yaw);
    const cp = Math.cos(camera.pitch);
    const sp = Math.sin(camera.pitch);
    const focal = Math.min(width, height) * 1.9;
    const distance = 9;
    const project = ([x, y, z]: Point): [number, number] => {
      const x1 = cy * x + sy * z;
      const z1 = -sy * x + cy * z;
      const y2 = cp * y - sp * z1;
      const z2 = sp * y + cp * z1;
      const depth = Math.max(0.5, distance - z2);
      return [width / 2 + (focal * x1) / depth, height * 0.62 - (focal * y2) / depth];
    };
    const segment = (a: Point, b: Point, color: string, lineWidth: number, dash: number[] = []) => {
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
    (
      [
        [[2.8, 0, 0], "x"],
        [[0, 2.6, 0], "y"],
        [[0, 0, 2.8], "z"],
      ] as [Point, string][]
    ).forEach(([point, label]) => {
      segment([0, 0, 0], point, COLORS.muted, 1);
      const [px, py] = project(point);
      text(ctx, label, px + 4, py - 4);
    });
    EDGES.forEach(([a, b]) => segment(HOUSE[a], HOUSE[b], COLORS.muted, 1.2, [4, 4]));

    const transform = (point: Point): Point => {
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
    (
      [
        [[1, 0, 0], COLORS.accent, "e₁′"],
        [[0, 1, 0], COLORS.good, "e₂′"],
        [[0, 0, 1], COLORS.warm, "e₃′"],
      ] as [Point, string, string][]
    ).forEach(([basis, color, label]) => {
      const end = transform(basis);
      segment(origin, end, color, 3);
      const [px, py] = project(end);
      ctx.fillStyle = color;
      dot(ctx, px, py, 4);
      text(ctx, label, px + 6, py - 6, { color, size: 12, weight: 600 });
    });
  };

  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    drag.current = { x: event.clientX, y: event.clientY, ...camera };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const start = drag.current;
    if (!start) {
      return;
    }
    setCamera({
      yaw: start.yaw + (event.clientX - start.x) * 0.01,
      pitch: Math.max(-0.2, Math.min(1.2, start.pitch + (event.clientY - start.y) * 0.01)),
    });
  };
  const onPointerUp = () => {
    drag.current = null;
  };

  const det = determinant3(matrix);
  const perspective =
    Math.abs(matrix[12]) + Math.abs(matrix[13]) + Math.abs(matrix[14]) > 1e-6 || Math.abs(matrix[15] - 1) > 1e-6;
  const metrics: MetricItem[] = [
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
  ];

  const scene = (
    <div className="scene-stack">
      <Canvas
        draw={draw}
        height={440}
        label="3D-модель до и после преобразования матрицей 4×4"
        className="scene-canvas--drag"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      />
      <Legend
        items={[
          { color: COLORS.accent, label: "e₁′ (столбец 1)" },
          { color: COLORS.good, label: "e₂′ (столбец 2)" },
          { color: COLORS.warm, label: "e₃′ (столбец 3)" },
          { color: COLORS.muted, label: "исходная модель", kind: "dash" },
        ]}
      />
      <p className="scene-caption">Потяните поле мышью или пальцем, чтобы повернуть камеру.</p>
    </div>
  );

  const panel = (
    <>
      <div className="field">
        <span className="field__label">Матрица M (оранжевый столбец — сдвиг, нижняя строка — перспектива)</span>
        <div className="matrix-input matrix-input--4">
          {matrix.map((value, index) => (
            <NumberInput
              key={index}
              value={Number(value.toFixed(2))}
              onChange={(next) => setCell(index, next)}
              min={-100}
              max={100}
              ariaLabel={`m${Math.floor(index / 4) + 1}${(index % 4) + 1}`}
              className={index % 4 === 3 && index < 12 ? "cell--translation" : index >= 12 ? "cell--projective" : ""}
            />
          ))}
        </div>
      </div>
      <div>
        <h3>Готовые преобразования</h3>
        <div className="chips">
          {PRESETS.map((preset) => (
            <button key={preset.id} type="button" className="button" onClick={() => applyPreset(preset.matrix)}>
              {preset.title}
            </button>
          ))}
          <button type="button" className="button" onClick={() => applyPreset(IDENTITY, true)}>
            Сброс
          </button>
        </div>
      </div>
      <label className="row" style={{ alignItems: "center", flexWrap: "nowrap" }}>
        <input
          type="checkbox"
          checked={accumulate}
          onChange={(event) => setAccumulate(event.target.checked)}
          style={{ flex: "0 0 auto" }}
        />
        <span>Накапливать преобразования: M ← P · M</span>
      </label>
      <p className="hint">Сцена и расчёт работают в браузере: на каждый кадр умножается 14 вершин.</p>
    </>
  );

  return (
    <ModulePage
      path="matrix"
      title="Матрица 4×4: как 3D-движок двигает модель"
      subtitle="Каждая вершина записывается в однородных координатах (x, y, z, 1) и умножается на матрицу 4×4. Блок 3×3 слева сверху поворачивает и масштабирует, четвёртый столбец сдвигает, нижняя строка отвечает за перспективу."
      content={content}
      code={code}
      formula={
        <>
          <Tex tex="p' = M \cdot (x,\ y,\ z,\ 1)^{\mathsf T}" block />
          <Tex tex="x' = \dfrac{m_{11}x + m_{12}y + m_{13}z + m_{14}}{w}" block />
        </>
      }
      scene={scene}
      metrics={metrics}
      panel={panel}
    />
  );
}
