// Сцена модуля «Рост функций»: кривые в двойном логарифмическом масштабе.
import { label, palette, setupCanvas } from "../../shared/canvas.js";

const PAD = { left: 62, right: 16, top: 16, bottom: 40 };
const Y_MAX_LOG = 30;
const COLORS = { n: "accent", n_log_n: "good", n2: "warm", custom: "violet" };

export function createScene(canvas) {
  const { ctx, width, height } = setupCanvas(canvas);
  const plot = { x: PAD.left, y: PAD.top, w: width - PAD.left - PAD.right, h: height - PAD.top - PAD.bottom };

  function draw(curves, sort) {
    const c = palette();
    ctx.clearRect(0, 0, width, height);
    if (!curves) return;
    const xMaxLog = Math.log10(curves.n_max);
    const toX = (n) => plot.x + (Math.log10(n) / xMaxLog) * plot.w;
    const toY = (logv) => plot.y + plot.h - (Math.min(logv, Y_MAX_LOG) / Y_MAX_LOG) * plot.h;

    ctx.lineWidth = 1;
    for (let k = 0; k <= Y_MAX_LOG; k += 5) {
      ctx.strokeStyle = c.line;
      ctx.beginPath();
      ctx.moveTo(plot.x, toY(k));
      ctx.lineTo(plot.x + plot.w, toY(k));
      ctx.stroke();
      label(ctx, `10^${k}`, plot.x - 8, toY(k), c.muted, { align: "right", size: 12, font: c.mono });
    }
    for (let k = 0; k <= Math.floor(xMaxLog); k += 1) {
      ctx.strokeStyle = c.line;
      ctx.beginPath();
      ctx.moveTo(toX(10 ** k), plot.y);
      ctx.lineTo(toX(10 ** k), plot.y + plot.h);
      ctx.stroke();
      label(ctx, `10^${k}`, toX(10 ** k), plot.y + plot.h + 14, c.muted, { align: "center", size: 12, font: c.mono });
    }
    label(ctx, "n", plot.x + plot.w, plot.y + plot.h + 30, c.muted, { align: "right" });
    label(ctx, "операций", plot.x + 4, plot.y + 8, c.muted, { size: 12 });

    // Уровни времени при 10⁹ оп/с.
    for (const [logOps, text] of [[9, "1 с"], [12.5, "≈ 1 час"], [16.5, "≈ 1 год"]]) {
      ctx.setLineDash([3, 5]);
      ctx.strokeStyle = c.lineStrong;
      ctx.beginPath();
      ctx.moveTo(plot.x, toY(logOps));
      ctx.lineTo(plot.x + plot.w, toY(logOps));
      ctx.stroke();
      ctx.setLineDash([]);
      label(ctx, text, plot.x + plot.w - 4, toY(logOps) - 8, c.muted, { align: "right", size: 12 });
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(plot.x, plot.y, plot.w, plot.h);
    ctx.clip();
    for (const series of curves.series) {
      const logs = series.log10 ?? series.values.map((v) => (v > 0 ? Math.log10(v) : null));
      ctx.strokeStyle = c[COLORS[series.id]];
      ctx.lineWidth = series.id === "custom" ? 2.5 : 2;
      ctx.setLineDash(series.id === "custom" ? [8, 5] : []);
      ctx.beginPath();
      let pen = false;
      curves.n.forEach((n, i) => {
        const v = logs[i];
        if (v === null || !Number.isFinite(v)) {
          pen = false;
          return;
        }
        if (pen) ctx.lineTo(toX(n), toY(v));
        else ctx.moveTo(toX(n), toY(v));
        pen = true;
      });
      ctx.stroke();
    }
    ctx.setLineDash([]);
    if (sort) {
      ctx.fillStyle = c.bad;
      for (const p of sort.points) {
        if (p.n > curves.n_max || p.comparisons <= 0) continue;
        ctx.beginPath();
        ctx.arc(toX(p.n), toY(Math.log10(p.comparisons)), 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    ctx.strokeStyle = c.lineStrong;
    ctx.strokeRect(plot.x, plot.y, plot.w, plot.h);
  }

  return { draw };
}
