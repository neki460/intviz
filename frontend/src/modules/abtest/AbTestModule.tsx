import code from "@content/code/abtest.py?raw";
import content from "@content/abtest.md?raw";
import { useState } from "react";

import { errorText, request } from "../../shared/api";
import { Canvas, COLORS, fillBackground, polyline, text } from "../../shared/canvas";
import { Legend, Slider, type MetricItem } from "../../shared/controls";
import { ModulePage } from "../../shared/ModulePage";
import { Tex } from "../../shared/Tex";
import { useRequest } from "../../shared/useRequest";

interface Simulation {
  true: { rate_a: number; rate_b: number; effect: number };
  users: number;
  experiment: {
    conversions_a: number;
    conversions_b: number;
    rate_a: number;
    rate_b: number;
    difference: number;
    z: number;
    p_value: number;
    significant: boolean;
  };
  repeats: { count: number; z: number[]; significant: number; share: number };
  z_critical: number;
  required_users: number | null;
}

const BINS = 24;

function signed(value: number, digits: number): string {
  return `${value >= 0 ? "+" : "−"}${Math.abs(value).toFixed(digits)}`;
}

export default function AbTestModule() {
  const [rateA, setRateA] = useState(5);
  const [effect, setEffect] = useState(10);
  const [lgUsers, setLgUsers] = useState(3);
  const [seed, setSeed] = useState(11);

  const users = Math.round(10 ** lgUsers);
  const body = { rate_a: rateA / 100, effect: effect / 100, users, seed, repeats: 300 };
  const simulation = useRequest<Simulation>(JSON.stringify(body), (signal) =>
    request<Simulation>("/abtest/simulate/", body, signal),
  );
  const data = simulation.data;

  const drawEstimates = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    fillBackground(ctx, width, height);
    if (!data) {
      return;
    }
    const n = data.users;
    const { rate_a: ha, rate_b: hb } = data.experiment;
    const sa = Math.sqrt(Math.max(ha * (1 - ha), 1e-6) / n);
    const sb = Math.sqrt(Math.max(hb * (1 - hb), 1e-6) / n);
    const low = Math.max(0, Math.min(ha - 4 * sa, hb - 4 * sb, data.true.rate_a, data.true.rate_b));
    const high = Math.max(ha + 4 * sa, hb + 4 * sb, data.true.rate_a, data.true.rate_b) + 1e-9;
    const X = (value: number) => 30 + ((value - low) / (high - low)) * (width - 60);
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
    const curve = (mean: number, sigma: number, color: string, label: string, truth: number, lift: number) => {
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
  };

  const drawHistogram = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    fillBackground(ctx, width, height, COLORS.surface);
    if (!data) {
      return;
    }
    const bins = new Array<number>(BINS).fill(0);
    data.repeats.z.forEach((z) => {
      bins[Math.max(0, Math.min(BINS - 1, Math.floor((z + 6) / 0.5)))] += 1;
    });
    const peak = Math.max(...bins, 1);
    const barWidth = (width - 20) / BINS;
    const ZX = (z: number) => 10 + ((z + 6) / 12) * (width - 20);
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
  };

  const setRequiredUsers = () => {
    if (data?.required_users) {
      setLgUsers(Number(Math.min(5, Math.max(2, Math.log10(data.required_users))).toFixed(2)));
    }
  };

  const power = data ? Math.round(data.repeats.share * 100) : 0;
  const metrics: MetricItem[] = data
    ? [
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
      ]
    : [];

  const scene = (
    <div className="scene-stack">
      <Canvas draw={drawEstimates} height={300} label="Оценки конверсии групп A и B" />
      <Canvas draw={drawHistogram} height={130} label="Распределение z-статистики в повторных экспериментах" />
      <Legend
        items={[
          { color: COLORS.muted, label: "оценка A" },
          { color: COLORS.accent, label: "оценка B" },
          { color: COLORS.ink, label: "пунктир — истинная конверсия", kind: "dash" },
          { color: COLORS.warm, label: "значимые повторы", kind: "box" },
        ]}
      />
      {data ? (
        <p className="scene-caption">
          {effect === 0
            ? "Эффекта нет: любые «значимые» результаты здесь случайны."
            : `Для мощности 80% нужно ≈ ${data.required_users?.toLocaleString("ru-RU")} пользователей в каждой группе.`}
        </p>
      ) : null}
      {simulation.error ? <div className="error">{errorText(simulation.error)}</div> : null}
    </div>
  );

  const panel = (
    <>
      <Slider label="Конверсия A" value={rateA} min={1} max={20} step={0.5} display={`${rateA.toFixed(1)}%`} onChange={setRateA} />
      <Slider
        label="Истинный эффект B"
        value={effect}
        min={-30}
        max={50}
        step={1}
        display={`${effect > 0 ? "+" : effect < 0 ? "−" : ""}${Math.abs(effect)}%`}
        onChange={setEffect}
      />
      <Slider
        label="Пользователей в группе n"
        value={lgUsers}
        min={2}
        max={5}
        step={0.01}
        display={users.toLocaleString("ru-RU")}
        onChange={setLgUsers}
      />
      <div className="row">
        <button type="button" className="button button--primary" onClick={() => setSeed(seed + 1)}>
          Новый эксперимент
        </button>
        <button type="button" className="button" onClick={setRequiredUsers} disabled={!data?.required_users}>
          n для мощности 80%
        </button>
      </div>
      {data ? (
        <p className="hint">
          Конверсий: A — {data.experiment.conversions_a.toLocaleString("ru-RU")}, B —{" "}
          {data.experiment.conversions_b.toLocaleString("ru-RU")}; z = {data.experiment.z.toFixed(2)}.
        </p>
      ) : null}
      <p className="hint">Эксперимент и 300 повторов моделирует сервер: биномиальные выборки NumPy и z-тест SciPy.</p>
    </>
  );

  return (
    <ModulePage
      path="abtest"
      title="A/B-тест: значим ли рост конверсии"
      subtitle="Новая кнопка «Купить» (вариант B) против старой (A). Задайте истинный эффект и число пользователей в каждой группе. Симуляция покажет, что увидит аналитик и как часто тест находит эффект."
      content={content}
      code={code}
      formula={
        <>
          <Tex tex="z = \dfrac{\hat p_B - \hat p_A}{SE}" block />
          <Tex tex="SE = \sqrt{\bar p\,(1 - \bar p) \cdot 2 / n}" block />
          <Tex tex="|z| > 1{,}96 \;\Rightarrow\; p < 0{,}05" block />
        </>
      }
      scene={scene}
      metrics={metrics}
      panel={panel}
    />
  );
}
