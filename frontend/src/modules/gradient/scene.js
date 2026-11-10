// Сцена модуля «Градиентный спуск»: карта уровней по сетке с сервера и траектория.
import { label, palette, pointer, setupCanvas, viewport } from "../../shared/canvas.js";

const PAD = { left: 44, right: 12, top: 12, bottom: 30 };
const BANDS = 14;

function hexToRgb(hex) {
  const value = parseInt(hex.replace("#", ""), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function mix(a, b, t) {
  return a.map((v, i) => Math.round(v + (b[i] - v) * t));
}

export function createScene(canvas, onPick) {
  const { ctx, width, height, ratio } = setupCanvas(canvas);
  const plot = { x: PAD.left, y: PAD.top, w: width - PAD.left - PAD.right, h: height - PAD.top - PAD.bottom };
  let view = null;
  let field = null;

  canvas.addEventListener("click", (event) => {
    if (!view) return;
    const p = pointer(canvas, event);
    if (p.x < plot.x || p.x > plot.x + plot.w || p.y < plot.y || p.y > plot.y + plot.h) return;
    onPick(view.fromX(p.x), view.fromY(p.y));
  });

  /** Растеризует сетку z в изображение с полосами уровней (билинейная интерполяция). */
  function buildField(grid, logScale) {
    const nx = grid.x.length;
    const ny = grid.y.length;
    const values = new Float64Array(nx * ny);
    let lo = Infinity;
    let hi = -Infinity;
    grid.z.forEach((row, j) =>
      row.forEach((v, i) => {
        const value = v === null ? NaN : v;
        values[j * nx + i] = value;
        if (Number.isFinite(value)) {
          lo = Math.min(lo, value);
          hi = Math.max(hi, value);
        }
      }),
    );
    const transform = logScale ? (v) => Math.log1p(v - lo) : (v) => v;
    const tLo = transform(lo);
    const tHi = transform(hi);
    const c = palette();
    const light = hexToRgb(c.soft || "#f7f9fb");
    const dark = hexToRgb(c.accent || "#1f4e79");
    const line = hexToRgb(c.ink || "#16202b");
    const w = Math.round(plot.w * ratio);
    const h = Math.round(plot.h * ratio);
    const image = ctx.createImageData(w, h);
    const bands = new Int16Array(w * h);
    for (let py = 0; py < h; py += 1) {
      const gy = (1 - py / (h - 1)) * (ny - 1);
      const j = Math.min(Math.floor(gy), ny - 2);
      const fy = gy - j;
      for (let px = 0; px < w; px += 1) {
        const gx = (px / (w - 1)) * (nx - 1);
        const i = Math.min(Math.floor(gx), nx - 2);
        const fx = gx - i;
        const v =
          values[j * nx + i] * (1 - fx) * (1 - fy) +
          values[j * nx + i + 1] * fx * (1 - fy) +
          values[(j + 1) * nx + i] * (1 - fx) * fy +
          values[(j + 1) * nx + i + 1] * fx * fy;
        const k = (py * w + px) * 4;
        if (!Number.isFinite(v) || tHi === tLo) {
          bands[py * w + px] = -1;
          image.data.set([235, 235, 235, 255], k);
          continue;
        }
        const t = Math.min(Math.max((transform(v) - tLo) / (tHi - tLo), 0), 1);
        const band = Math.min(Math.floor(t * BANDS), BANDS - 1);
        bands[py * w + px] = band;
        const color = mix(dark, light, 0.25 + 0.75 * (band / (BANDS - 1)));
        image.data.set([...color, 255], k);
      }
    }
    // Граница полос — линия уровня.
    for (let py = 0; py < h - 1; py += 1) {
      for (let px = 0; px < w - 1; px += 1) {
        const b = bands[py * w + px];
        if (b !== bands[py * w + px + 1] || b !== bands[(py + 1) * w + px]) {
          const k = (py * w + px) * 4;
          image.data.set([...mix(line, light, 0.55), 255], k);
        }
      }
    }
    return image;
  }

  function axes(bounds) {
    const c = palette();
    const [x0, x1, y0, y1] = bounds;
    ctx.strokeStyle = c.lineStrong;
    ctx.strokeRect(plot.x, plot.y, plot.w, plot.h);
    for (let k = 0; k <= 4; k += 1) {
      const x = x0 + ((x1 - x0) * k) / 4;
      const y = y0 + ((y1 - y0) * k) / 4;
      label(ctx, String(+x.toFixed(2)), view.toX(x), plot.y + plot.h + 14, c.muted, { align: "center", size: 12 });
      label(ctx, String(+y.toFixed(2)), plot.x - 6, view.toY(y), c.muted, { align: "right", size: 12 });
    }
  }

  function marker(x, y, color) {
    ctx.beginPath();
    ctx.arc(view.toX(x), view.toY(y), 6, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  /** result — ответ /api/gradient/descent/, visible — сколько точек траектории показать. */
  function draw(result, visible = Infinity, start = null) {
    const c = palette();
    ctx.clearRect(0, 0, width, height);
    if (!result) {
      label(ctx, "Нажмите «Запустить»", width / 2, height / 2, c.muted, { align: "center", size: 15 });
      return;
    }
    view = viewport(result.bounds, plot);
    if (!field || field.result !== result) field = { result, image: buildField(result.grid, result.log_scale) };
    ctx.putImageData(field.image, Math.round(plot.x * ratio), Math.round(plot.y * ratio));
    axes(result.bounds);

    const points = result.path.filter((p) => p.x !== null && p.y !== null).slice(0, visible);
    ctx.save();
    ctx.beginPath();
    ctx.rect(plot.x, plot.y, plot.w, plot.h);
    ctx.clip();
    ctx.strokeStyle = c.warm;
    ctx.lineWidth = 2;
    ctx.beginPath();
    points.forEach((p, i) => {
      if (i === 0) ctx.moveTo(view.toX(p.x), view.toY(p.y));
      else ctx.lineTo(view.toX(p.x), view.toY(p.y));
    });
    ctx.stroke();
    if (points.length < 120) {
      ctx.fillStyle = c.warm;
      for (const p of points) {
        ctx.beginPath();
        ctx.arc(view.toX(p.x), view.toY(p.y), 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (points.length) {
      marker(points[0].x, points[0].y, c.good);
      const last = points[points.length - 1];
      if (points.length > 1) marker(last.x, last.y, c.bad);
    }
    ctx.restore();
    if (start) {
      ctx.strokeStyle = c.good;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(view.toX(start[0]), view.toY(start[1]), 9, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  return { draw };
}
