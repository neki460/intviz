export function prefersReducedMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}

export function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
}

/** Плавная анимация параметра t от 0 до 1; новая анимация отменяет предыдущую. */
export function createTween() {
  let frame = null;
  const stop = () => {
    if (frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
    }
  };
  const run = (duration, onFrame) => {
    stop();
    if (prefersReducedMotion() || duration <= 0) {
      onFrame(1);
      return;
    }
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      onFrame(easeInOut(t));
      frame = t < 1 ? requestAnimationFrame(tick) : null;
    };
    frame = requestAnimationFrame(tick);
  };
  return { run, stop };
}

/** Повторяющийся таймер, который можно запускать и останавливать. */
export function createTimer(callback, delay) {
  let id = null;
  return {
    start() {
      if (id === null) {
        id = window.setInterval(callback, delay);
      }
    },
    stop() {
      if (id !== null) {
        window.clearInterval(id);
        id = null;
      }
    },
    get running() {
      return id !== null;
    },
  };
}
