import code from "@content/code/logic.py?raw";
import content from "@content/logic.md?raw";
import { useMemo, useState } from "react";

import { Canvas, COLORS, fillBackground, text } from "../../shared/canvas";
import { Chip, Legend, type MetricItem } from "../../shared/controls";
import { ModulePage } from "../../shared/ModulePage";
import { Tex } from "../../shared/Tex";
import { evaluate, inputsForRow, layout, parse, type Inputs, type Node, type Placed, type Variable } from "./logic";

const PRESETS: Record<string, { title: string; expression: string; note: string }> = {
  sql: {
    title: "SQL-фильтр доступа",
    expression: "(A and B) or C",
    note: "A — возраст ≥ 18, B — оплата прошла, C — администратор.",
  },
  sum: {
    title: "Полусумматор: сумма",
    expression: "A xor B",
    note: "A и B — складываемые биты. S = 1, когда ровно один из них равен 1.",
  },
  carry: { title: "Полусумматор: перенос", expression: "A and B", note: "Перенос в старший разряд: 1 + 1 = 10₂." },
  mux: {
    title: "Мультиплексор 2→1",
    expression: "(A and not C) or (B and C)",
    note: "При C = 0 на выход идёт A, при C = 1 — B. Так процессор выбирает источник данных.",
  },
  morgan: {
    title: "Закон де Моргана",
    expression: "not (A and B)",
    note: "Введите (not A) or (not B): таблица истинности совпадёт.",
  },
};
const CUSTOM = "custom";
const VARIABLES: Variable[] = ["A", "B", "C"];
const SYMBOL: Record<Node["type"], string> = { and: "&", or: "1", xor: "=1", not: "1", var: "", const: "" };
const GATE_WIDTH = 42;

export default function LogicModule() {
  const [preset, setPreset] = useState("sql");
  const [expression, setExpression] = useState(PRESETS.sql.expression);
  const [inputs, setInputs] = useState<Inputs>({ A: 1, B: 0, C: 1 });
  const [lastTree, setLastTree] = useState<Node>(() => parse(PRESETS.sql.expression));

  const parsed = useMemo(() => {
    try {
      return { tree: parse(expression), error: null };
    } catch (error) {
      return { tree: null, error: (error as Error).message };
    }
  }, [expression]);
  if (parsed.tree && parsed.tree !== lastTree) {
    setLastTree(parsed.tree);
  }
  const tree = parsed.tree ?? lastTree;

  const rows = useMemo(
    () =>
      Array.from({ length: 8 }, (_, row) => {
        const values = inputsForRow(row);
        return { row, values, result: evaluate(tree, values) };
      }),
    [tree],
  );
  const ones = rows.filter((row) => row.result === 1);
  const sdnf =
    ones.length === 8
      ? "1"
      : ones.length === 0
        ? "0"
        : ones.map(({ values }) => `(${VARIABLES.map((name) => (values[name] ? name : `¬${name}`)).join("∧")})`).join(" ∨ ");
  const circuit = useMemo(() => layout(tree, inputs), [tree, inputs]);
  const output = evaluate(tree, inputs);

  const draw = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    fillBackground(ctx, width, height);
    const { root, leaves } = circuit;
    const x0 = 36;
    const xEnd = width - 80;
    const columnWidth = (xEnd - x0) / Math.max(root.depth, 1);
    const rowHeight = (height - 16) / leaves;
    const position = (item: Placed): [number, number] => [item.depth ? x0 + item.depth * columnWidth : x0, 8 + (item.row + 0.5) * rowHeight];
    const outlet = (item: Placed): [number, number] => {
      const [x, y] = position(item);
      return [x + (item.depth ? GATE_WIDTH / 2 + (item.node.type === "not" ? 8 : 0) : 20), y];
    };
    const wire = (from: [number, number], to: [number, number], value: 0 | 1) => {
      ctx.strokeStyle = value ? COLORS.accent : COLORS.muted;
      ctx.lineWidth = value ? 2.5 : 1.5;
      ctx.globalAlpha = value ? 1 : 0.6;
      const middle = (from[0] + to[0]) / 2;
      ctx.beginPath();
      ctx.moveTo(from[0], from[1]);
      ctx.lineTo(middle, from[1]);
      ctx.lineTo(middle, to[1]);
      ctx.lineTo(to[0], to[1]);
      ctx.stroke();
      ctx.globalAlpha = 1;
    };
    const drawNode = (item: Placed) => {
      const [x, y] = position(item);
      if (!item.depth) {
        ctx.fillStyle = item.value ? COLORS.accent : COLORS.surface;
        ctx.strokeStyle = COLORS.ink;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.rect(x - 20, y - 12, 40, 24);
        ctx.fill();
        ctx.stroke();
        const label = item.node.type === "var" ? `${item.node.name}=${item.value}` : String(item.value);
        text(ctx, label, x, y + 1, {
          color: item.value ? COLORS.surface : COLORS.ink,
          size: 12,
          weight: 600,
          align: "center",
          baseline: "middle",
        });
        return;
      }
      item.children.forEach((child, index) => {
        drawNode(child);
        const offset = item.children.length === 1 ? 0 : index ? 10 : -10;
        wire(outlet(child), [x - GATE_WIDTH / 2, y + offset], child.value);
      });
      const gateHeight = item.children.length === 1 ? 28 : 40;
      ctx.fillStyle = COLORS.surface;
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.rect(x - GATE_WIDTH / 2, y - gateHeight / 2, GATE_WIDTH, gateHeight);
      ctx.fill();
      ctx.stroke();
      if (item.node.type === "not") {
        ctx.beginPath();
        ctx.arc(x + GATE_WIDTH / 2 + 4, y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      text(ctx, SYMBOL[item.node.type], x, y + 1, {
        color: item.value ? COLORS.accent : COLORS.ink,
        size: 14,
        weight: 600,
        align: "center",
        baseline: "middle",
      });
    };
    drawNode(root);
    const end = outlet(root);
    const lampX = width - 34;
    wire(end, [lampX - 14, end[1]], root.value);
    ctx.fillStyle = root.value ? COLORS.good : COLORS.surface;
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(lampX, end[1], 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    text(ctx, "F", lampX, end[1] + 1, {
      color: root.value ? COLORS.surface : COLORS.ink,
      size: 13,
      weight: 600,
      align: "center",
      baseline: "middle",
    });
  };

  const choosePreset = (id: string) => {
    setPreset(id);
    if (id !== CUSTOM) {
      setExpression(PRESETS[id].expression);
    }
  };

  const metrics: MetricItem[] = [
    { label: "Выход F", value: output, chip: output ? { text: "истина", tone: "good" } : { text: "ложь", tone: "neutral" } },
    { label: "Единиц в таблице", value: `${ones.length} из 8` },
    { label: "Логических элементов", value: circuit.gates },
  ];

  const scene = (
    <div className="scene-stack">
      <Canvas draw={draw} height={Math.max(260, 70 * circuit.leaves)} label="Логическая схема выражения" />
      <Legend
        items={[
          { color: COLORS.accent, label: "сигнал 1" },
          { color: COLORS.muted, label: "сигнал 0" },
        ]}
      />
      <p className="scene-caption">& — И, 1 — ИЛИ, =1 — исключающее ИЛИ, кружок на выходе — НЕ (ГОСТ 2.743).</p>
      <div className="table-wrap">
        <table className="table table--truth">
          <caption className="hint" style={{ textAlign: "left" }}>
            Таблица истинности: щёлкните строку, чтобы подать её значения на входы
          </caption>
          <thead>
            <tr>
              <th>A</th>
              <th>B</th>
              <th>C</th>
              <th>F</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ row, values, result }) => {
              const current = VARIABLES.every((name) => values[name] === inputs[name]);
              return (
                <tr key={row} className={current ? "is-current" : undefined} onClick={() => setInputs(values)}>
                  <td>{values.A}</td>
                  <td>{values.B}</td>
                  <td>{values.C}</td>
                  <td className={result ? "is-one" : undefined}>{result}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mono-note">СДНФ: F = {sdnf}</p>
    </div>
  );

  const panel = (
    <>
      <div className="field">
        <label htmlFor="logic-preset">Пример</label>
        <select id="logic-preset" className="select" value={preset} onChange={(event) => choosePreset(event.target.value)}>
          {Object.entries(PRESETS).map(([id, item]) => (
            <option key={id} value={id}>
              {item.title}
            </option>
          ))}
          <option value={CUSTOM}>Своё выражение</option>
        </select>
        <p className="hint">
          {preset === CUSTOM ? "Операции: and, or, xor, not и скобки. Переменные A, B, C." : PRESETS[preset].note}
        </p>
      </div>
      <div className="field">
        <label htmlFor="logic-expression">Выражение F(A, B, C)</label>
        <input
          id="logic-expression"
          className={`input${parsed.error ? " input--invalid" : ""}`}
          value={expression}
          spellCheck={false}
          autoComplete="off"
          onChange={(event) => {
            setPreset(CUSTOM);
            setExpression(event.target.value);
          }}
        />
        {parsed.error ? (
          <div>
            <Chip tone="bad">{parsed.error}</Chip>
          </div>
        ) : null}
      </div>
      <div className="field">
        <span className="field__label">Входы (нажмите, чтобы переключить)</span>
        <div className="toggles">
          {VARIABLES.map((name) => (
            <button
              key={name}
              type="button"
              className="button"
              aria-pressed={inputs[name] === 1}
              onClick={() => setInputs({ ...inputs, [name]: inputs[name] ? 0 : 1 })}
            >
              {name} = {inputs[name]}
            </button>
          ))}
        </div>
      </div>
      <p className="hint">Разбор выражения и схема строятся в браузере.</p>
    </>
  );

  return (
    <ModulePage
      path="logic"
      title="Булева алгебра: от условия в коде к логической схеме"
      subtitle="Выражение превращается в схему из элементов И, ИЛИ, НЕ. Переключайте входы A, B, C: провода со значением 1 подсвечиваются."
      content={content}
      code={code}
      formula={
        <>
          <Tex tex="\overline{A \land B} = \overline{A} \lor \overline{B}" block />
          <Tex tex="S = A \oplus B,\quad P = A \land B" block />
        </>
      }
      scene={scene}
      metrics={metrics}
      panel={panel}
    />
  );
}
