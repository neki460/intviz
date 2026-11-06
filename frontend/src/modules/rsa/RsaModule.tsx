import code from "@content/code/rsa.py?raw";
import content from "@content/rsa.md?raw";
import { useState } from "react";

import { errorText, request } from "../../shared/api";
import { Chip, type MetricItem } from "../../shared/controls";
import { ModulePage } from "../../shared/ModulePage";
import { Tex } from "../../shared/Tex";
import { useRequest } from "../../shared/useRequest";

interface Row {
  char: string;
  code: number;
  too_large: boolean;
  cipher?: number;
  decrypted?: number;
  result?: string;
}

interface Keys {
  p: number;
  q: number;
  n: number;
  phi: number;
  e: number;
  d: number;
  check: number;
  exponents: number[];
  euclid: { dividend: number; quotient: number; divisor: number; remainder: number }[];
  rows: Row[];
  too_large: boolean;
  brute_force: number;
}

interface Primes {
  primes: number[];
  max_message: number;
}

function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : a;
}

export default function RsaModule() {
  const primes = useRequest<Primes>("rsa-primes", (signal) => request<Primes>("/rsa/primes/", undefined, signal), 0);
  const [p, setP] = useState(61);
  const [q, setQ] = useState(53);
  const [e, setE] = useState<number | null>(17);
  const [message, setMessage] = useState("МИРЭА");

  const equal = p === q;
  const body = { p, q, e, message };
  const keys = useRequest<Keys>(equal ? null : JSON.stringify(body), (signal) => request<Keys>("/rsa/keys/", body, signal));
  const data = keys.data;

  const changePrimes = (nextP: number, nextQ: number) => {
    const phi = (nextP - 1) * (nextQ - 1);
    setP(nextP);
    setQ(nextQ);
    if (e === null || e >= phi || gcd(e, phi) !== 1) {
      setE(null);
    }
  };

  const primeList = primes.data?.primes ?? [p, q];
  const maxLength = primes.data?.max_message ?? 16;

  const metrics: MetricItem[] =
    data && !equal
      ? [
          { label: "Открытый ключ (e, n)", value: `(${data.e}, ${data.n})` },
          { label: "Закрытый ключ d", value: data.d },
          { label: "Взлом перебором", value: `${data.brute_force} попыток` },
        ]
      : [];

  const scene = (
    <div className="scene-stack">
      {equal ? (
        <div>
          <Chip tone="bad">p и q должны различаться</Chip>
        </div>
      ) : null}
      {keys.error && !equal ? <div className="error">{errorText(keys.error)}</div> : null}
      {data && !equal ? (
        <>
          <div className="row">
            <p className="mono-note">
              n = p·q = <strong>{data.n}</strong>
              {"\n"}φ(n) = (p−1)(q−1) = {data.phi}
              {"\n"}d = e⁻¹ mod φ = <strong>{data.d}</strong>
              {"\n"}проверка: e·d mod φ = {data.check}
            </p>
            <p className="mono-note">
              Алгоритм Евклида для (φ, e):
              {data.euclid.map((step) => `\n${step.dividend} = ${step.quotient}·${step.divisor} + ${step.remainder}`).join("")}
            </p>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Символ</th>
                  <th>m (код)</th>
                  <th>c = mᵉ mod n</th>
                  <th>cᵈ mod n</th>
                  <th>Итог</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row, index) => (
                  <tr key={index}>
                    <td>{row.char === " " ? "␣" : row.char}</td>
                    <td>{row.code}</td>
                    {row.too_large ? (
                      <td colSpan={3}>
                        <Chip tone="bad">m ≥ n</Chip>
                      </td>
                    ) : (
                      <>
                        <td>
                          <strong>{row.cipher}</strong>
                        </td>
                        <td>{row.decrypted}</td>
                        <td>{row.result === " " ? "␣" : row.result}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
      {!data && !keys.error && !equal ? <p className="hint">Генерирую ключи…</p> : null}
    </div>
  );

  const panel = (
    <>
      <div className="row">
        <div className="field">
          <label htmlFor="rsa-p">Простое число p</label>
          <select id="rsa-p" className="select" value={p} onChange={(event) => changePrimes(Number(event.target.value), q)}>
            {primeList.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="rsa-q">Простое число q</label>
          <select id="rsa-q" className="select" value={q} onChange={(event) => changePrimes(p, Number(event.target.value))}>
            {primeList.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="field">
        <label htmlFor="rsa-e">Открытая экспонента e (взаимно проста с φ)</label>
        <select
          id="rsa-e"
          className="select"
          value={data?.e ?? e ?? ""}
          onChange={(event) => setE(Number(event.target.value))}
          disabled={!data}
        >
          {(data?.exponents ?? [e ?? 17]).map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="rsa-message">Сообщение (до {maxLength} символов)</label>
        <input
          id="rsa-message"
          className="input"
          value={message}
          maxLength={maxLength}
          autoComplete="off"
          onChange={(event) => setMessage(Array.from(event.target.value).slice(0, maxLength).join(""))}
        />
      </div>
      {data?.too_large ? (
        <div className="callout">
          <strong>Код символа не меньше n</strong>
          Выберите p и q побольше: для кириллицы нужно n &gt; 1105.
        </div>
      ) : null}
      <p className="hint">Ключи, шифрование и расшифровку выполняет сервер на Python: pow(m, e, n).</p>
    </>
  );

  return (
    <ModulePage
      path="rsa"
      title="RSA: как шифруются сообщения в интернете"
      subtitle="Открытый ключ (e, n) знают все, закрытый ключ d — только получатель. Зашифровать может любой, а расшифровать — только тот, кто знает разложение n на простые множители. Здесь числа маленькие, чтобы были видны все шаги."
      content={content}
      code={code}
      formula={
        <>
          <Tex tex="n = p\,q,\quad \varphi(n) = (p - 1)(q - 1)" block />
          <Tex tex="e\,d \equiv 1 \pmod{\varphi(n)}" block />
          <Tex tex="c = m^e \bmod n,\quad m = c^d \bmod n" block />
        </>
      }
      scene={scene}
      metrics={metrics}
      panel={panel}
    />
  );
}
