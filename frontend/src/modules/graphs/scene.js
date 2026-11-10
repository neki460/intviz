// Сцена модуля «Графы»: вершины, веса рёбер, состояние алгоритма на выбранном шаге.
import { label, palette, setupCanvas } from "../../shared/canvas.js";

const R = 22;
const key = (a, b) => [a, b].sort().join("|");

export function createScene(canvas) {
  const { ctx, width, height } = setupCanvas(canvas);

  /** state: {current, visited, distances, improved:Set, path:Set} — всё необязательно. */
  function draw(graph, state = {}) {
    const c = palette();
    ctx.clearRect(0, 0, width, height);
    const visited = new Set(state.visited ?? []);
    for (const [a, b, w] of graph.edges) {
      const [x1, y1] = graph.nodes[a];
      const [x2, y2] = graph.nodes[b];
      const k = key(a, b);
      const onPath = state.path?.has(k);
      const improved = state.improved?.has(k);
      ctx.strokeStyle = onPath ? c.warm : improved ? c.good : c.lineStrong;
      ctx.lineWidth = onPath ? 5 : improved ? 4 : 2;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      ctx.fillStyle = c.surface;
      ctx.beginPath();
      ctx.arc(mx, my, 12, 0, Math.PI * 2);
      ctx.fill();
      label(ctx, String(w), mx, my, c.ink, { align: "center", size: 13, bold: true });
    }
    for (const [name, [x, y]] of Object.entries(graph.nodes)) {
      const isCurrent = state.current === name;
      const isVisited = visited.has(name);
      ctx.beginPath();
      ctx.arc(x, y, R, 0, Math.PI * 2);
      ctx.fillStyle = isCurrent ? c.warm : isVisited ? c.accent : c.surface;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = isCurrent ? c.warm : c.accent;
      ctx.stroke();
      label(ctx, name, x, y, isCurrent || isVisited ? "#fff" : c.ink, {
        align: "center",
        size: name.length > 2 ? 11 : 14,
        bold: true,
      });
      if (state.distances) {
        const d = state.distances[name];
        const text = d === null || d === undefined ? "∞" : String(d);
        const ty = y > height / 2 ? y + R + 14 : y - R - 14;
        ctx.fillStyle = c.soft;
        ctx.fillRect(x - 14, ty - 9, 28, 18);
        label(ctx, text, x, ty, isCurrent ? c.warm : c.muted, {
          align: "center",
          size: 13,
          bold: true,
        });
      }
    }
  }

  return { draw, key };
}
