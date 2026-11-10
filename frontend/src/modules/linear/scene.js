// Сцена модуля «Линейные преобразования»: сетка, базис, образ квадрата, собственные направления.
import { arrow, label, palette, setupCanvas, viewport } from "../../shared/canvas.js";

const RANGE = 4.5;
// Буква «F» в единичном квадрате: несимметрична, поэтому видно отражение.
const LETTER_F = [
  [0.2, 0.1], [0.35, 0.1], [0.35, 0.45], [0.65, 0.45], [0.65, 0.58], [0.35, 0.58],
  [0.35, 0.78], [0.8, 0.78], [0.8, 0.9], [0.2, 0.9],
];

export function createScene(canvas) {
  const { ctx, width, height } = setupCanvas(canvas);
  const aspect = width / height;
  const view = viewport([-RANGE * aspect, RANGE * aspect, -RANGE, RANGE], { x: 0, y: 0, w: width, h: height });
  const P = (x, y) => [view.toX(x), view.toY(y)];

  function line(m, a, b, color, lineWidth) {
    const [x1, y1] = P(m[0] * a[0] + m[1] * a[1], m[2] * a[0] + m[3] * a[1]);
    const [x2, y2] = P(m[0] * b[0] + m[1] * b[1], m[2] * b[0] + m[3] * b[1]);
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  function polygon(m, points, fill, stroke) {
    ctx.beginPath();
    points.forEach(([x, y], i) => {
      const [px, py] = P(m[0] * x + m[1] * y, m[2] * x + m[3] * y);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  /** m — матрица [a, b, c, d] построчно, info — результат analyze(). */
  function draw(m, info) {
    const c = palette();
    ctx.clearRect(0, 0, width, height);
    const identity = [1, 0, 0, 1];
    const span = Math.ceil(RANGE * aspect) + 1;

    for (let k = -span; k <= span; k += 1) {
      line(identity, [k, -span], [k, span], c.line, 1);
      line(identity, [-span, k], [span, k], c.line, 1);
    }
    ctx.globalAlpha = 0.22;
    for (let k = -8; k <= 8; k += 1) {
      line(m, [k, -8], [k, 8], c.accent, 1);
      line(m, [-8, k], [8, k], c.accent, 1);
    }
    ctx.globalAlpha = 1;
    line(identity, [-span, 0], [span, 0], c.muted, 1.2);
    line(identity, [0, -span], [0, span], c.muted, 1.2);

    polygon(identity, [[0, 0], [1, 0], [1, 1], [0, 1]], null, c.muted);
    ctx.globalAlpha = 0.18;
    polygon(m, [[0, 0], [1, 0], [1, 1], [0, 1]], c.violet, null);
    ctx.globalAlpha = 1;
    polygon(m, [[0, 0], [1, 0], [1, 1], [0, 1]], null, c.violet);
    ctx.globalAlpha = 0.85;
    polygon(m, LETTER_F, c.violet, null);
    ctx.globalAlpha = 1;

    if (info.eigenReal) {
      ctx.setLineDash([7, 6]);
      for (const [vx, vy] of info.eigenvectors) {
        line(identity, [-vx * 20, -vy * 20], [vx * 20, vy * 20], c.good, 1.6);
      }
      ctx.setLineDash([]);
    }

    const [ox, oy] = P(0, 0);
    const [ix, iy] = P(m[0], m[2]);
    const [jx, jy] = P(m[1], m[3]);
    arrow(ctx, ox, oy, ix, iy, c.accent, 3);
    arrow(ctx, ox, oy, jx, jy, c.warm, 3);
    label(ctx, "A·î", ix + 8, iy - 10, c.accent, { bold: true });
    label(ctx, "A·ĵ", jx + 8, jy - 10, c.warm, { bold: true });
  }

  return { draw };
}
