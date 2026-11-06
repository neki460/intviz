import code from "@content/code/hash.py?raw";
import content from "@content/hash.md?raw";
import { useMemo, useState } from "react";

import { COLORS, seededRandom } from "../../shared/canvas";
import { Legend, Slider, type MetricItem } from "../../shared/controls";
import { ModulePage } from "../../shared/ModulePage";
import { Tex } from "../../shared/Tex";

type KeySet = "step10" | "step4" | "random";

const KEY_SETS: Record<KeySet, string> = {
  step10: "ID заказов с шагом 10",
  step4: "ID с шагом 4",
  random: "Случайные ID",
};

const MAX_CUSTOM = 40;

function baseKeys(set: KeySet): number[] {
  if (set === "step10") return Array.from({ length: 20 }, (_, i) => 100 + 10 * i);
  if (set === "step4") return Array.from({ length: 20 }, (_, i) => 1000 + 4 * i);
  const random = seededRandom(42);
  return Array.from({ length: 20 }, () => 1000 + Math.floor(random() * 9000));
}

function isPrime(value: number): boolean {
  if (value < 2) return false;
  for (let divisor = 2; divisor * divisor <= value; divisor += 1) {
    if (value % divisor === 0) return false;
  }
  return true;
}

function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : a;
}

export default function HashModule() {
  const [buckets, setBuckets] = useState(10);
  const [set, setSet] = useState<KeySet>("step10");
  const [custom, setCustom] = useState<number[]>([]);
  const [draft, setDraft] = useState("2026");

  const keys = useMemo(() => baseKeys(set).concat(custom), [set, custom]);
  const table = useMemo(() => {
    const result: number[][] = Array.from({ length: buckets }, () => []);
    keys.forEach((key) => result[key % buckets].push(key));
    return result;
  }, [keys, buckets]);

  const lengths = table.map((bucket) => bucket.length);
  const longest = Math.max(...lengths);
  const collisions = lengths.reduce((sum, length) => sum + Math.max(0, length - 1), 0);
  const load = keys.length / buckets;
  const step = set === "step10" ? 10 : set === "step4" ? 4 : null;
  const first = keys[0];

  const add = () => {
    const value = Number.parseInt(draft, 10);
    if (Number.isFinite(value) && value >= 0 && custom.length < MAX_CUSTOM) {
      setCustom([...custom, value]);
      setDraft(String(value + 1));
    }
  };

  const metrics: MetricItem[] = [
    { label: "Заполнение α = n/m", value: load.toFixed(2) },
    { label: "Коллизий", value: collisions },
    {
      label: "Длиннейшая цепочка",
      value: longest,
      chip:
        longest <= 3
          ? { text: "O(1)", tone: "good" }
          : longest <= 6
            ? { text: "медленнее", tone: "warm" }
            : { text: "≈ O(n)", tone: "bad" },
    },
  ];

  const scene = (
    <div className="scene-stack">
      <div className="buckets" aria-label="Корзины хеш-таблицы">
        {table.map((bucket, index) => (
          <div key={index} className="bucket">
            <span className="bucket__index">{index}</span>
            {bucket.map((key, position) => (
              <span key={`${key}-${position}`} className={`key${position ? " key--collision" : ""}`}>
                {key}
              </span>
            ))}
          </div>
        ))}
      </div>
      <Legend
        items={[
          { color: COLORS.accent, label: "первый ключ в корзине", kind: "box" },
          { color: COLORS.warm, label: "коллизия", kind: "box" },
        ]}
      />
    </div>
  );

  const panel = (
    <>
      <Slider label="Число корзин m" value={buckets} min={4} max={31} step={1} onChange={setBuckets} />
      <div className="field">
        <label htmlFor="hash-set">Набор ключей</label>
        <select id="hash-set" className="select" value={set} onChange={(event) => setSet(event.target.value as KeySet)}>
          {Object.entries(KEY_SETS).map(([id, title]) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="hash-key">Свой ключ</label>
        <div className="row">
          <input
            id="hash-key"
            className="input"
            inputMode="numeric"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") add();
            }}
          />
          <button type="button" className="button" onClick={add} disabled={custom.length >= MAX_CUSTOM}>
            Добавить
          </button>
        </div>
        <button type="button" className="button" onClick={() => setCustom([])} disabled={custom.length === 0}>
          Убрать свои ключи
        </button>
      </div>
      <p className="mono-note">
        h(k) = k mod {buckets}
        {"\n"}h({first}) = {first} mod {buckets} = {first % buckets}
      </p>
      <p className="hint">
        m = {buckets}: <strong>{isPrime(buckets) ? "простое" : "составное"}</strong> число. Ключей: {keys.length}.
        {step !== null
          ? ` НОД(шаг ${step}, m) = ${gcd(step, buckets)}: ключи с этим шагом попадают не более чем в ${buckets / gcd(step, buckets)} из ${buckets} корзин.`
          : ""}
      </p>
    </>
  );

  return (
    <ModulePage
      path="hash"
      title="Остаток от деления: как устроена хеш-таблица"
      subtitle="Ключ попадает в корзину с номером k mod m. Если у шага между ключами есть общий делитель с m, ключи скапливаются в немногих корзинах. Сравните m = 10 и m = 11."
      content={content}
      code={code}
      formula={
        <>
          <Tex tex="h(k) = k \bmod m" block />
          <Tex tex="\alpha = n / m" block />
        </>
      }
      scene={scene}
      metrics={metrics}
      panel={panel}
    />
  );
}
