import katex from "katex";
import { useMemo } from "react";

interface TexProps {
  tex: string;
  block?: boolean;
}

export function Tex({ tex, block = false }: TexProps) {
  const html = useMemo(
    () => katex.renderToString(tex, { displayMode: block, throwOnError: false, output: "html" }),
    [tex, block],
  );
  const Tag = block ? "div" : "span";
  return <Tag dangerouslySetInnerHTML={{ __html: html }} />;
}

/** Число для подписи: до digits знаков после запятой, очень большие и малые — в экспоненте. */
export function formatNumber(value: number | null | undefined, digits = 3): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  if (value !== 0 && (Math.abs(value) >= 1e6 || Math.abs(value) < 1e-3)) {
    const [mantissa, exponent] = value.toExponential(2).split("e");
    return `${mantissa.replace(".", ",").replace("-", "−")}·10${toSuperscript(Number(exponent))}`;
  }
  return value.toLocaleString("ru-RU", { maximumFractionDigits: digits });
}

const SUPERSCRIPT_DIGITS = "⁰¹²³⁴⁵⁶⁷⁸⁹";

function toSuperscript(value: number): string {
  return String(value)
    .replace(/\d/g, (digit) => SUPERSCRIPT_DIGITS[Number(digit)])
    .replace("-", "⁻");
}
