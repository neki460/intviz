import code from "@content/code/convolution.py?raw";
import content from "@content/convolution.md?raw";
import { useEffect, useRef, useState, type ChangeEvent } from "react";

import { errorText, request } from "../../shared/api";
import type { MetricItem } from "../../shared/controls";
import { ModulePage } from "../../shared/ModulePage";
import { NumberInput } from "../../shared/NumberInput";
import { formatNumber, Tex } from "../../shared/Tex";
import { useRequest } from "../../shared/useRequest";

type Postprocess = "clip" | "abs" | "normalize";

interface KernelPreset {
  id: string;
  title: string;
  kernel: number[][];
  divisor: number;
  postprocess: Postprocess;
  note: string;
}

interface Sample {
  id: string;
  title: string;
  image: string;
}

interface Result {
  image: string;
  width: number;
  height: number;
  raw_min: number;
  raw_max: number;
}

const MAX_SIDE = 256;
const CUSTOM = "custom";

const POSTPROCESS: { id: Postprocess; title: string }[] = [
  { id: "clip", title: "Обрезать до 0–255" },
  { id: "abs", title: "Модуль, затем обрезать" },
  { id: "normalize", title: "Растянуть на 0–255" },
];

function CanvasImage({ src, label }: { src: string | null; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !src) {
      return;
    }
    const image = new Image();
    image.onload = () => {
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      canvas.getContext("2d")?.drawImage(image, 0, 0);
    };
    image.src = src;
  }, [src]);
  return <canvas ref={ref} width={MAX_SIDE} height={MAX_SIDE} role="img" aria-label={label} />;
}

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Не удалось прочитать файл."));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error("Файл не похож на изображение."));
      image.onload = () => {
        const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/png"));
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function ConvolutionModule() {
  const presets = useRequest<{ kernels: KernelPreset[]; samples: Sample[] }>("presets", (signal) =>
    request("/convolution/presets/", undefined, signal),
  );
  const kernels = presets.data?.kernels ?? [];
  const samples = presets.data?.samples ?? [];

  const [source, setSource] = useState<{ key: string; image: string } | null>(null);
  const [kernelId, setKernelId] = useState("sobel_x");
  const [kernel, setKernel] = useState<number[][]>([[-1, 0, 1], [-2, 0, 2], [-1, 0, 1]]);
  const [divisor, setDivisor] = useState(1);
  const [postprocess, setPostprocess] = useState<Postprocess>("abs");
  const [uploadError, setUploadError] = useState<string | null>(null);

  const image = source ?? (samples[0] ? { key: samples[0].id, image: samples[0].image } : null);

  const chooseKernel = (id: string) => {
    setKernelId(id);
    const preset = kernels.find((item) => item.id === id);
    if (preset) {
      setKernel(preset.kernel);
      setDivisor(preset.divisor);
      setPostprocess(preset.postprocess);
    }
  };

  const setWeight = (row: number, column: number, value: number) => {
    setKernelId(CUSTOM);
    setKernel((current) => current.map((line, r) => line.map((cell, c) => (r === row && c === column ? value : cell))));
  };

  const onUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }
    try {
      setSource({ key: `upload-${Date.now()}`, image: await readFile(file) });
      setUploadError(null);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "Не удалось загрузить файл.");
    }
  };

  const key = image && divisor !== 0 ? JSON.stringify([image.key, kernel, divisor, postprocess]) : null;
  const result = useRequest<Result>(key, (signal) =>
    request<Result>("/convolution/apply/", { image: image?.image, kernel, divisor, postprocess }, signal),
  );

  const preset = kernels.find((item) => item.id === kernelId);
  const kernelTex = `${divisor === 1 ? "" : `\\frac{1}{${formatNumber(divisor)}}`}\\begin{pmatrix} ${kernel
    .map((row) => row.map((value) => formatNumber(value).replace(",", "{,}")).join(" & "))
    .join(" \\\\ ")} \\end{pmatrix}`;

  const scene = (
    <>
      <div className="canvas-pair">
        <figure>
          <CanvasImage src={image?.image ?? null} label="Исходное изображение" />
          <figcaption>Исходное изображение (оттенки серого)</figcaption>
        </figure>
        <figure>
          <CanvasImage src={result.data?.image ?? null} label="Результат свёртки" />
          <figcaption>
            Результат свёртки
          </figcaption>
        </figure>
      </div>
      {result.error ? <div className="error">{errorText(result.error)}</div> : null}
      {presets.error ? <div className="error">{errorText(presets.error)}</div> : null}
    </>
  );

  const panel = (
    <>
      <div>
        <h3>Изображение</h3>
        <div className="thumbs">
          {samples.map((sample) => (
            <button
              key={sample.id}
              type="button"
              className={`thumb${image?.key === sample.id ? " thumb--active" : ""}`}
              title={sample.title}
              aria-label={sample.title}
              onClick={() => setSource({ key: sample.id, image: sample.image })}
            >
              <img src={sample.image} alt="" />
            </button>
          ))}
        </div>
        <div className="field" style={{ marginTop: 8 }}>
          <label className="upload">
            <input type="file" accept="image/*" onChange={onUpload} />
            <span className="button">Загрузить своё изображение</span>
          </label>
          <p className="hint">Изображение переводится в оттенки серого и уменьшается до 256 пикселей.</p>
          {uploadError && <div className="error">{uploadError}</div>}
        </div>
      </div>
      <div className="field">
        <label htmlFor="convolution-kernel">Ядро</label>
        <select
          id="convolution-kernel"
          className="select"
          value={kernelId}
          onChange={(event) => chooseKernel(event.target.value)}
        >
          {kernels.map((item) => (
            <option key={item.id} value={item.id}>
              {item.title}
            </option>
          ))}
          <option value={CUSTOM}>Своё ядро</option>
        </select>
        {preset && <p className="hint">{preset.note}</p>}
      </div>
      <div>
        <h3>Веса ядра 3×3</h3>
        <div className="matrix-input matrix-input--3">
          {kernel.map((row, r) =>
            row.map((value, c) => (
              <NumberInput
                key={`${r}-${c}`}
                ariaLabel={`Вес ${r + 1}, ${c + 1}`}
                value={value}
                onChange={(next) => setWeight(r, c, next)}
                min={-100}
                max={100}
              />
            )),
          )}
        </div>
      </div>
      <NumberInput label="Делитель" value={divisor} onChange={setDivisor} min={-1000} max={1000} />
      <div className="row">
        <div className="field">
          <label htmlFor="convolution-post">Обработка</label>
          <select
            id="convolution-post"
            className="select"
            value={postprocess}
            onChange={(event) => setPostprocess(event.target.value as Postprocess)}
          >
            {POSTPROCESS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </select>
        </div>
      </div>
      {divisor === 0 && <div className="error">Делитель не может быть нулём.</div>}
      <p className="hint">Свёртку выполняет сервер: scipy.ndimage.convolve с отражением на краях.</p>
    </>
  );

  const weightSum = kernel.flat().reduce((sum, value) => sum + value, 0) / (divisor || 1);
  const metrics: MetricItem[] = [
    {
      label: "Сумма весов / делитель",
      value: formatNumber(weightSum, 3),
      chip:
        Math.abs(weightSum - 1) < 1e-9
          ? { text: "яркость сохраняется", tone: "good" }
          : Math.abs(weightSum) < 1e-9
            ? { text: "выделяет границы", tone: "neutral" }
            : { text: "меняет яркость", tone: "warm" },
    },
    {
      label: "Значения до обработки",
      value: result.data ? `${formatNumber(result.data.raw_min, 1)} … ${formatNumber(result.data.raw_max, 1)}` : "—",
    },
    { label: "Размер", value: result.data ? `${result.data.width}×${result.data.height}` : "—" },
  ];

  return (
    <ModulePage
      path="convolution"
      title="Свёртка: как работают фильтры и свёрточные нейросети"
      subtitle="Ядро 3×3 проходит по каждому пикселю и считает взвешенную сумму соседей. Девять чисел решают, будет картинка размыта, станет резче или превратится в контуры."
      content={content}
      code={code}
      formula={
        <>
          <Tex tex="(I * K)_{ij} = \sum_{m,n} I_{i-m,\,j-n}\, K_{mn}" block />
          <Tex tex={`K = ${kernelTex}`} block />
        </>
      }
      scene={scene}
      metrics={metrics}
      panel={panel}
    />
  );
}
