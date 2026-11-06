import { COLORS } from "../../shared/canvas";

export interface Grid {
  x: number[];
  y: number[];
  z: (number | null)[][];
}

const LEVELS = 14;
const FILL_ALPHA = 0.05;

function transform(grid: Grid, logScale: boolean): (number | null)[][] {
  let minimum = Infinity;
  for (const row of grid.z) {
    for (const value of row) {
      if (value !== null && value < minimum) {
        minimum = value;
      }
    }
  }
  if (!logScale) {
    return grid.z;
  }
  return grid.z.map((row) => row.map((value) => (value === null ? null : Math.log10(value - minimum + 1))));
}

/**
 * Линии уровня и заливка по сетке значений функции.
 * Уровни сгущаются к минимуму: t = (i / N)², где t — нормированное значение.
 */
export function renderContours(grid: Grid, logScale: boolean, width: number, height: number, ratio: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return canvas;
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

  const values = transform(grid, logScale);
  let low = Infinity;
  let high = -Infinity;
  for (const row of values) {
    for (const value of row) {
      if (value !== null) {
        low = Math.min(low, value);
        high = Math.max(high, value);
      }
    }
  }
  const span = high - low || 1;
  const normalized = values.map((row) => row.map((value) => (value === null ? null : (value - low) / span)));
  const levels = Array.from({ length: LEVELS }, (_, index) => ((index + 1) / LEVELS) ** 2);

  const columns = grid.x.length;
  const rows = grid.y.length;
  const cellWidth = width / (columns - 1);
  const cellHeight = height / (rows - 1);
  const px = (column: number) => column * cellWidth;
  const py = (row: number) => height - row * cellHeight;

  // Заливка: по пикселю на ячейку сетки, затем масштабирование со сглаживанием — без швов между ячейками.
  const fill = document.createElement("canvas");
  fill.width = columns - 1;
  fill.height = rows - 1;
  const fillCtx = fill.getContext("2d");
  if (fillCtx) {
    const image = fillCtx.createImageData(columns - 1, rows - 1);
    for (let row = 0; row < rows - 1; row += 1) {
      for (let column = 0; column < columns - 1; column += 1) {
        const corners = [
          normalized[row][column],
          normalized[row][column + 1],
          normalized[row + 1][column + 1],
          normalized[row + 1][column],
        ];
        const offset = 4 * ((rows - 2 - row) * (columns - 1) + column);
        if (corners.some((value) => value === null)) {
          image.data.set([179, 38, 30, 20], offset);
          continue;
        }
        const center = (corners as number[]).reduce((sum, value) => sum + value, 0) / 4;
        const inside = levels.filter((level) => center < level).length;
        image.data.set([31, 78, 121, Math.round(255 * (1 - (1 - FILL_ALPHA) ** inside))], offset);
      }
    }
    fillCtx.putImageData(image, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(fill, 0, 0, width, height);
  }

  ctx.strokeStyle = COLORS.accent;
  ctx.globalAlpha = 0.4;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const level of levels) {
    for (let row = 0; row < rows - 1; row += 1) {
      for (let column = 0; column < columns - 1; column += 1) {
        const a = normalized[row][column];
        const b = normalized[row][column + 1];
        const c = normalized[row + 1][column + 1];
        const d = normalized[row + 1][column];
        if (a === null || b === null || c === null || d === null) {
          continue;
        }
        const crossings: [number, number][] = [];
        const edge = (v0: number, v1: number, x0: number, y0: number, x1: number, y1: number) => {
          if ((v0 < level) !== (v1 < level)) {
            const t = (level - v0) / (v1 - v0);
            crossings.push([px(x0 + (x1 - x0) * t), py(y0 + (y1 - y0) * t)]);
          }
        };
        edge(a, b, column, row, column + 1, row);
        edge(b, c, column + 1, row, column + 1, row + 1);
        edge(c, d, column + 1, row + 1, column, row + 1);
        edge(d, a, column, row + 1, column, row);
        for (let index = 0; index + 1 < crossings.length; index += 2) {
          ctx.moveTo(crossings[index][0], crossings[index][1]);
          ctx.lineTo(crossings[index + 1][0], crossings[index + 1][1]);
        }
      }
    }
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
  return canvas;
}
