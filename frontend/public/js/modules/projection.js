import { arrow, COLORS, polyline, setupCanvas } from "../core/canvas.js";
import { $, bindSlider, renderMetrics } from "../core/ui.js";

const angle = $("#angle");
const length = $("#length");
function components() {
  const a = Number(angle.value) * Math.PI / 180;
  const lengthValue = Number(length.value);
  return [lengthValue * Math.cos(a), lengthValue * Math.sin(a)];
}
const redraw = setupCanvas($("#visualization"), (ctx, w, h) => {
  const [u, v] = components();
  const scale = Math.min(w, h) / 8;
  const x = w / 2;
  const y = h / 2;
  ctx.strokeStyle = COLORS.lineStrong;
  polyline(ctx, [[12,y],[w-12,y]]);
  ctx.lineWidth = 2.5;
  for (const [x0, y0, x1, y1, color] of [
    [x,y,x+u*scale,y-v*scale,COLORS.ink],
    [x,y,x+u*scale,y,COLORS.accent],
    [x+u*scale,y,x+u*scale,y-v*scale,COLORS.warm],
  ]) {
    if (Math.hypot(x1-x0,y1-y0) < .5) continue;
    ctx.strokeStyle = ctx.fillStyle = color;
    arrow(ctx,x0,y0,x1,y1);
  }
});
function render() {
  const [u,v] = components();
  const format = (n) => (Math.round(n*100)/100 || 0).toLocaleString("ru");
  renderMetrics($("#metrics"), [
    { label: "Синий · вдоль оси", value: format(u) },
    { label: "Оранжевый · поперёк оси", value: format(v) },
  ]);
  redraw();
}
bindSlider(angle, render, (n) => n + "°");
bindSlider(length, render);
render();
