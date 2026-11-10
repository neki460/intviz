// Рисование на <canvas class="scene-canvas"> с учётом плотности пикселей экрана.
export function css(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

export function palette() {
  return {
    ink: css("--ink"),
    muted: css("--muted"),
    line: css("--line"),
    lineStrong: css("--line-strong"),
    accent: css("--accent"),
    accentSoft: css("--accent-soft"),
    warm: css("--warm"),
    warmSoft: css("--warm-soft"),
    good: css("--good"),
    bad: css("--bad"),
    violet: css("--violet"),
    surface: css("--surface"),
    soft: css("--soft"),
    font: css("--font"),
    mono: css("--mono"),
  };
}

/** Готовит канвас: логический размер — атрибуты width/height, физический — с учётом DPR. */
export function setupCanvas(canvas) {
  const width = Number(canvas.getAttribute("width"));
  const height = Number(canvas.getAttribute("height"));
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  canvas.style.aspectRatio = `${width} / ${height}`;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { ctx, width, height, ratio };
}

/** Координаты указателя в логических пикселях канваса. */
export function pointer(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  const width = Number(canvas.getAttribute("width"));
  const height = Number(canvas.getAttribute("height"));
  return {
    x: ((event.clientX - rect.left) / rect.width) * width,
    y: ((event.clientY - rect.top) / rect.height) * height,
  };
}

/** Линейное отображение мировых координат [x0,x1]×[y0,y1] в прямоугольник канваса. */
export function viewport(bounds, rect) {
  const [x0, x1, y0, y1] = bounds;
  const sx = rect.w / (x1 - x0);
  const sy = rect.h / (y1 - y0);
  return {
    toX: (x) => rect.x + (x - x0) * sx,
    toY: (y) => rect.y + rect.h - (y - y0) * sy,
    fromX: (px) => x0 + (px - rect.x) / sx,
    fromY: (py) => y0 + (rect.y + rect.h - py) / sy,
  };
}

export function arrow(ctx, x1, y1, x2, y2, color, width = 2.5) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const head = 10;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2 - Math.cos(angle) * head * 0.6, y2 - Math.sin(angle) * head * 0.6);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - head * Math.cos(angle - 0.4), y2 - head * Math.sin(angle - 0.4));
  ctx.lineTo(x2 - head * Math.cos(angle + 0.4), y2 - head * Math.sin(angle + 0.4));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function label(ctx, text, x, y, color, { align = "left", base = "middle", size = 13, bold = false, font } = {}) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = base;
  ctx.font = `${bold ? "600 " : ""}${size}px ${font ?? palette().font}`;
  ctx.fillText(text, x, y);
  ctx.restore();
}
