import { createLoader, request } from "../core/api.js";
import { COLORS, fillBackground, setupCanvas, text } from "../core/canvas.js";
import { $, bindSlider, renderMetrics, showError } from "../core/ui.js";

const SIZE = 96;
const BARS = 60;

/** Тестовое изображение рисуется в браузере: так доступны системные шрифты с кириллицей. */
function defaultImage() {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createLinearGradient(0, 0, SIZE, SIZE);
  gradient.addColorStop(0, "#f4f4f4");
  gradient.addColorStop(1, "#3a3a3a");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.fillStyle = "#111";
  ctx.beginPath();
  ctx.arc(28, 30, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#e8e8e8";
  ctx.fillRect(54, 13, 30, 30);
  ctx.strokeStyle = "#111";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(54, 43);
  ctx.lineTo(84, 13);
  ctx.stroke();
  for (let i = 0; i < 6; i += 1) {
    ctx.fillStyle = i % 2 ? "#222" : "#eee";
    ctx.fillRect(9 + i * 13, 54, 13, 12);
  }
  ctx.fillStyle = "#000";
  ctx.font = "bold 18px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("ИнтВиз", SIZE / 2, 88);
  return canvas.toDataURL("image/png");
}

/** Квадрат из центра загруженного файла, уменьшенный до 96×96: на сервер уходит несколько килобайт. */
function cropFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = SIZE;
      canvas.height = SIZE;
      const side = Math.min(image.width, image.height);
      canvas.getContext("2d").drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/png"));
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Не удалось открыть файл как изображение."));
    };
    image.src = url;
  });
}

function fingerprint(value) {
  let hash = 5381;
  for (let i = 0; i < value.length; i += 1) {
    hash = (Math.imul(hash, 33) ^ value.charCodeAt(i)) >>> 0;
  }
  return `${value.length}:${hash.toString(36)}`;
}

const fallback = defaultImage();
const state = { image: null, k: 8, data: null };

const redraw = setupCanvas($("#svd-spectrum"), (ctx, width, height) => {
  fillBackground(ctx, width, height, COLORS.surface);
  const { data } = state;
  if (!data) {
    return;
  }
  const values = data.singular_values;
  const top = Math.log10(Math.max(values[0], 1e-9));
  const bottom = top - 4;
  const barWidth = (width - 20) / BARS;
  for (let i = 0; i < BARS; i += 1) {
    const value = Math.log10(Math.max(values[i] ?? 0, 1e-12));
    const barHeight = Math.max(1, ((Math.max(value, bottom) - bottom) / (top - bottom)) * (height - 22));
    ctx.fillStyle = i < data.k ? COLORS.warm : COLORS.line;
    ctx.fillRect(10 + i * barWidth + 1, height - 14 - barHeight, Math.max(1, barWidth - 2), barHeight);
  }
  text(ctx, "σ₁ … σ₆₀", 10, height - 2);
  text(ctx, "лог. шкала, 4 порядка", width - 10, height - 2, { align: "right" });
});

function render() {
  const { data } = state;
  $("#svd-reset").disabled = state.image === null;
  if (data) {
    const original = $("#svd-original");
    const compressed = $("#svd-compressed");
    original.src = data.original;
    compressed.src = data.compressed;
    compressed.alt = `Приближение ранга ${data.k}`;
    original.hidden = false;
    compressed.hidden = false;
    $("#svd-original-caption").textContent = `Оригинал, ранг ${data.rank}`;
    $("#svd-compressed-caption").textContent = `Сжатое, ранг ${data.k}`;
    const error = data.error * 100;
    renderMetrics($("#metrics"), [
      { label: "Хранится чисел", value: `${data.stored.toLocaleString("ru-RU")} / ${data.total.toLocaleString("ru-RU")}` },
      { label: "Степень сжатия", value: `×${data.ratio.toFixed(1)}` },
      {
        label: "Ошибка ‖A − Aₖ‖",
        value: `${error.toFixed(1)}%`,
        chip:
          error < 5
            ? { text: "почти оригинал", tone: "good" }
            : error < 12
              ? { text: "детали размыты", tone: "warm" }
              : { text: "грубо", tone: "bad" },
      },
    ]);
  }
  redraw();
}

const loader = createLoader({
  onData: (data) => {
    state.data = data;
    showError($("#svd-error"), null);
    render();
  },
  onError: (error) => showError($("#svd-error"), error),
});

function load() {
  const source = state.image ?? fallback;
  const body = { image: source, k: state.k };
  loader(`${fingerprint(source)}:${state.k}`, (signal) => request("/svd/compress/", body, signal));
  render();
}

bindSlider($("#svd-k"), (value) => {
  state.k = value;
  load();
});

$("#svd-upload").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) {
    return;
  }
  try {
    state.image = await cropFile(file);
    showError($("#svd-upload-error"), null);
    load();
  } catch (error) {
    showError($("#svd-upload-error"), error.message);
  }
});

$("#svd-reset").addEventListener("click", () => {
  state.image = null;
  load();
});

load();
