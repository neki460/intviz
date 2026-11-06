import code from "@content/code/bits.py?raw";
import content from "@content/bits.md?raw";
import { useState } from "react";

import { superscript } from "../../shared/canvas";
import { Chip, type MetricItem } from "../../shared/controls";
import { ModulePage } from "../../shared/ModulePage";
import { Tex } from "../../shared/Tex";

type Width = 8 | 16;
type Operation = "inc" | "dec" | "shl" | "shr" | "not" | "neg";

const OPERATIONS: { id: Operation; title: string }[] = [
  { id: "inc", title: "+1" },
  { id: "dec", title: "−1" },
  { id: "shl", title: "<< 1" },
  { id: "shr", title: ">> 1" },
  { id: "not", title: "NOT" },
  { id: "neg", title: "−x" },
];

function toSigned(value: number, width: Width): number {
  return value >= 2 ** (width - 1) ? value - 2 ** width : value;
}

function minus(value: number): string {
  return String(value).replace("-", "−");
}

/** Результат операции над беззнаковым значением и сообщение о переполнении. */
function operate(value: number, width: Width, operation: Operation): { value: number; flag: string } {
  const modulus = 2 ** width;
  const half = modulus / 2;
  const signed = toSigned(value, width);
  switch (operation) {
    case "inc":
      return {
        value: (value + 1) % modulus,
        flag:
          value === modulus - 1
            ? `Беззнаковое переполнение: ${value} + 1 = 0`
            : signed === half - 1
              ? `Знаковое переполнение: ${signed} + 1 = −${half}`
              : "",
      };
    case "dec":
      return {
        value: (value - 1 + modulus) % modulus,
        flag:
          value === 0
            ? `Беззнаковое переполнение: 0 − 1 = ${modulus - 1}`
            : signed === -half
              ? `Знаковое переполнение: −${half} − 1 = ${half - 1}`
              : "",
      };
    case "shl":
      return { value: (value * 2) % modulus, flag: value >= half ? "Старший бит потерян при сдвиге влево" : "" };
    case "shr":
      return { value: Math.floor(value / 2), flag: "" };
    case "not":
      return { value: modulus - 1 - value, flag: "" };
    case "neg":
      return {
        value: (modulus - value) % modulus,
        flag: signed === -half ? `−(−${half}) не помещается в int${width}: результат снова −${half}` : "",
      };
  }
}

export default function BitsModule() {
  const [width, setWidth] = useState<Width>(8);
  const [value, setValue] = useState(178);
  const [flag, setFlag] = useState("");
  const [input, setInput] = useState("178");

  const modulus = 2 ** width;
  const half = modulus / 2;
  const signed = toSigned(value, width);

  const set = (next: number, message = "") => {
    setValue(next);
    setFlag(message);
    setInput(String(next));
  };

  const onInput = (raw: string) => {
    setInput(raw);
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed) || !/^\s*-?\d+\s*$/.test(raw)) {
      return;
    }
    setValue(((parsed % modulus) + modulus) % modulus);
    setFlag(
      parsed >= modulus || parsed < -half ? `Число ${minus(parsed)} не помещается в ${width} бит: сохранены младшие биты` : "",
    );
  };

  const changeWidth = (next: Width) => {
    setWidth(next);
    set(value % 2 ** next);
  };

  const binary = value
    .toString(2)
    .padStart(width, "0")
    .replace(/(.{4})(?=.)/g, "$1 ");

  const metrics: MetricItem[] = [
    { label: "Без знака", value: value },
    { label: "Со знаком", value: minus(signed) },
    { label: "HEX", value: `0x${value.toString(16).toUpperCase().padStart(width / 4, "0")}` },
  ];

  const bits = Array.from({ length: width }, (_, position) => width - 1 - position);

  const scene = (
    <div className="scene-stack">
      <div className={`bits bits--${width}`} role="group" aria-label="Биты числа, старший слева">
        {bits.map((bit) => {
          const on = Math.floor(value / 2 ** bit) % 2 === 1;
          return (
            <button
              key={bit}
              type="button"
              className={`bit${bit === width - 1 ? " bit--sign" : ""}`}
              aria-pressed={on}
              aria-label={`Бит ${bit}`}
              onClick={() => set(on ? value - 2 ** bit : value + 2 ** bit)}
            >
              {on ? 1 : 0}
              <small>2{superscript(bit)}</small>
            </button>
          );
        })}
      </div>
      <p className="mono-note">
        bin: <strong>{binary}</strong>
        {"\n"}oct: 0o{value.toString(8)}
        {"\n"}x = Σ bᵢ·2ⁱ
      </p>
      <p className="scene-caption">
        Оранжевая рамка — знаковый бит: в дополнительном коде его вес −2{superscript(width - 1)}, диапазон int{width}: от −
        {half} до {half - 1}.
      </p>
      {flag ? (
        <div>
          <Chip tone="warm">{flag}</Chip>
        </div>
      ) : null}
    </div>
  );

  const panel = (
    <>
      <div className="field">
        <label htmlFor="bits-width">Разрядность</label>
        <select
          id="bits-width"
          className="select"
          value={width}
          onChange={(event) => changeWidth(Number(event.target.value) as Width)}
        >
          <option value={8}>8 бит (uint8 / int8)</option>
          <option value={16}>16 бит (uint16 / int16)</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor="bits-input">Ввести десятичное число</label>
        <input
          id="bits-input"
          className="input"
          inputMode="numeric"
          value={input}
          onChange={(event) => onInput(event.target.value)}
        />
      </div>
      <div>
        <h3>Операции</h3>
        <div className="chips">
          {OPERATIONS.map((operation) => (
            <button
              key={operation.id}
              type="button"
              className="button"
              onClick={() => {
                const result = operate(value, width, operation.id);
                set(result.value, result.flag);
              }}
            >
              {operation.title}
            </button>
          ))}
        </div>
      </div>
      <div>
        <h3>Особые значения</h3>
        <div className="chips">
          <button type="button" className="button" onClick={() => set(half - 1)}>
            INT_MAX
          </button>
          <button type="button" className="button" onClick={() => set(half)}>
            INT_MIN
          </button>
          <button type="button" className="button" onClick={() => set(modulus - 1)}>
            −1
          </button>
          <button type="button" className="button" onClick={() => set(0)}>
            0
          </button>
        </div>
      </div>
      <p className="hint">Попробуйте нажать INT_MAX, а затем +1.</p>
    </>
  );

  return (
    <ModulePage
      path="bits"
      title="Двоичный код: как процессор хранит числа"
      subtitle="Нажимайте на биты, чтобы переключать их. Одни и те же биты читаются как число без знака или как число со знаком в дополнительном коде."
      content={content}
      code={code}
      formula={
        <>
          <Tex tex="x = \sum_{i=0}^{n-1} b_i \cdot 2^i" block />
          <Tex tex="x_{\text{signed}} = -b_{n-1}\cdot 2^{n-1} + \sum_{i=0}^{n-2} b_i \cdot 2^i" block />
        </>
      }
      scene={scene}
      metrics={metrics}
      panel={panel}
    />
  );
}
