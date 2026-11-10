// Сцена модуля «Свёртка»: исходник и результат рядом, окно 3×3 под указателем.
import { label, palette, pointer, setupCanvas } from "../../shared/canvas.js";

const SIDE = 320;
const TOP = 70;
const LEFT = [26, 374];

function toCanvas(width, height, pixels) {
  const off = document.createElement("canvas");
  off.width = width;
  off.height = height;
  const octx = off.getContext("2d");
  const image = octx.createImageData(width, height);
  pixels.forEach((v, i) => image.data.set([v, v, v, 255], i * 4));
  octx.putImageData(image, 0, 0);
  return off;
}

export function createScene(canvas, onHover) {
  const { ctx, width, height } = setupCanvas(canvas);
  let data = null;
  let hover = null;

  canvas.addEventListener("mousemove", (event) => {
    if (!data) return;
    const p = pointer(canvas, event);
    const side = LEFT.findIndex((x) => p.x >= x && p.x < x + SIDE);
    if (side < 0 || p.y < TOP || p.y >= TOP + SIDE) {
      if (hover) {
        hover = null;
        draw();
        onHover(null);
      }
      return;
    }
    const col = Math.floor(((p.x - LEFT[side]) / SIDE) * data.width);
    const row = Math.floor(((p.y - TOP) / SIDE) * data.height);
    if (!hover || hover.row !== row || hover.col !== col) {
      hover = { row, col };
      draw();
      onHover(hover);
    }
  });
  canvas.addEventListener("mouseleave", () => {
    hover = null;
    if (data) draw();
    onHover(null);
  });

  function draw() {
    const c = palette();
    ctx.clearRect(0, 0, width, height);
    if (!data) {
      label(ctx, "Загрузка…", width / 2, height / 2, c.muted, { align: "center" });
      return;
    }
    ctx.imageSmoothingEnabled = false;
    [data.sourceImage, data.resultImage].forEach((image, i) => {
      ctx.drawImage(image, LEFT[i], TOP, SIDE, SIDE);
      ctx.strokeStyle = c.lineStrong;
      ctx.strokeRect(LEFT[i] - 0.5, TOP - 0.5, SIDE + 1, SIDE + 1);
    });
    label(ctx, "Исходное f", LEFT[0], TOP - 22, c.ink, { bold: true, size: 14 });
    label(ctx, "Результат g = K * f", LEFT[1], TOP - 22, c.ink, { bold: true, size: 14 });
    label(ctx, "∗", 360, TOP + SIDE / 2, c.muted, { align: "center", size: 26 });
    label(ctx, `${data.width}×${data.height} пикселей, края — зеркальное отражение`, width / 2, TOP + SIDE + 30, c.muted, {
      align: "center",
      size: 13,
    });
    if (hover) {
      const cell = SIDE / data.width;
      ctx.lineWidth = 2;
      ctx.strokeStyle = c.warm;
      ctx.strokeRect(LEFT[0] + (hover.col - 1) * cell, TOP + (hover.row - 1) * cell, cell * 3, cell * 3);
      ctx.strokeRect(LEFT[1] + hover.col * cell, TOP + hover.row * cell, cell, cell);
    }
  }

  function show(result) {
    data = {
      ...result,
      sourceImage: toCanvas(result.width, result.height, result.source),
      resultImage: toCanvas(result.width, result.height, result.result),
    };
    draw();
  }

  draw();
  return { show };
}
