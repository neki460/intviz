import { useEffect, useId, useState } from "react";

interface NumberInputProps {
  value: number;
  onChange: (value: number) => void;
  label?: string;
  min?: number;
  max?: number;
  step?: number;
  ariaLabel?: string;
  className?: string;
}

function display(value: number): string {
  return Number.isFinite(value) ? String(Number(value.toFixed(6))) : "";
}

/** Числовое поле, в котором можно спокойно набрать «-», «0.» и другие промежуточные значения. */
export function NumberInput({
  value,
  onChange,
  label,
  min,
  max,
  step = 0.1,
  ariaLabel,
  className = "",
}: NumberInputProps) {
  const id = useId();
  const [text, setText] = useState(display(value));

  useEffect(() => {
    setText((current) => (Number(current) === value ? current : display(value)));
  }, [value]);

  const parsed = Number(text.replace(",", "."));
  const valid =
    text.trim() !== "" &&
    Number.isFinite(parsed) &&
    (min === undefined || parsed >= min) &&
    (max === undefined || parsed <= max);

  const input = (
    <input
      id={id}
      className={`input${valid ? "" : " input--invalid"} ${className}`.trim()}
      inputMode="decimal"
      value={text}
      step={step}
      aria-label={label ? undefined : ariaLabel}
      onChange={(event) => {
        const next = event.target.value;
        setText(next);
        const number = Number(next.replace(",", "."));
        if (
          next.trim() !== "" &&
          Number.isFinite(number) &&
          (min === undefined || number >= min) &&
          (max === undefined || number <= max)
        ) {
          onChange(number);
        }
      }}
      onBlur={() => setText(display(value))}
    />
  );

  if (!label) {
    return input;
  }
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {input}
    </div>
  );
}
