import { createLoader, request } from "../core/api.js";
import { escapeHtml, formatNumber } from "../core/format.js";
import { $, bindNumberInput, renderMetrics, renderTex, showError } from "../core/ui.js";

const MAX_SIDE = 256;
const CUSTOM = "custom";

const state = {
  kernels: [],
  samples: [],
  source: null,
  kernelId: "sobel_x",
  kernel: [
    [-1, 0, 1],
    [-2, 0, 2],
    [-1, 0, 1],
  ],
  divisor: 1,
  postprocess: "abs",
  result: null,
};

const kernelSelect = $("#conv-kernel");
const postSelect = $("#conv-post");
const errorElement = $("#conv-error");

function drawImage(canvas, src) {
  const image = new Image();
  image.onload = () => {
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.getContext("2d").drawImage(image, 0, 0);
  };
  image.src = src;
}

function readFile(file) {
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
        canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/png"));
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

const loader = createLoader({
  onData: (data) => {
    state.result = data;
    showError(errorElement, null);
    if (data) {
      drawImage($("#conv-result"), data.image);
    }
    renderInfo();
  },
  onError: (error) => showError(errorElement, error),
});

const weightSetters = [];
const weights = $("#conv-weights");
for (let row = 0; row < 3; row += 1) {
  for (let column = 0; column < 3; column += 1) {
    const input = document.createElement("input");
    input.className = "input";
    input.inputMode = "decimal";
    input.value = String(state.kernel[row][column]);
    input.setAttribute("aria-label", `Вес ${row + 1}, ${column + 1}`);
    weights.append(input);
    weightSetters.push(
      bindNumberInput(input, {
        min: -100,
        max: 100,
        onChange: (value) => {
          state.kernel[row][column] = value;
          state.kernelId = CUSTOM;
          kernelSelect.value = CUSTOM;
          update();
        },
      }),
    );
  }
}

const setDivisor = bindNumberInput($("#conv-divisor"), {
  min: -1000,
  max: 1000,
  onChange: (value) => {
    state.divisor = value;
    update();
  },
});

function kernelTex() {
  const { divisor, kernel } = state;
  const rows = kernel.map((row) => row.map((value) => formatNumber(value).replace(",", "{,}")).join(" & ")).join(" \\\\ ");
  return `K = ${divisor === 1 ? "" : `\\frac{1}{${formatNumber(divisor)}}`}\\begin{pmatrix} ${rows} \\end{pmatrix}`;
}

function renderInfo() {
  const { kernel, divisor, result } = state;
  const weightSum = kernel.flat().reduce((sum, value) => sum + value, 0) / (divisor || 1);
  renderMetrics($("#metrics"), [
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
      value: result ? `${formatNumber(result.raw_min, 1)} … ${formatNumber(result.raw_max, 1)}` : "—",
    },
    { label: "Размер", value: result ? `${result.width}×${result.height}` : "—" },
  ]);
}

function update() {
  const formula = $("#formula");
  formula.innerHTML = '<div data-tex="def"></div><div data-tex="kernel"></div>';
  renderTex(formula.querySelector('[data-tex="def"]'), "(I * K)_{ij} = \\sum_{m,n} I_{i-m,\\,j-n}\\, K_{mn}", true);
  renderTex(formula.querySelector('[data-tex="kernel"]'), kernelTex(), true);
  $("#conv-divisor-error").hidden = state.divisor !== 0;
  const preset = state.kernels.find((item) => item.id === state.kernelId);
  $("#conv-note").textContent = preset ? preset.note : "";
  document.querySelectorAll("#conv-samples .thumb").forEach((thumb) => {
    thumb.classList.toggle("thumb--active", thumb.dataset.sample === state.source?.key);
  });
  renderInfo();

  const { source, kernel, divisor, postprocess } = state;
  const body = source ? { image: source.image, kernel, divisor, postprocess } : null;
  const key = source && divisor !== 0 ? JSON.stringify([source.key, kernel, divisor, postprocess]) : null;
  loader(key, (signal) => request("/convolution/apply/", body, signal));
}

function setSource(source) {
  state.source = source;
  drawImage($("#conv-source"), source.image);
  update();
}

function chooseKernel(id) {
  state.kernelId = id;
  const preset = state.kernels.find((item) => item.id === id);
  if (preset) {
    state.kernel = preset.kernel.map((row) => row.slice());
    state.divisor = preset.divisor;
    state.postprocess = preset.postprocess;
    state.kernel.flat().forEach((value, index) => weightSetters[index](value));
    setDivisor(preset.divisor);
    postSelect.value = preset.postprocess;
  }
  update();
}

kernelSelect.addEventListener("change", () => chooseKernel(kernelSelect.value));
postSelect.addEventListener("change", () => {
  state.postprocess = postSelect.value;
  update();
});

$("#conv-upload").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) {
    return;
  }
  try {
    setSource({ key: `upload-${Date.now()}`, image: await readFile(file) });
    showError($("#conv-upload-error"), null);
  } catch (error) {
    showError($("#conv-upload-error"), error.message);
  }
});

$("#conv-samples").addEventListener("click", (event) => {
  const thumb = event.target.closest("[data-sample]");
  const sample = thumb && state.samples.find((item) => item.id === thumb.dataset.sample);
  if (sample) {
    setSource({ key: sample.id, image: sample.image });
  }
});

async function init() {
  postSelect.value = state.postprocess;
  update();
  try {
    const presets = await request("/convolution/presets/");
    state.kernels = presets.kernels;
    state.samples = presets.samples;
  } catch (error) {
    showError(errorElement, error);
    return;
  }
  kernelSelect.innerHTML =
    state.kernels.map((item) => `<option value="${item.id}">${escapeHtml(item.title)}</option>`).join("") +
    `<option value="${CUSTOM}">Своё ядро</option>`;
  kernelSelect.value = state.kernelId;
  $("#conv-samples").innerHTML = state.samples
    .map(
      (sample) =>
        `<button type="button" class="thumb" data-sample="${sample.id}" title="${escapeHtml(sample.title)}" aria-label="${escapeHtml(sample.title)}"><img src="${sample.image}" alt=""></button>`,
    )
    .join("");
  chooseKernel(state.kernelId);
  if (state.samples[0]) {
    setSource({ key: state.samples[0].id, image: state.samples[0].image });
  }
}

init();
