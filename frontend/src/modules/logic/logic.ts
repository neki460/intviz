export type Variable = "A" | "B" | "C";
export type Inputs = Record<Variable, 0 | 1>;

export type Node =
  | { type: "var"; name: Variable }
  | { type: "const"; value: 0 | 1 }
  | { type: "not"; args: [Node] }
  | { type: "and" | "or" | "xor"; args: [Node, Node] };

const ALIASES: [RegExp, string][] = [
  [/&&?/g, " and "],
  [/\|\|?/g, " or "],
  [/[!¬~]/g, " not "],
  [/\^/g, " xor "],
  [/\(/g, " ( "],
  [/\)/g, " ) "],
];

/** Разбор выражения: приоритет not > and > xor > or, поддерживаются &, |, !, ^ и скобки. */
export function parse(source: string): Node {
  let normalized = source;
  for (const [pattern, replacement] of ALIASES) {
    normalized = normalized.replace(pattern, replacement);
  }
  const tokens = normalized.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    throw new Error("Введите выражение");
  }
  let position = 0;
  const peek = () => (tokens[position] ?? "").toLowerCase();

  const atom = (): Node => {
    const token = tokens[position++];
    if (token === undefined) {
      throw new Error("Выражение оборвалось");
    }
    const upper = token.toUpperCase();
    if (upper === "NOT") {
      return { type: "not", args: [atom()] };
    }
    if (token === "(") {
      const inner = parseOr();
      if (tokens[position++] !== ")") {
        throw new Error("Не хватает закрывающей скобки");
      }
      return inner;
    }
    if (upper === "A" || upper === "B" || upper === "C") {
      return { type: "var", name: upper };
    }
    if (token === "0" || token === "1") {
      return { type: "const", value: token === "1" ? 1 : 0 };
    }
    throw new Error(`Непонятный символ «${token}»`);
  };

  const binary = (next: () => Node, operator: "and" | "or" | "xor") => (): Node => {
    let left = next();
    while (peek() === operator) {
      position += 1;
      left = { type: operator, args: [left, next()] };
    }
    return left;
  };
  const parseAnd = binary(atom, "and");
  const parseXor = binary(parseAnd, "xor");
  const parseOr = binary(parseXor, "or");

  const tree = parseOr();
  if (position < tokens.length) {
    throw new Error(`Лишний символ «${tokens[position]}»`);
  }
  return tree;
}

export function evaluate(node: Node, inputs: Inputs): 0 | 1 {
  switch (node.type) {
    case "var":
      return inputs[node.name];
    case "const":
      return node.value;
    case "not":
      return evaluate(node.args[0], inputs) ? 0 : 1;
    case "and":
      return (evaluate(node.args[0], inputs) & evaluate(node.args[1], inputs)) as 0 | 1;
    case "or":
      return (evaluate(node.args[0], inputs) | evaluate(node.args[1], inputs)) as 0 | 1;
    case "xor":
      return (evaluate(node.args[0], inputs) ^ evaluate(node.args[1], inputs)) as 0 | 1;
  }
}

export function inputsForRow(row: number): Inputs {
  return { A: ((row >> 2) & 1) as 0 | 1, B: ((row >> 1) & 1) as 0 | 1, C: (row & 1) as 0 | 1 };
}

export interface Placed {
  node: Node;
  depth: number;
  row: number;
  value: 0 | 1;
  children: Placed[];
}

/** Раскладка схемы: листья по строкам, элемент — в столбце по глубине, по высоте — среднее детей. */
export function layout(tree: Node, inputs: Inputs): { root: Placed; leaves: number; gates: number } {
  let leaves = 0;
  let gates = 0;
  const place = (node: Node): Placed => {
    if (node.type === "var" || node.type === "const") {
      return { node, depth: 0, row: leaves++, value: evaluate(node, inputs), children: [] };
    }
    gates += 1;
    const children = node.args.map(place);
    return {
      node,
      depth: 1 + Math.max(...children.map((child) => child.depth)),
      row: children.reduce((sum, child) => sum + child.row, 0) / children.length,
      value: evaluate(node, inputs),
      children,
    };
  };
  const root = place(tree);
  return { root, leaves, gates };
}
