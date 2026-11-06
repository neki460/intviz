import { useId, useState, type ReactNode } from "react";

export type Tone = "good" | "bad" | "warm" | "neutral";

export function Chip({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`status status--${tone}`}>{children}</span>;
}

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  display?: string;
}

export function Slider({ label, value, min, max, step, onChange, display }: SliderProps) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id} className="slider-label">
        <span>{label}</span>
        <output htmlFor={id}>{display ?? value}</output>
      </label>
      <input
        id={id}
        className="slider"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}

export interface MetricItem {
  label: string;
  value: ReactNode;
  chip?: { text: string; tone: Tone } | null;
}

export function Metrics({ items }: { items: MetricItem[] }) {
  return (
    <dl className="metrics">
      {items.map((item) => (
        <div key={item.label} className="metric">
          <dt>{item.label}</dt>
          <dd>
            <span className="metric__value">{item.value}</span>
            {item.chip ? <Chip tone={item.chip.tone}>{item.chip.text}</Chip> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export interface LegendItem {
  color: string;
  label: string;
  kind?: "line" | "dash" | "dot" | "box";
}

export function Legend({ items }: { items: LegendItem[] }) {
  return (
    <ul className="legend">
      {items.map((item) => (
        <li key={item.label}>
          <i className={`legend__mark legend__mark--${item.kind ?? "line"}`} style={{ color: item.color }} aria-hidden="true" />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

export function CodeCard({ code, title = "Код на Python" }: { code: string; title?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const source = code.trimEnd();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(source);
      setState("copied");
    } catch {
      setState("failed");
    }
    window.setTimeout(() => setState("idle"), 1800);
  };

  return (
    <section className="text-block code-card" aria-label={title}>
      <div className="code-card__head">
        <h2>{title}</h2>
        <button type="button" className="button" onClick={() => void copy()}>
          {state === "copied" ? "Скопировано" : state === "failed" ? "Выделите и нажмите Ctrl+C" : "Копировать"}
        </button>
      </div>
      <pre className="code-card__body">
        <code>{source}</code>
      </pre>
    </section>
  );
}
