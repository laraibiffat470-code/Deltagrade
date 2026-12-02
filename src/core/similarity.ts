import { complete, trim } from "./dfa";
import { minimize } from "./minimize";
import { determinize } from "./nfa";
import { parseAutomaton, toDfa, toNfa, type MachineJson } from "./schema";
import type { Dfa } from "./types";

export interface SubmissionForSimilarity {
  /** One entry per student (e.g. their latest submission). */
  readonly student: string;
  readonly payload: unknown;
  readonly correct: boolean;
}

export interface SimilarityFlag {
  readonly students: readonly string[];
  readonly reason: string;
}

/** Same columns in sorted-alphabet order, so symbol order in the file does not matter. */
function sortAlphabet(d: Dfa): Dfa {
  const order = d.alphabet.map((a, i) => [a, i] as const).sort(([x], [y]) => (x < y ? -1 : 1));
  return { ...d, alphabet: order.map(([a]) => a), delta: d.delta.map((row) => order.map(([, i]) => row[i])) };
}

function machineDfa(m: MachineJson): Dfa | null {
  if (m.type === "dfa") return toDfa(m);
  const d = determinize(toNfa(m));
  return d.ok ? d.value : null;
}

/**
 * Structure of the answer with state names erased: BFS-renumbered reachable states.
 * Equal keys ⇔ isomorphic automata (renamed copies). Regexes and grammars compare by normalised text.
 */
export function structureKey(payload: unknown): string | null {
  const parsed = parseAutomaton(payload);
  if (!parsed.ok) return null;
  const a = parsed.value;
  if (a.type === "regex") return `regex:${a.regex.replace(/\s+/g, "").replaceAll("|", "+")}`;
  if (a.type === "cfg") {
    const rules = a.productions.split(/[\n;]/).map((l) => l.replace(/\s+/g, "")).filter(Boolean).sort();
    return `cfg:${a.start}:${rules.join(";")}`;
  }
  const d = machineDfa(a);
  if (!d) return null;
  const t = trim(sortAlphabet(d));
  return `${a.type}:${JSON.stringify([t.accept, t.delta])}`;
}

/** True when the automaton has redundant states (more than its minimal DFA). */
export function isNonMinimal(payload: unknown): boolean {
  const parsed = parseAutomaton(payload);
  if (!parsed.ok || (parsed.value.type !== "dfa" && parsed.value.type !== "nfa")) return false;
  const d = machineDfa(parsed.value);
  return d !== null && complete(trim(d)).names.length > minimize(d).names.length;
}

/** Editor positions with names erased; identical layouts suggest a copied file. */
export function layoutKey(payload: unknown): string | null {
  const parsed = parseAutomaton(payload);
  if (!parsed.ok || (parsed.value.type !== "dfa" && parsed.value.type !== "nfa") || !parsed.value.layout) return null;
  const points = Object.values(parsed.value.layout).map((p) => `${Math.round(p.x)},${Math.round(p.y)}`);
  return points.length >= 3 ? points.sort().join(";") : null;
}

function groups(items: readonly SubmissionForSimilarity[], key: (s: SubmissionForSimilarity) => string | null) {
  const byKey = new Map<string, SubmissionForSimilarity[]>();
  for (const s of items) {
    const k = key(s);
    if (k !== null) byKey.set(k, [...(byKey.get(k) ?? []), s]);
  }
  return [...byKey.values()].filter((g) => new Set(g.map((s) => s.student)).size > 1);
}

/**
 * Flags students whose answers are suspiciously identical. Correct minimal answers are always
 * isomorphic to each other, so identical structure is only flagged when it is wrong or non-minimal.
 */
export function findSimilar(items: readonly SubmissionForSimilarity[]): SimilarityFlag[] {
  const flags: SimilarityFlag[] = [];
  for (const g of groups(items, (s) => structureKey(s.payload))) {
    const students = [...new Set(g.map((s) => s.student))];
    if (g.some((s) => !s.correct)) flags.push({ students, reason: "identical wrong answer (same structure, states possibly renamed)" });
    else if (isNonMinimal(g[0].payload)) flags.push({ students, reason: "identical non-minimal automaton (same redundant states)" });
  }
  for (const g of groups(items, (s) => layoutKey(s.payload))) {
    flags.push({ students: [...new Set(g.map((s) => s.student))], reason: "identical state positions in the editor (likely a copied file)" });
  }
  return flags;
}
