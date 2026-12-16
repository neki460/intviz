import { COLORS, dot, polyline, setupCanvas, text } from "../core/canvas.js";
import { $, bindSlider, renderMetrics } from "../core/ui.js";

const examples = {
  hole: { center: 1, fn: (x) => x + 1, result: "Оба предела равны 2" },
  jump: { center: 0, fn: (x) => x < 0 ? -1 : 1, result: "Слева −1, справа 1" },
  pole: { center: 0, fn: (x) => 1 / x, result: "Слева −∞, справа +∞" },
};
const select = $("#example");
const slider = $("#distance");
const format = (n) => n.toLocaleString("ru", { maximumFractionDigits: 4 });
const redraw = setupCanvas($("#visualization"), (ctx, w, h) => {
  const { center, fn } = examples[select.value];
  const distance = 10 ** -Number(slider.value);
  const x = (n) => w / 2 + (n - center) * (w - 60) / 4;
  const y = (n) => h / 2 - n * (h - 44) / 10;
  ctx.strokeStyle = COLORS.lineStrong;
  polyline(ctx, [[22, y(0)], [w - 18, y(0)]]);
  polyline(ctx, [[x(center), 16], [x(center), h - 26]]);
  text(ctx, "x", w - 24, y(0) - 7);
  text(ctx, String(center), x(center) + 6, h - 9);
  ctx.save();
  ctx.beginPath();
  ctx.rect(20, 12, w - 40, h - 35);
  ctx.clip();
  const colors = [COLORS.accent, COLORS.warm];
  [-1, 1].forEach((side, i) => {
    ctx.strokeStyle = colors[i];
    ctx.lineWidth = 2;
    polyline(ctx, Array.from({ length: 160 }, (_, j) => {
      const t = center + side * (0.012 + j * 2 / 160);
      return [x(t), y(fn(t))];
    }));
    ctx.fillStyle = colors[i];
    const value = fn(center + side * distance);
    dot(ctx, x(center + side * distance), Math.max(19, Math.min(h - 31, y(value))), 5);
  });
  if (select.value === "hole") {
    ctx.strokeStyle = COLORS.ink;
    ctx.fillStyle = COLORS.surface;
    dot(ctx, x(center), y(2), 5);
    ctx.stroke();
  }
  ctx.restore();
});
function render() {
  const { center, fn, result } = examples[select.value];
  const distance = 10 ** -Number(slider.value);
  renderMetrics($("#metrics"), [
    { label: "Слева, x = " + format(center - distance), value: format(fn(center - distance)) },
    { label: "Справа, x = " + format(center + distance), value: format(fn(center + distance)) },
    { label: "Односторонние пределы", value: result },
  ]);
  redraw();
}
bindSlider(slider, render, (n) => "Δx = " + format(10 ** -n));
select.addEventListener("change", render);
render();
