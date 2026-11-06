/** Цвета сцен совпадают с токенами из css/styles.css. */
export const COLORS = {
  ink: "#16202b",
  muted: "#5a6574",
  line: "#dbe1e8",
  lineStrong: "#c3ccd6",
  surface: "#ffffff",
  soft: "#f7f9fb",
  accent: "#1f4e79",
  accentSoft: "#e5edf5",
  warm: "#c25416",
  good: "#2b7a4b",
  bad: "#b3261e",
  violet: "#6a4c93",
};

export const FONT = '"Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif';
export const MONO = 'ui-monospace, "SFMono-Regular", Consolas, "Liberation Mono", monospace';

/**
 * Подключает холст: учитывает плотность пикселей, перерисовывает при изменении размера.
 * Возвращает функцию redraw(), которая планирует перерисовку на ближайший кадр.
 */
export function setupCanvas(canvas, draw) {
  let frame = null;
  const paint = () => {
    frame = null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return;
    }
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(rect.width * ratio);
    const height = Math.round(rect.height * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
    draw(ctx, rect.width, rect.height);
  };
  const redraw = () => {
    if (frame === null) {
      frame = requestAnimationFrame(paint);
    }
  };
  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(redraw).observe(canvas);
  }
  redraw();
  return redraw;
}

/** Координаты указателя относительно элемента в CSS-пикселях. */
export function pointerPosition(event, element = event.currentTarget) {
  const rect = element.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top, width: rect.width, height: rect.height };
}

export function fillBackground(ctx, width, height, color = COLORS.soft) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, width, height);
}

export function polyline(ctx, points) {
  ctx.beginPath();
  points.forEach(([x, y], index) => (index ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}

export function dot(ctx, x, y, radius) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

export function arrow(ctx, x0, y0, x1, y1, head = 10) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  const angle = Math.atan2(y1 - y0, x1 - x0);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - head * Math.cos(angle - 0.4), y1 - head * Math.sin(angle - 0.4));
  ctx.lineTo(x1 - head * Math.cos(angle + 0.4), y1 - head * Math.sin(angle + 0.4));
  ctx.closePath();
  ctx.fill();
}

export function text(ctx, value, x, y, options = {}) {
  const { color = COLORS.muted, size = 11, weight = 400, mono = true, align = "left", baseline = "alphabetic" } = options;
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${mono ? MONO : FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(value, x, y);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
}

/** Детерминированный генератор псевдослучайных чисел (линейный конгруэнтный). */
export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
