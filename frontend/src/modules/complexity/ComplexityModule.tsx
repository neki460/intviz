import code from "@content/code/complexity.py?raw";
import content from "@content/complexity.md?raw";
import { useCallback, useState } from "react";

import { errorText, request } from "../../shared/api";
import { Canvas, COLORS, fillBackground, polyline, superscript, text } from "../../shared/canvas";
import { Chip, Slider, type Tone } from "../../shared/controls";
import { FormulaInput, type ParsedFormula } from "../../shared/FormulaInput";
import { ModulePage } from "../../shared/ModulePage";
import { Tex } from "../../shared/Tex";
import { useRequest } from "../../shared/useRequest";

interface Curves {
  n: number[];
  series: { id: string; title: string; latex: string; values: (number | null)[]; log10?: (number | null)[] }[];
}

interface SortReport {
  quadratic_limit: number;
  algorithms: { id: string; title: string; complexity: string; points: { n: number; comparisons: number }[] }[];
}

interface GrowthClass {
  label: string;
  example: string;
  color: string;
  lg: (n: number) => number;
}

const CLASSES: GrowthClass[] = [
  { label: "O(1)", example: "поиск ключа в dict", color: COLORS.good, lg: () => 0 },
  { label: "O(log n)", example: "бинарный поиск", color: COLORS.accent, lg: (n) => Math.log10(Math.max(1, Math.log2(n))) },
  { label: "O(n)", example: "линейный поиск в списке", color: COLORS.ink, lg: (n) => Math.log10(n) },
  { label: "O(n log n)", example: "сортировка sorted()", color: COLORS.muted, lg: (n) => Math.log10(n * Math.max(1, Math.log2(n))) },
  { label: "O(n²)", example: "сортировка пузырьком", color: COLORS.warm, lg: (n) => 2 * Math.log10(n) },
  { label: "O(2ⁿ)", example: "перебор всех подмножеств", color: COLORS.bad, lg: (n) => n * Math.LOG10E * Math.LN2 },
];
const CUSTOM_COLOR = COLORS.violet;
const SAMPLES = 240;
const OPERATIONS_PER_SECOND = 9;
const SECONDS_PER_YEAR = 7.499;
const UNIVERSE_YEARS = 10.14;
const TABLE_SIZES = [100, 1000, 2000, 10000];

function formatOperations(lg: number): string {
  if (lg < 6) return Math.round(10 ** lg).toLocaleString("ru-RU");
  if (lg > 1e4) return `10${superscript(Math.round(lg))}`;
  const exponent = Math.floor(lg);
  return `${(10 ** (lg - exponent)).toFixed(1).replace(".", ",")}·10${superscript(exponent)}`;
}

function formatTime(lg: number): string {
  const seconds = lg - OPERATIONS_PER_SECOND;
  if (seconds >= SECONDS_PER_YEAR) {
    const years = seconds - SECONDS_PER_YEAR;
    if (years > UNIVERSE_YEARS) return "дольше возраста Вселенной";
    return years < 4 ? `${Math.round(10 ** years).toLocaleString("ru-RU")} лет` : `${formatOperations(years)} лет`;
  }
  const t = 10 ** seconds;
  if (t < 1e-6) return `${(t * 1e9).toFixed(t * 1e9 < 10 ? 1 : 0)} нс`;
  if (t < 1e-3) return `${(t * 1e6).toFixed(1)} мкс`;
  if (t < 1) return `${(t * 1e3).toFixed(1)} мс`;
  if (t < 60) return `${t.toFixed(1)} с`;
  if (t < 3600) return `${(t / 60).toFixed(1)} мин`;
  if (t < 86400) return `${(t / 3600).toFixed(1)} ч`;
  return `${Math.round(t / 86400)} сут`;
}

function timeTone(lg: number): Tone {
  const seconds = lg - OPERATIONS_PER_SECOND;
  return seconds < 0 ? "good" : seconds < 3.556 ? "warm" : "bad";
}

export default function ComplexityModule() {
  const [lgN, setLgN] = useState(3);
  const [formulaText, setFormulaText] = useState("n^1.5");
  const [formula, setFormula] = useState<ParsedFormula | null>(null);
  const [measurement, setMeasurement] = useState("");
  const onParsed = useCallback((parsed: ParsedFormula | null) => setFormula(parsed), []);

  const n = Math.max(10, Math.round(10 ** lgN));
  const body = formula ? { n_max: n, points: SAMPLES, expression: formula.expression, spacing: "linear" } : null;
  const curves = useRequest<Curves>(
    body ? JSON.stringify(body) : null,
    (signal) => request<Curves>("/complexity/curves/", body, signal),
    120,
  );
  const sorts = useRequest<SortReport>("sorts", (signal) => request<SortReport>("/complexity/sorts/", undefined, signal), 0);
  const customSeries = formula ? curves.data?.series.find((item) => item.id === "custom") : undefined;
  const fresh = curves.data !== null && curves.data.n[curves.data.n.length - 1] === n;
  const customLast = fresh ? (customSeries?.log10?.[customSeries.log10.length - 1] ?? null) : null;

  const draw = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    fillBackground(ctx, width, height);
    const left = 48;
    const right = 86;
    const top = 10;
    const bottom = 24;
    const yMax = Math.max(2 * Math.log10(n) * 1.08, 2);
    const X = (x: number) => left + ((x - 1) / (n - 1)) * (width - left - right);
    const Y = (value: number) => top + (1 - value / yMax) * (height - top - bottom);
    const step = Math.max(1, Math.ceil(yMax / 6));
    ctx.lineWidth = 1;
    for (let k = 0; k <= yMax; k += step) {
      ctx.strokeStyle = COLORS.line;
      polyline(ctx, [
        [left, Y(k)],
        [width - right, Y(k)],
      ]);
      text(ctx, `10${superscript(k)}`, 6, Y(k) + 4);
    }
    [1, Math.round(n / 2), n].forEach((x, index) =>
      text(ctx, x.toLocaleString("ru-RU"), X(x), height - 6, { align: index === 0 ? "left" : index === 1 ? "center" : "right" }),
    );
    const drawCurve = (points: [number, number | null][], color: string, label: string, dashed = false) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      ctx.setLineDash(dashed ? [6, 4] : []);
      ctx.beginPath();
      let last: [number, number] | null = null;
      let started = false;
      for (const [x, value] of points) {
        if (value === null || x > n) continue;
        if (value > yMax) {
          if (started) {
            ctx.lineTo(X(x), Y(yMax));
            last = [X(x), Y(yMax) + 10];
          }
          break;
        }
        if (started) ctx.lineTo(X(x), Y(value));
        else ctx.moveTo(X(x), Y(value));
        started = true;
        last = [X(x), Y(value)];
      }
      ctx.stroke();
      ctx.setLineDash([]);
      if (last) {
        text(ctx, label, Math.min(last[0] + 6, width - right + 6), Math.max(14, Math.min(height - bottom, last[1] + 4)), {
          color,
          weight: 600,
        });
      }
    };
    CLASSES.forEach((growth) =>
      drawCurve(
        Array.from({ length: SAMPLES + 1 }, (_, i) => {
          const x = 1 + ((n - 1) * i) / SAMPLES;
          return [x, growth.lg(x)];
        }),
        growth.color,
        growth.label,
      ),
    );
    if (customSeries?.log10 && curves.data) {
      const xs = curves.data.n;
      drawCurve(
        xs.map((x, index) => [x, customSeries.log10![index]]),
        CUSTOM_COLOR,
        "f(n)",
        true,
      );
    }
  };

  const measure = () => {
    const size = Math.max(10, Math.min(n, 3000));
    const data = Array.from({ length: size }, () => Math.random());
    let started = performance.now();
    const bubble = data.slice();
    for (let i = 0; i < size; i += 1) {
      for (let j = 0; j < size - 1 - i; j += 1) {
        if (bubble[j] > bubble[j + 1]) {
          const swap = bubble[j];
          bubble[j] = bubble[j + 1];
          bubble[j + 1] = swap;
        }
      }
    }
    const bubbleTime = performance.now() - started;
    started = performance.now();
    data.slice().sort((a, b) => a - b);
    const sortTime = performance.now() - started;
    setMeasurement(
      `Замер в вашем браузере, n = ${size.toLocaleString("ru-RU")}${n > 3000 ? " (пузырёк ограничен 3000 элементами)" : ""}: пузырёк ${bubbleTime.toFixed(1)} мс, sort() ${sortTime.toFixed(2)} мс. Разница примерно ×${Math.round(bubbleTime / Math.max(sortTime, 0.01))}.`,
    );
  };

  const rows = CLASSES.map((growth) => ({ ...growth, lgOps: growth.lg(n) }));

  const scene = (
    <div className="scene-stack">
      <Canvas draw={draw} height={360} label="Рост числа операций в зависимости от n" />
      <p className="scene-caption">Ось операций логарифмическая: каждое деление в 10 раз больше предыдущего.</p>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Класс</th>
              <th style={{ textAlign: "left" }}>Пример</th>
              <th>Операций</th>
              <th>Время при 10⁹ оп/с</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label}>
                <td>
                  <span className="legend__mark legend__mark--dot" style={{ color: row.color, marginRight: 6 }} />
                  {row.label}
                </td>
                <td style={{ textAlign: "left" }}>{row.example}</td>
                <td>{formatOperations(row.lgOps)}</td>
                <td>
                  <Chip tone={timeTone(row.lgOps)}>{formatTime(row.lgOps)}</Chip>
                </td>
              </tr>
            ))}
            {customSeries && customLast !== null ? (
              <tr>
                <td>
                  <span className="legend__mark legend__mark--dot" style={{ color: CUSTOM_COLOR, marginRight: 6 }} />
                  f(n)
                </td>
                <td style={{ textAlign: "left" }}>
                  <Tex tex={customSeries.latex} />
                </td>
                <td>{customLast >= 400 ? "> 10³⁰⁸" : formatOperations(customLast)}</td>
                <td>
                  <Chip tone={timeTone(customLast)}>{formatTime(customLast)}</Chip>
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      {curves.error ? <div className="error">{errorText(curves.error)}</div> : null}
      <div>
        <h3 className="hint" style={{ marginTop: 8 }}>
          Число сравнений в сортировках (посчитано на сервере)
        </h3>
        {sorts.error ? <div className="error">{errorText(sorts.error)}</div> : null}
        {sorts.data ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Сортировка</th>
                  {TABLE_SIZES.map((size) => (
                    <th key={size}>n = {size.toLocaleString("ru-RU")}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sorts.data.algorithms.map((algorithm) => (
                  <tr key={algorithm.id}>
                    <td>
                      {algorithm.title}, {algorithm.complexity}
                    </td>
                    {TABLE_SIZES.map((size) => {
                      const point = algorithm.points.find((item) => item.n === size);
                      return <td key={size}>{point ? point.comparisons.toLocaleString("ru-RU") : "—"}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    </div>
  );

  const panel = (
    <>
      <Slider
        label="Размер входа n"
        value={lgN}
        min={1}
        max={7}
        step={0.01}
        display={n.toLocaleString("ru-RU")}
        onChange={setLgN}
      />
      <div className="chips">
        {[
          [1, "n = 10"],
          [3, "n = 1 000"],
          [6, "n = 10⁶"],
        ].map(([value, label]) => (
          <button
            key={label}
            type="button"
            className={`button${lgN === value ? " button--active" : ""}`}
            onClick={() => setLgN(value as number)}
          >
            {label}
          </button>
        ))}
      </div>
      <FormulaInput
        label="Своя функция f(n) ="
        value={formulaText}
        variables="n"
        onChange={setFormulaText}
        onParsed={onParsed}
        placeholder="например, n^2/2 или 10*n"
        hint="Кривая f(n) появится на графике и в таблице. log — натуральный логарифм."
      />
      <button type="button" className="button button--primary" onClick={measure}>
        Замерить на этом компьютере
      </button>
      <p className="hint">{measurement || "Кнопка запускает сортировку пузырьком и встроенную sort() прямо в вашем браузере."}</p>
    </>
  );

  return (
    <ModulePage
      path="complexity"
      title="Асимптотика: почему алгоритм важнее железа"
      subtitle="Сколько операций выполнит алгоритм на n элементах и сколько это займёт на процессоре с 10⁹ операций в секунду. Сдвиньте n и посмотрите, какие алгоритмы перестают быть пригодными."
      content={content}
      code={code}
      formula={
        <>
          <Tex tex="T(n) \approx f(n) / 10^9\ \text{с}" block />
          <Tex tex="f \in \{1,\ \log n,\ n,\ n\log n,\ n^2,\ 2^n\}" block />
        </>
      }
      scene={scene}
      panel={panel}
    />
  );
}
