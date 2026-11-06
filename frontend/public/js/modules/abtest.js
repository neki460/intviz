import { createLoader, request } from "../core/api.js";
import { COLORS, fillBackground, polyline, setupCanvas, text } from "../core/canvas.js";
import { $, bindSlider, renderMetrics, showError } from "../core/ui.js";

const BINS = 24;
const state = { rateA: 5, effect: 10, lgUsers: 3, seed: 11, data: null };

function users() {
  return Math.round(10 ** state.lgUsers);
}

function signed(value, digits) {
  return `${value >= 0 ? "+" : "−"}${Math.abs(value).toFixed(digits)}`;
}

const redrawEstimates = setupCanvas($("#ab-estimates"), (ctx, width, height) => {
  fillBackground(ctx, width, height);
  const { data } = state;
  if (!data) {
    return;
  }
  const n = data.users;
  const { rate_a: ha, rate_b: hb } = data.experiment;
  const sa = Math.sqrt(Math.max(ha * (1 - ha), 1e-6) / n);
  const sb = Math.sqrt(Math.max(hb * (1 - hb), 1e-6) / n);
  const low = Math.max(0, Math.min(ha - 4 * sa, hb - 4 * sb, data.true.rate_a, data.true.rate_b));
  const high = Math.max(ha + 4 * sa, hb + 4 * sb, data.true.rate_a, data.true.rate_b) + 1e-9;
  const X = (value) => 30 + ((value - low) / (high - low)) * (width - 60);
  const base = height - 26;
  const top = 44;
  const narrow = Math.min(sa, sb);
  ctx.strokeStyle = COLORS.line;
  ctx.lineWidth = 1;
  polyline(ctx, [
    [20, base],
    [width - 20, base],
  ]);
  for (let i = 0; i <= 4; i += 1) {
    const value = low + ((high - low) * i) / 4;
    text(ctx, `${(value * 100).toFixed(2)}%`, X(value), height - 8, { align: "center" });
  }
  const close = Math.abs(X(ha) - X(hb)) < 110;
  const curve = (mean, sigma, color, label, truth, lift) => {
    const peak = base - (base - top) * (narrow / sigma);
    ctx.beginPath();
    for (let i = 0; i <= 200; i += 1) {
      const value = low + ((high - low) * i) / 200;
      const y = base - (base - top) * (narrow / sigma) * Math.exp(-(((value - mean) / sigma) ** 2) / 2);
      if (i) ctx.lineTo(X(value), y);
      else ctx.moveTo(X(value), y);
    }
    ctx.lineTo(X(high), base);
    ctx.lineTo(X(low), base);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.15;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.5;
    polyline(ctx, [
      [X(truth), base],
      [X(truth), top - 10],
    ]);
    ctx.setLineDash([]);
    text(ctx, `${label}: ${(mean * 100).toFixed(2)}%`, Math.min(width - 60, Math.max(60, X(mean))), peak - 8 - lift, {
      color,
      size: 12,
      weight: 600,
      align: "center",
    });
  };
  curve(ha, sa, COLORS.muted, "A", data.true.rate_a, 0);
  curve(hb, sb, COLORS.accent, "B", data.true.rate_b, close ? 18 : 0);
});

const redrawHistogram = setupCanvas($("#ab-histogram"), (ctx, width, height) => {
  fillBackground(ctx, width, height, COLORS.surface);
  const { data } = state;
  if (!data) {
    return;
  }
  const bins = new Array(BINS).fill(0);
  data.repeats.z.forEach((z) => {
    bins[Math.max(0, Math.min(BINS - 1, Math.floor((z + 6) / 0.5)))] += 1;
  });
  const peak = Math.max(...bins, 1);
  const barWidth = (width - 20) / BINS;
  const ZX = (z) => 10 + ((z + 6) / 12) * (width - 20);
  bins.forEach((count, index) => {
    const center = -6 + index * 0.5 + 0.25;
    const barHeight = (count / peak) * (height - 22);
    ctx.fillStyle = Math.abs(center) > data.z_critical ? COLORS.warm : COLORS.line;
    ctx.fillRect(10 + index * barWidth + 1, height - 14 - barHeight, Math.max(1, barWidth - 2), barHeight);
  });
  ctx.strokeStyle = COLORS.muted;
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  [-data.z_critical, data.z_critical].forEach((z) =>
    polyline(ctx, [
      [ZX(z), 4],
      [ZX(z), height - 14],
    ]),
  );
  ctx.setLineDash([]);
  text(ctx, `z-статистика в ${data.repeats.count} повторах`, 10, height - 2);
  text(ctx, "порог ±1.96", width - 10, height - 2, { align: "right" });
});

function render() {
  const { data, effect } = state;
  $("#ab-power").disabled = !data?.required_users;
  if (data) {
    const power = Math.round(data.repeats.share * 100);
    renderMetrics($("#metrics"), [
      { label: "Разница B − A", value: `${signed(data.experiment.difference * 100, 2)} п.п.` },
      {
        label: "p-value",
        value: data.experiment.p_value < 0.001 ? "< 0.001" : data.experiment.p_value.toFixed(3),
        chip: data.experiment.significant ? { text: "значимо", tone: "good" } : { text: "не значимо", tone: "warm" },
      },
      {
        label: `Значимых из ${data.repeats.count}`,
        value: `${power}%`,
        chip:
          effect === 0
            ? { text: "ложные срабатывания", tone: "warm" }
            : power >= 80
              ? { text: "мощность достаточна", tone: "good" }
              : { text: "мало данных", tone: "bad" },
      },
    ]);
    $("#ab-caption").textContent =
      effect === 0
        ? "Эффекта нет: любые «значимые» результаты здесь случайны."
        : `Для мощности 80% нужно ≈ ${data.required_users?.toLocaleString("ru-RU")} пользователей в каждой группе.`;
    $("#ab-details").textContent =
      `Конверсий: A — ${data.experiment.conversions_a.toLocaleString("ru-RU")}, ` +
      `B — ${data.experiment.conversions_b.toLocaleString("ru-RU")}; z = ${data.experiment.z.toFixed(2)}.`;
  }
  redrawEstimates();
  redrawHistogram();
}

const loader = createLoader({
  onData: (data) => {
    state.data = data;
    showError($("#ab-error"), null);
    render();
  },
  onError: (error) => showError($("#ab-error"), error),
});

function load() {
  const body = {
    rate_a: state.rateA / 100,
    effect: state.effect / 100,
    users: users(),
    seed: state.seed,
    repeats: 300,
  };
  loader(JSON.stringify(body), (signal) => request("/abtest/simulate/", body, signal));
}

bindSlider(
  $("#ab-rate"),
  (value) => {
    state.rateA = value;
    load();
  },
  (value) => `${value.toFixed(1)}%`,
);
bindSlider(
  $("#ab-effect"),
  (value) => {
    state.effect = value;
    load();
  },
  (value) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value)}%`,
);
const setUsers = bindSlider(
  $("#ab-users"),
  (value) => {
    state.lgUsers = value;
    load();
  },
  (value) => Math.round(10 ** value).toLocaleString("ru-RU"),
);

$("#ab-new").addEventListener("click", () => {
  state.seed += 1;
  load();
});

$("#ab-power").addEventListener("click", () => {
  if (state.data?.required_users) {
    state.lgUsers = Number(Math.min(5, Math.max(2, Math.log10(state.data.required_users))).toFixed(2));
    setUsers(state.lgUsers);
    load();
  }
});

render();
load();
