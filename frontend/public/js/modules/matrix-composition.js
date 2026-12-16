import { COLORS, polyline, setupCanvas } from "../core/canvas.js";
import { $, bindSlider, renderMetrics } from "../core/ui.js";

const angle = $("#angle");
const shear = $("#shear");
const figure = [[0, 0], [1.5, 0], [1.5, .45], [.55, .45], [.55, 1.2], [0, 1.2], [0, 0]];
const redraw = setupCanvas($("#visualization"), (ctx, w, h) => {
  const a = Number(angle.value) * Math.PI / 180;
  const k = Number(shear.value);
  const rotate = ([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
  const skew = ([x, y]) => [x + k * y, y];
  const scale = Math.min(w, h) / 7.6;
  ctx.strokeStyle = COLORS.lineStrong;
  polyline(ctx, [[10, h/2], [w-10, h/2]]);
  polyline(ctx, [[w/2, 10], [w/2, h-10]]);
  for (const [points, color] of [
    [figure, COLORS.muted],
    [figure.map(skew).map(rotate), COLORS.accent],
    [figure.map(rotate).map(skew), COLORS.warm],
  ]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    polyline(ctx, points.map(([x, y]) => [w/2 + x*scale, h/2 - y*scale]));
  }
});
function render() {
  renderMetrics($("#metrics"), [
    { label: "Серый", value: "Исходная фигура" },
    { label: "Синий · RS", value: "Скос → поворот" },
    { label: "Оранжевый · SR", value: "Поворот → скос" },
  ]);
  redraw();
}
bindSlider(angle, render, (n) => n + "°");
bindSlider(shear, render);
render();
