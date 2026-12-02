import { EMPTY_SET, EPSILON } from "./schema";
import type { Result } from "./types";

/** A context-free grammar: each nonterminal maps to its alternatives (ε is the empty sequence). */
export interface Grammar {
  readonly start: string;
  readonly rules: ReadonlyMap<string, readonly (readonly string[])[]>;
}

export const MAX_ALTERNATIVES = 200;
/** Cap on strings derived per nonterminal, so a wide grammar cannot exhaust the grader. */
export const MAX_STRINGS = 100_000;
const ARROW = /->|→|::=/;
const RESERVED = new Set([EPSILON, EMPTY_SET, "|", "(", ")", "*", "+", "-", ">", ","]);

/**
 * Parses rules like `S -> aSb | ε`, one per line (or `;`-separated).
 * Nonterminals are the single-character left sides; every other right-side character must be in the alphabet.
 */
export function parseGrammar(text: string, start: string, alphabet: readonly string[]): Result<Grammar> {
  const errors: string[] = [];
  const lines = text
    .split(/[\n;]/)
    .map((l) => l.trim())
    .filter(Boolean);
  const heads: { line: string; lhs: string; rhs: string }[] = [];
  for (const line of lines) {
    const parts = line.split(ARROW);
    if (parts.length !== 2) {
      errors.push(`"${line}" is not a rule; write it like S -> aSb | ε`);
      continue;
    }
    const lhs = parts[0].trim();
    if ([...lhs].length !== 1) errors.push(`the left side "${lhs}" must be a single nonterminal character`);
    else if (alphabet.includes(lhs)) errors.push(`'${lhs}' is in the alphabet, so it cannot be a nonterminal`);
    else if (RESERVED.has(lhs)) errors.push(`'${lhs}' cannot be a nonterminal`);
    else heads.push({ line, lhs, rhs: parts[1] });
  }
  if (lines.length === 0) errors.push("the grammar has no rules");

  const nonterminals = new Set(heads.map((h) => h.lhs));
  const rules = new Map<string, string[][]>();
  let count = 0;
  for (const { line, lhs, rhs } of heads) {
    for (const alt of rhs.split("|")) {
      const chars = [...alt].filter((c) => c.trim() !== "");
      if (chars.length === 0) {
        errors.push(`empty alternative in "${line}"; write ${EPSILON} for the empty string`);
        continue;
      }
      const symbols = chars.filter((c) => c !== EPSILON);
      for (const c of symbols) {
        if (!nonterminals.has(c) && !alphabet.includes(c)) {
          errors.push(`'${c}' in "${line}" is not in the alphabet and has no rule of its own`);
        }
      }
      rules.set(lhs, [...(rules.get(lhs) ?? []), symbols]);
      count++;
    }
  }
  if (count > MAX_ALTERNATIVES) errors.push(`the grammar has more than ${MAX_ALTERNATIVES} alternatives`);
  if (heads.length && !nonterminals.has(start)) errors.push(`the start symbol '${start}' has no rule`);
  return errors.length ? { ok: false, errors } : { ok: true, value: { start, rules } };
}

/**
 * All terminal strings of length ≤ maxLen derivable from each nonterminal, by fixed-point iteration.
 * Terminates because every set is finite and only grows.
 * shortcut: lengths count UTF-16 units, so a non-BMP alphabet symbol would count as 2; fine for course alphabets.
 */
export function generate(g: Grammar, maxLen: number): Result<ReadonlyMap<string, ReadonlySet<string>>> {
  const lang = new Map([...g.rules.keys()].map((n) => [n, new Set<string>()]));
  for (let changed = true; changed; ) {
    changed = false;
    for (const [nt, alternatives] of g.rules) {
      const target = lang.get(nt)!;
      for (const alt of alternatives) {
        let partial: string[] = [""];
        for (const symbol of alt) {
          const options = lang.get(symbol) ?? [symbol];
          const next = new Set<string>();
          for (const w of partial) for (const v of options) if (w.length + v.length <= maxLen) next.add(w + v);
          partial = [...next];
          if (partial.length === 0) break;
        }
        for (const w of partial) {
          if (!target.has(w)) {
            target.add(w);
            changed = true;
          }
        }
        if (target.size > MAX_STRINGS) {
          return { ok: false, errors: [`the grammar generates too many strings up to length ${maxLen}; use a smaller bound`] };
        }
      }
    }
  }
  return { ok: true, value: lang };
}

/** Orders words by length, then symbol by symbol in alphabet order. */
export function shortlex(alphabet: readonly string[]): (x: string, y: string) => number {
  const rank = new Map(alphabet.map((a, i) => [a, i]));
  return (x, y) => {
    if (x.length !== y.length) return x.length - y.length;
    for (let i = 0; i < x.length; i++) {
      if (x[i] !== y[i]) return (rank.get(x[i]) ?? 0) - (rank.get(y[i]) ?? 0);
    }
    return 0;
  };
}
