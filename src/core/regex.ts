import { EMPTY_SET, EPSILON } from "./schema";
import type { Nfa, Result } from "./types";

/** Course regex syntax: `+` or `|` = union, juxtaposition = concat, `*` = star, ε, ∅, parentheses. */
export type Regex =
  | { readonly kind: "empty" }
  | { readonly kind: "eps" }
  | { readonly kind: "sym"; readonly sym: string }
  | { readonly kind: "union"; readonly left: Regex; readonly right: Regex }
  | { readonly kind: "concat"; readonly left: Regex; readonly right: Regex }
  | { readonly kind: "star"; readonly inner: Regex };

export const EMPTY: Regex = { kind: "empty" };
export const EPS: Regex = { kind: "eps" };
export const sym = (s: string): Regex => ({ kind: "sym", sym: s });

class RegexSyntaxError extends Error {}

export function parseRegex(text: string, alphabet: readonly string[]): Result<Regex> {
  const tokens = [...text].map((c, i) => ({ c, pos: i + 1 })).filter((t) => t.c.trim() !== "");
  if (tokens.length === 0) {
    return { ok: false, errors: [`the regex is empty; write ${EPSILON} for the empty string or ${EMPTY_SET} for the empty language`] };
  }
  const symbols = new Set(alphabet);
  let i = 0;
  const peek = () => tokens[i]?.c;
  const fail = (message: string): never => {
    throw new RegexSyntaxError(message);
  };
  const isUnion = (c: string | undefined) => c === "+" || c === "|";

  const parseUnion = (): Regex => {
    let r = parseConcat();
    while (isUnion(peek())) {
      i++;
      r = { kind: "union", left: r, right: parseConcat() };
    }
    return r;
  };
  const parseConcat = (): Regex => {
    let r = parseStar();
    while (i < tokens.length && peek() !== ")" && !isUnion(peek())) r = { kind: "concat", left: r, right: parseStar() };
    return r;
  };
  const parseStar = (): Regex => {
    let r = parseAtom();
    while (peek() === "*") {
      i++;
      r = { kind: "star", inner: r };
    }
    return r;
  };
  const parseAtom = (): Regex => {
    const t = tokens[i] ?? fail("unexpected end of regex (an operator is missing its right-hand side)");
    i++;
    if (t.c === "(") {
      const r = parseUnion();
      if (peek() !== ")") fail(`missing ')' for '(' at position ${t.pos}`);
      i++;
      return r;
    }
    if (t.c === EPSILON) return EPS;
    if (t.c === EMPTY_SET) return EMPTY;
    if (symbols.has(t.c)) return sym(t.c);
    if ("+|*)".includes(t.c)) return fail(`unexpected '${t.c}' at position ${t.pos}`);
    return fail(`'${t.c}' at position ${t.pos} is not in the alphabet {${alphabet.join(", ")}}`);
  };

  try {
    const r = parseUnion();
    if (i < tokens.length) fail(`unexpected '${tokens[i].c}' at position ${tokens[i].pos}`);
    return { ok: true, value: r };
  } catch (e) {
    if (e instanceof RegexSyntaxError) return { ok: false, errors: [e.message] };
    throw e;
  }
}

/** Prints with minimal parentheses; output always re-parses to an equal language. */
export function printRegex(r: Regex): string {
  const go = (node: Regex, minPrec: number): string => {
    const [text, prec] = render(node);
    return prec < minPrec ? `(${text})` : text;
  };
  const render = (node: Regex): [string, number] => {
    switch (node.kind) {
      case "empty":
        return [EMPTY_SET, 3];
      case "eps":
        return [EPSILON, 3];
      case "sym":
        return [node.sym, 3];
      case "union":
        return [`${go(node.left, 0)}+${go(node.right, 0)}`, 0];
      case "concat":
        return [`${go(node.left, 1)}${go(node.right, 1)}`, 1];
      case "star":
        return [`${go(node.inner, 2)}*`, 2];
    }
  };
  return go(r, 0);
}

export function nullable(r: Regex): boolean {
  switch (r.kind) {
    case "eps":
    case "star":
      return true;
    case "union":
      return nullable(r.left) || nullable(r.right);
    case "concat":
      return nullable(r.left) && nullable(r.right);
    default:
      return false;
  }
}

/** Simplifying constructors: keep state-elimination output readable. */
export function union(a: Regex, b: Regex): Regex {
  if (a.kind === "empty") return b;
  if (b.kind === "empty") return a;
  if (printRegex(a) === printRegex(b)) return a;
  if (a.kind === "eps" && nullable(b)) return b;
  if (b.kind === "eps" && nullable(a)) return a;
  return { kind: "union", left: a, right: b };
}

export function concat(a: Regex, b: Regex): Regex {
  if (a.kind === "empty" || b.kind === "empty") return EMPTY;
  if (a.kind === "eps") return b;
  if (b.kind === "eps") return a;
  return { kind: "concat", left: a, right: b };
}

export function star(r: Regex): Regex {
  if (r.kind === "empty" || r.kind === "eps") return EPS;
  if (r.kind === "star") return r;
  if (r.kind === "union" && r.left.kind === "eps") return star(r.right);
  if (r.kind === "union" && r.right.kind === "eps") return star(r.left);
  return { kind: "star", inner: r };
}

/** Thompson's construction: one start state, one accept state. */
export function regexToNfa(r: Regex, alphabet: readonly string[]): Nfa {
  const symIndex = new Map(alphabet.map((a, i) => [a, i]));
  const delta: number[][][] = [];
  const eps: number[][] = [];
  const newState = () => {
    delta.push(alphabet.map(() => []));
    eps.push([]);
    return delta.length - 1;
  };
  const build = (node: Regex): [number, number] => {
    if (node.kind === "concat") {
      const [a1, a2] = build(node.left);
      const [b1, b2] = build(node.right);
      eps[a2].push(b1);
      return [a1, b2];
    }
    const s = newState();
    const e = newState();
    switch (node.kind) {
      case "eps":
        eps[s].push(e);
        break;
      case "sym":
        delta[s][symIndex.get(node.sym)!].push(e);
        break;
      case "union": {
        const [a1, a2] = build(node.left);
        const [b1, b2] = build(node.right);
        eps[s].push(a1, b1);
        eps[a2].push(e);
        eps[b2].push(e);
        break;
      }
      case "star": {
        const [a1, a2] = build(node.inner);
        eps[s].push(a1, e);
        eps[a2].push(a1, e);
        break;
      }
    }
    return [s, e];
  };
  const [start, end] = build(r);
  return {
    alphabet: [...alphabet],
    names: delta.map((_, i) => `n${i}`),
    start,
    accept: delta.map((_, i) => i === end),
    delta,
    eps,
  };
}
