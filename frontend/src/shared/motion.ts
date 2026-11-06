import { useCallback, useEffect, useRef } from "react";

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}

export function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
}

/** Плавная анимация параметра t от 0 до 1; новая анимация отменяет предыдущую. */
export function useTween() {
  const frame = useRef<number | null>(null);

  const stop = useCallback(() => {
    if (frame.current !== null) {
      cancelAnimationFrame(frame.current);
      frame.current = null;
    }
  }, []);

  const run = useCallback(
    (duration: number, onFrame: (t: number) => void) => {
      stop();
      if (prefersReducedMotion() || duration <= 0) {
        onFrame(1);
        return;
      }
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / duration);
        onFrame(easeInOut(t));
        frame.current = t < 1 ? requestAnimationFrame(tick) : null;
      };
      frame.current = requestAnimationFrame(tick);
    },
    [stop],
  );

  useEffect(() => stop, [stop]);
  return { run, stop };
}

/** Повторяет callback с интервалом delay; null останавливает таймер. */
export function useInterval(callback: () => void, delay: number | null) {
  const saved = useRef(callback);
  saved.current = callback;

  useEffect(() => {
    if (delay === null) {
      return;
    }
    const id = window.setInterval(() => saved.current(), delay);
    return () => window.clearInterval(id);
  }, [delay]);
}
