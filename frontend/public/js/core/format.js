const SUPERSCRIPT_DIGITS = "⁰¹²³⁴⁵⁶⁷⁸⁹";

export function superscript(value) {
  return String(value)
    .replace(/\d/g, (digit) => SUPERSCRIPT_DIGITS[Number(digit)])
    .replace("-", "⁻");
}

/** Число для подписи: до digits знаков после запятой, очень большие и малые — в экспоненте. */
export function formatNumber(value, digits = 3) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  if (value !== 0 && (Math.abs(value) >= 1e6 || Math.abs(value) < 1e-3)) {
    const [mantissa, exponent] = value.toExponential(2).split("e");
    return `${mantissa.replace(".", ",").replace("-", "−")}·10${superscript(Number(exponent))}`;
  }
  return value.toLocaleString("ru-RU", { maximumFractionDigits: digits });
}

export function minus(value) {
  return String(value).replace("-", "−");
}

export function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
