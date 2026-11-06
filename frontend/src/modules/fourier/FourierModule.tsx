import code from "@content/code/fourier.py?raw";
import content from "@content/fourier.md?raw";
import { useMemo, useState } from "react";

import { Canvas, COLORS, fillBackground, polyline, seededRandom, text } from "../../shared/canvas";
import { Legend, Slider, type MetricItem } from "../../shared/controls";
import { ModulePage } from "../../shared/ModulePage";
import { Tex } from "../../shared/Tex";

const N = 256;
const HALF = N / 2;
const BINS = 64;

type SignalType = "voice" | "square" | "saw";

const SIGNALS: Record<SignalType, string> = {
  voice: "Аудиофрагмент (смесь тонов и шум)",
  square: "Меандр (цифровой сигнал)",
  saw: "Пила (синтезатор)",
};

function makeSignal(type: SignalType): Float64Array {
  const random = seededRandom(7);
  const values = new Float64Array(N);
  for (let n = 0; n < N; n += 1) {
    const t = n / N;
    if (type === "square") {
      values[n] = Math.sin(2 * Math.PI * 3 * t) >= 0 ? 0.8 : -0.8;
    } else if (type === "saw") {
      values[n] = 0.9 * (2 * ((3 * t) % 1) - 1);
    } else {
      values[n] =
        0.6 * Math.sin(2 * Math.PI * 5 * t) +
        0.3 * Math.sin(2 * Math.PI * 12 * t + 1) +
        0.15 * Math.sin(2 * Math.PI * 31 * t) +
        (random() - 0.5) * 0.16;
    }
  }
  return values;
}

/** Дискретное преобразование Фурье вещественного сигнала: частоты 0…N/2. */
function dft(values: Float64Array) {
  const re = new Float64Array(HALF + 1);
  const im = new Float64Array(HALF + 1);
  for (let k = 0; k <= HALF; k += 1) {
    let a = 0;
    let b = 0;
    for (let n = 0; n < N; n += 1) {
      const phase = (2 * Math.PI * k * n) / N;
      a += values[n] * Math.cos(phase);
      b -= values[n] * Math.sin(phase);
    }
    re[k] = a;
    im[k] = b;
  }
  return { re, im };
}

function reconstruct(re: Float64Array, im: Float64Array, keep: number[]): Float64Array {
  const result = new Float64Array(N);
  for (let n = 0; n < N; n += 1) {
    let sum = 0;
    for (const k of keep) {
      const phase = (2 * Math.PI * k * n) / N;
      const term = re[k] * Math.cos(phase) - im[k] * Math.sin(phase);
      sum += k === 0 || k === HALF ? term : 2 * term;
    }
    result[n] = sum / N;
  }
  return result;
}

export default function FourierModule() {
  const [type, setType] = useState<SignalType>("voice");
  const [harmonics, setHarmonics] = useState(6);

  const source = useMemo(() => {
    const values = makeSignal(type);
    const spectrum = dft(values);
    const magnitude = Array.from({ length: HALF + 1 }, (_, k) => Math.hypot(spectrum.re[k], spectrum.im[k]));
    const order = magnitude.map((_, k) => k).sort((p, q) => magnitude[q] - magnitude[p]);
    return { values, spectrum, magnitude, order };
  }, [type]);

  const { keep, restored, error } = useMemo(() => {
    const kept = source.order.slice(0, harmonics);
    const approximation = reconstruct(source.spectrum.re, source.spectrum.im, kept);
    let residual = 0;
    let energy = 0;
    for (let n = 0; n < N; n += 1) {
      residual += (source.values[n] - approximation[n]) ** 2;
      energy += source.values[n] ** 2;
    }
    return { keep: new Set(kept), restored: approximation, error: Math.sqrt(residual / energy) * 100 };
  }, [source, harmonics]);

  const drawSignal = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    fillBackground(ctx, width, height);
    const X = (n: number) => 8 + (n / (N - 1)) * (width - 16);
    const Y = (value: number) => height / 2 - value * (height / 2 - 14);
    ctx.strokeStyle = COLORS.line;
    ctx.lineWidth = 1;
    [-1, 0, 1].forEach((value) =>
      polyline(ctx, [
        [8, Y(value)],
        [width - 8, Y(value)],
      ]),
    );
    ctx.strokeStyle = COLORS.muted;
    ctx.lineWidth = 1.2;
    polyline(ctx, Array.from(source.values, (value, n) => [X(n), Y(value)] as [number, number]));
    ctx.strokeStyle = COLORS.accent;
    ctx.lineWidth = 2.4;
    polyline(ctx, Array.from(restored, (value, n) => [X(n), Y(value)] as [number, number]));
  };

  const drawSpectrum = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    fillBackground(ctx, width, height, COLORS.surface);
    const peak = Math.max(...source.magnitude.slice(0, BINS + 1));
    const barWidth = (width - 16) / (BINS + 1);
    for (let k = 0; k <= BINS; k += 1) {
      const barHeight = Math.sqrt(source.magnitude[k] / peak) * (height - 22);
      ctx.fillStyle = keep.has(k) ? COLORS.warm : COLORS.line;
      ctx.fillRect(8 + k * barWidth + 1, height - 14 - barHeight, Math.max(1, barWidth - 2), barHeight);
    }
    text(ctx, "0 Гц", 8, height - 2);
    text(ctx, `частота → ${BINS}`, width - 8, height - 2, { align: "right" });
  };

  const stored = 3 * harmonics;
  const metrics: MetricItem[] = [
    { label: "Хранится чисел", value: `${stored} / ${N}` },
    { label: "Степень сжатия", value: `×${(N / stored).toFixed(1)}` },
    {
      label: "Ошибка (RMSE)",
      value: `${error.toFixed(1)}%`,
      chip:
        error < 5
          ? { text: "на слух незаметно", tone: "good" }
          : error < 20
            ? { text: "заметно", tone: "warm" }
            : { text: "искажено", tone: "bad" },
    },
  ];

  const scene = (
    <div className="scene-stack">
      <Canvas draw={drawSignal} height={320} label="Исходный и восстановленный сигнал" />
      <Canvas draw={drawSpectrum} height={130} label="Спектр сигнала" />
      <Legend
        items={[
          { color: COLORS.muted, label: "исходный сигнал" },
          { color: COLORS.accent, label: "восстановленный" },
          { color: COLORS.warm, label: "сохранённые частоты", kind: "box" },
        ]}
      />
    </div>
  );

  const panel = (
    <>
      <div className="field">
        <label htmlFor="fourier-signal">Сигнал</label>
        <select
          id="fourier-signal"
          className="select"
          value={type}
          onChange={(event) => setType(event.target.value as SignalType)}
        >
          {Object.entries(SIGNALS).map(([id, title]) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
      </div>
      <Slider label="Сохранить гармоник K" value={harmonics} min={1} max={60} step={1} onChange={setHarmonics} />
      <p className="hint">Отсчётов N = {N}. Каждая гармоника хранит 3 числа: номер частоты, Re и Im.</p>
      <p className="hint">Спектр считается прямо в браузере: N = 256 отсчётов обрабатываются за миллисекунды.</p>
    </>
  );

  return (
    <ModulePage
      path="fourier"
      title="Преобразование Фурье: почему MP3 весит мало"
      subtitle="Сигнал раскладывается на синусоиды. Сохраняем только K самых сильных и восстанавливаем по ним исходный сигнал. Так работают MP3, JPEG и сжатие видео."
      content={content}
      code={code}
      formula={
        <>
          <Tex tex="X[f] = \sum_{n=0}^{N-1} x[n]\, e^{-2\pi i f n / N}" block />
          <Tex tex="\hat x = \mathrm{IDFT}\bigl(\text{top-}K(X)\bigr)" block />
        </>
      }
      scene={scene}
      metrics={metrics}
      panel={panel}
    />
  );
}
