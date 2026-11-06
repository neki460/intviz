import code from "@content/code/svd.py?raw";
import content from "@content/svd.md?raw";
import { useMemo, useState, type ChangeEvent } from "react";

import { errorText, request } from "../../shared/api";
import { Canvas, COLORS, fillBackground, text } from "../../shared/canvas";
import { Legend, Slider, type MetricItem } from "../../shared/controls";
import { ModulePage } from "../../shared/ModulePage";
import { Tex } from "../../shared/Tex";
import { useRequest } from "../../shared/useRequest";

interface Compression {
  size: number;
  k: number;
  rank: number;
  original: string;
  compressed: string;
  singular_values: number[];
  stored: number;
  total: number;
  ratio: number;
  error: number;
}

const SIZE = 96;
const BARS = 60;

function fingerprint(value: string): string {
  let hash = 5381;
  for (let i = 0; i < value.length; i += 1) {
    hash = (Math.imul(hash, 33) ^ value.charCodeAt(i)) >>> 0;
  }
  return `${value.length}:${hash.toString(36)}`;
}

/** Тестовое изображение рисуется в браузере: так доступны системные шрифты с кириллицей. */
function defaultImage(): string {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return "";
  }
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
function cropFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = SIZE;
      canvas.height = SIZE;
      const ctx = canvas.getContext("2d");
      const side = Math.min(image.width, image.height);
      ctx?.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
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

export default function SvdModule() {
  const fallback = useMemo(defaultImage, []);
  const [image, setImage] = useState<string | null>(null);
  const [k, setK] = useState(8);
  const [uploadError, setUploadError] = useState("");

  const source = image ?? fallback;
  const body = { image: source, k };
  const compression = useRequest<Compression>(source ? `${fingerprint(source)}:${k}` : null, (signal) =>
    request<Compression>("/svd/compress/", body, signal),
  );
  const data = compression.data;

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }
    try {
      setImage(await cropFile(file));
      setUploadError("");
    } catch (error) {
      setUploadError((error as Error).message);
    }
  };

  const drawSpectrum = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    fillBackground(ctx, width, height, COLORS.surface);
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
  };

  const errorPercent = data ? data.error * 100 : 0;
  const metrics: MetricItem[] = data
    ? [
        { label: "Хранится чисел", value: `${data.stored.toLocaleString("ru-RU")} / ${data.total.toLocaleString("ru-RU")}` },
        { label: "Степень сжатия", value: `×${data.ratio.toFixed(1)}` },
        {
          label: "Ошибка ‖A − Aₖ‖",
          value: `${errorPercent.toFixed(1)}%`,
          chip:
            errorPercent < 5
              ? { text: "почти оригинал", tone: "good" }
              : errorPercent < 12
                ? { text: "детали размыты", tone: "warm" }
                : { text: "грубо", tone: "bad" },
        },
      ]
    : [];

  const scene = (
    <div className="scene-stack">
      <div className="image-pair">
        <figure>
          {data ? <img src={data.original} alt="Оригинал в оттенках серого" /> : <div className="scene-canvas" style={{ aspectRatio: 1 }} />}
          <figcaption>Оригинал, ранг {data?.rank ?? "…"}</figcaption>
        </figure>
        <figure>
          {data ? <img src={data.compressed} alt={`Приближение ранга ${data.k}`} /> : <div className="scene-canvas" style={{ aspectRatio: 1 }} />}
          <figcaption>Сжатое, ранг {data?.k ?? k}</figcaption>
        </figure>
      </div>
      <Canvas draw={drawSpectrum} height={130} label="Сингулярные числа" />
      <Legend
        items={[
          { color: COLORS.warm, label: "сохранённые σᵢ", kind: "box" },
          { color: COLORS.lineStrong, label: "отброшенные σᵢ (лог. шкала)", kind: "box" },
        ]}
      />
      {compression.error ? <div className="error">{errorText(compression.error)}</div> : null}
    </div>
  );

  const panel = (
    <>
      <Slider label="Ранг k (число слоёв)" value={k} min={1} max={60} step={1} onChange={setK} />
      <div className="row">
        <label className="upload">
          <input type="file" accept="image/*" onChange={(event) => void onFile(event)} />
          <span className="button">Своё изображение</span>
        </label>
        <button type="button" className="button" onClick={() => setImage(null)} disabled={image === null}>
          Тестовое изображение
        </button>
      </div>
      {uploadError ? <div className="error">{uploadError}</div> : null}
      <p className="hint">
        Браузер вырезает квадрат из центра и уменьшает его до 96×96, сервер раскладывает матрицу через numpy.linalg.svd и
        кеширует разложение: при смене k пересчитывается только сумма слоёв.
      </p>
    </>
  );

  return (
    <ModulePage
      path="svd"
      title="SVD: сжатие изображения матрицей низкого ранга"
      subtitle="Чёрно-белая картинка 96×96 — это матрица яркостей. Сингулярное разложение A = UΣVᵀ раскладывает её на слои по убыванию важности. Оставьте k первых слоёв и сравните результат с оригиналом."
      content={content}
      code={code}
      formula={
        <>
          <Tex tex="A = U\,\Sigma\,V^{\mathsf T}" block />
          <Tex tex="A_k = \sum_{i \le k} \sigma_i\, u_i v_i^{\mathsf T}" block />
        </>
      }
      scene={scene}
      metrics={metrics}
      panel={panel}
    />
  );
}
