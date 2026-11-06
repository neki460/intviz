import { COLORS, fillBackground, polyline, seededRandom, setupCanvas, text } from "../core/canvas.js";
import { $, bindSlider, renderMetrics } from "../core/ui.js";

const N = 256;
const HALF = N / 2;
const BINS = 64;

function makeSignal(type) {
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
function dft(values) {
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

function reconstruct(re, im, keep) {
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

const state = { type: "voice", harmonics: 6, source: null, keep: new Set(), restored: null };

function analyse(type) {
  const values = makeSignal(type);
  const spectrum = dft(values);
  const magnitude = Array.from({ length: HALF + 1 }, (_, k) => Math.hypot(spectrum.re[k], spectrum.im[k]));
  const order = magnitude.map((_, k) => k).sort((p, q) => magnitude[q] - magnitude[p]);
  return { values, spectrum, magnitude, order };
}

const redrawSignal = setupCanvas($("#fourier-signal"), (ctx, width, height) => {
  fillBackground(ctx, width, height);
  const X = (n) => 8 + (n / (N - 1)) * (width - 16);
  const Y = (value) => height / 2 - value * (height / 2 - 14);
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
  polyline(ctx, Array.from(state.source.values, (value, n) => [X(n), Y(value)]));
  ctx.strokeStyle = COLORS.accent;
  ctx.lineWidth = 2.4;
  polyline(ctx, Array.from(state.restored, (value, n) => [X(n), Y(value)]));
});

const redrawSpectrum = setupCanvas($("#fourier-spectrum"), (ctx, width, height) => {
  fillBackground(ctx, width, height, COLORS.surface);
  const { magnitude } = state.source;
  const peak = Math.max(...magnitude.slice(0, BINS + 1));
  const barWidth = (width - 16) / (BINS + 1);
  for (let k = 0; k <= BINS; k += 1) {
    const barHeight = Math.sqrt(magnitude[k] / peak) * (height - 22);
    ctx.fillStyle = state.keep.has(k) ? COLORS.warm : COLORS.line;
    ctx.fillRect(8 + k * barWidth + 1, height - 14 - barHeight, Math.max(1, barWidth - 2), barHeight);
  }
  text(ctx, "0 Гц", 8, height - 2);
  text(ctx, `частота → ${BINS}`, width - 8, height - 2, { align: "right" });
});

function update() {
  const kept = state.source.order.slice(0, state.harmonics);
  state.keep = new Set(kept);
  state.restored = reconstruct(state.source.spectrum.re, state.source.spectrum.im, kept);
  let residual = 0;
  let energy = 0;
  for (let n = 0; n < N; n += 1) {
    residual += (state.source.values[n] - state.restored[n]) ** 2;
    energy += state.source.values[n] ** 2;
  }
  const error = Math.sqrt(residual / energy) * 100;
  const stored = 3 * state.harmonics;
  renderMetrics($("#metrics"), [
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
  ]);
  redrawSignal();
  redrawSpectrum();
}

$("#fourier-type").addEventListener("change", (event) => {
  state.type = event.target.value;
  state.source = analyse(state.type);
  update();
});

bindSlider($("#fourier-k"), (value) => {
  state.harmonics = value;
  update();
});

state.source = analyse(state.type);
update();
