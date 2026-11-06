import { useCallback, useEffect, useRef, type CanvasHTMLAttributes } from "react";

/** Цвета сцен совпадают с токенами из styles.css. */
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
} as const;

export const FONT = '"Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif';
export const MONO = 'ui-monospace, "SFMono-Regular", Consolas, "Liberation Mono", monospace';

export type Draw = (ctx: CanvasRenderingContext2D, width: number, height: number) => void;

interface CanvasProps extends Omit<CanvasHTMLAttributes<HTMLCanvasElement>, "height"> {
  draw: Draw;
  height: number;
  label: string;
}

/** Холст с учётом плотности пикселей: перерисовывается после каждого рендера и при изменении размера. */
export function Canvas({ draw, height, label, className = "", style, ...rest }: CanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef(draw);
  drawRef.current = draw;

  const paint = useCallback(() => {
    const canvas = ref.current;
    if (!canvas) {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.round(rect.width * ratio));
    const pixelHeight = Math.max(1, Math.round(rect.height * ratio));
    if (canvas.width !== width || canvas.height !== pixelHeight) {
      canvas.width = width;
      canvas.height = pixelHeight;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
    drawRef.current(ctx, rect.width, rect.height);
  }, []);

  useEffect(() => {
    paint();
  });

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(() => paint());
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [paint]);

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={label}
      className={`scene-canvas ${className}`.trim()}
      style={{ height, ...style }}
      {...rest}
    />
  );
}

/** Координаты указателя относительно холста в CSS-пикселях. */
export function pointerPosition(event: { clientX: number; clientY: number; currentTarget: Element }) {
  const rect = event.currentTarget.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top, width: rect.width, height: rect.height };
}

export function fillBackground(ctx: CanvasRenderingContext2D, width: number, height: number, color: string = COLORS.soft) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, width, height);
}

export function polyline(ctx: CanvasRenderingContext2D, points: [number, number][]) {
  ctx.beginPath();
  points.forEach(([x, y], index) => (index ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}

export function dot(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

export function arrow(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, head = 10) {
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

export function text(
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  options: { color?: string; size?: number; weight?: number; mono?: boolean; align?: CanvasTextAlign; baseline?: CanvasTextBaseline } = {},
) {
  const { color = COLORS.muted, size = 11, weight = 400, mono = true, align = "left", baseline = "alphabetic" } = options;
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${mono ? MONO : FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(value, x, y);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
}

const SUPERSCRIPT = "⁰¹²³⁴⁵⁶⁷⁸⁹";

export function superscript(value: number | string): string {
  return String(value)
    .replace(/\d/g, (digit) => SUPERSCRIPT[Number(digit)])
    .replace("-", "⁻");
}

/** Детерминированный генератор псевдослучайных чисел (линейный конгруэнтный). */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
