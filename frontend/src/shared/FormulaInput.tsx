import { useEffect, useId } from "react";

import { errorText, request } from "./api";
import { Tex } from "./Tex";
import { useRequest } from "./useRequest";

export interface ParsedFormula {
  expression: string;
  variables: string[];
  latex: string;
  gradient: Record<string, string>;
}

interface FormulaInputProps {
  label: string;
  value: string;
  variables: "xy" | "n";
  placeholder?: string;
  onChange: (value: string) => void;
  onParsed: (formula: ParsedFormula | null) => void;
  hint?: string;
}

/** Поле ввода формулы с проверкой на сервере и предпросмотром в KaTeX. */
export function FormulaInput({ label, value, variables, placeholder, onChange, onParsed, hint }: FormulaInputProps) {
  const id = useId();
  const key = value.trim() ? `${variables}:${value}` : null;
  const { data, error, loading } = useRequest<ParsedFormula>(
    key,
    (signal) => request<ParsedFormula>("/formulas/parse/", { expression: value, variables }, signal),
    300,
  );
  const current = !error && data && data.expression === value.trim() ? data : null;

  useEffect(() => {
    onParsed(current);
  }, [current, onParsed]);

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        className={`input${error ? " input--invalid" : ""}`}
        value={value}
        maxLength={100}
        placeholder={placeholder}
        spellCheck={false}
        autoComplete="off"
        onChange={(event) => onChange(event.target.value)}
      />
      {error ? (
        <div className="error" role="alert">
          {errorText(error)}
        </div>
      ) : (
        <div className="formula-preview" aria-live="polite">
          {current ? <Tex tex={current.latex} /> : <span className="hint">{loading ? "Проверяю формулу…" : "Предпросмотр формулы"}</span>}
        </div>
      )}
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}
