// Evaluation 2, EXPLORATORY (post hoc, not pre-registered): why did partial credit disagree with the marker, and
// which alternative partial-credit measures would track the marker better? Same 30 submissions, same marks.
// Usage: npm run eval:explore -- <marks.csv> <reference.json>   → writes explore.csv and explore.md next to marks.csv
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { complete } from "../../src/core/dfa";
import { findCounterexample } from "../../src/core/equivalence";
import { compile } from "../../src/core/grade";
import { minimize } from "../../src/core/minimize";
import { parseAutomaton, toDfa, type DfaJson } from "../../src/core/schema";
import { toCsv } from "../../src/core/csv";
import type { Dfa } from "../../src/core/types";
import { NONE } from "../../src/core/types";
import { pearson, spearman } from "../stats";

const LENGTH = 12; // the grader's default partialCreditLength

/** Per word length: [both accept, only reference accepts, only submission accepts, both reject]. */
export function confusionByLength(reference: Dfa, submission: Dfa, maxLength: number): [number, number, number, number][] {
  const r = complete(reference);
  const s = complete(submission);
  const w = s.names.length;
  let counts = new Map([[r.start * w + s.start, 1]]);
  const out: [number, number, number, number][] = [];
  for (let len = 0; len <= maxLength; len++) {
    const c: [number, number, number, number] = [0, 0, 0, 0];
    for (const [pair, n] of counts) {
      const ra = r.accept[Math.floor(pair / w)];
      const sa = s.accept[pair % w];
      c[ra && sa ? 0 : ra ? 1 : sa ? 2 : 3] += n;
    }
    out.push(c);
    const next = new Map<number, number>();
    for (const [pair, n] of counts) {
      for (let a = 0; a < r.alphabet.length; a++) {
        const to = r.delta[Math.floor(pair / w)][a] * w + s.delta[pair % w][a];
        next.set(to, (next.get(to) ?? 0) + n);
      }
    }
    counts = next;
  }
  return out;
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** The grader's measure without the cap: share of words of each length classified alike, averaged over lengths. */
export const rawAgreement = (c: [number, number, number, number][]) => avg(c.map(([tp, fn, fp, tn]) => (tp + tn) / (tp + fn + fp + tn)));

/** Balanced agreement: per length, the mean of "share of the right words accepted" and "share of the wrong words rejected". */
export const balancedAgreement = (c: [number, number, number, number][]) =>
  avg(
    c.map(([tp, fn, fp, tn]) => {
      const parts = [...(tp + fn ? [tp / (tp + fn)] : []), ...(fp + tn ? [tn / (fp + tn)] : [])];
      return avg(parts);
    }),
  );

/** Jaccard similarity of the two languages restricted to words of length ≤ maxLength. */
export const jaccard = (c: [number, number, number, number][]) => {
  const [tp, fn, fp] = c.reduce((s, x) => [s[0] + x[0], s[1] + x[1], s[2] + x[2]], [0, 0, 0]);
  return tp + fn + fp === 0 ? 1 : tp / (tp + fn + fp);
};

/**
 * Fewest edits that make the drawn DFA correct, up to `limit` (Infinity if more are needed). One edit = toggle a
 * state's accepting flag, or point one transition at another state or at "nowhere" (missing transitions reject).
 * This is the DFA edit distance of Alur et al. (IJCAI 2013) without adding/removing states.
 */
export function editDistance(reference: Dfa, drawn: Dfa, limit: number): number {
  const ref = minimize(reference);
  const n = drawn.names.length;
  const k = drawn.alphabet.length;
  const edits: ((d: { accept: boolean[]; delta: number[][] }) => void)[] = [];
  for (let q = 0; q < n; q++) edits.push((d) => void (d.accept[q] = !d.accept[q]));
  for (let q = 0; q < n; q++) {
    for (let a = 0; a < k; a++) {
      for (const to of [NONE, ...Array.from({ length: n }, (_, i) => i)]) {
        if (to !== drawn.delta[q][a]) edits.push((d) => void (d.delta[q][a] = to));
      }
    }
  }
  // Cheap filter before the exact check: membership of every word up to length 8.
  const words: number[][] = [[]];
  for (let i = 0; i < words.length && words[i].length < 8; i++) for (let a = 0; a < k; a++) words.push([...words[i], a]);
  const accepts = (m: { start: number; accept: readonly boolean[]; delta: readonly (readonly number[])[] }, w: number[]) => {
    let q = m.start;
    for (const a of w) if ((q = q === NONE ? NONE : m.delta[q][a]) === NONE) return false;
    return m.accept[q];
  };
  const target = words.map((w) => accepts(ref, w));
  const isCorrect = (d: { accept: boolean[]; delta: number[][] }) => {
    const m = { ...drawn, accept: d.accept, delta: d.delta };
    return words.every((w, i) => accepts(m, w) === target[i]) && findCounterexample(ref, minimize(m)) === null;
  };
  const search = (from: number, depth: number, d: { accept: boolean[]; delta: number[][] }): boolean => {
    if (depth === 0) return isCorrect(d);
    for (let e = from; e < edits.length; e++) {
      const copy = { accept: [...d.accept], delta: d.delta.map((row) => [...row]) };
      edits[e](copy);
      if (search(e + 1, depth - 1, copy)) return true;
    }
    return false;
  };
  const start = { accept: [...drawn.accept], delta: drawn.delta.map((row) => [...row]) };
  for (let depth = 0; depth <= limit; depth++) if (search(0, depth, start)) return depth;
  return Infinity;
}

const isMain = process.argv[1]?.endsWith("explore.ts");
if (isMain) {
  const [marksPath, referencePath] = process.argv.slice(2);
  if (!marksPath || !referencePath) {
    process.stderr.write("usage: npm run eval:explore -- <marks.csv> <reference.json>\n");
    process.exit(2);
  }
  const reference = parseAutomaton(JSON.parse(readFileSync(referencePath, "utf8")));
  if (!reference.ok || reference.value.type === "cfg") throw new Error("reference must be an automaton or regex");
  const refDfa = compile(reference.value);
  if (!refDfa.ok) throw new Error(refDfa.errors.join("; "));
  const rows = readFileSync(marksPath, "utf8")
    .split(/\r?\n/)
    .slice(1)
    .filter((l) => l.trim())
    .map((line) => {
      const [id, mark, file] = line.split(",").map((s) => s.trim());
      const answer = parseAutomaton(JSON.parse(readFileSync(join(dirname(marksPath), file), "utf8")));
      if (!answer.ok || answer.value.type !== "dfa") throw new Error(`${id}: exploratory analysis expects DFA answers`);
      const drawn = toDfa(answer.value as DfaJson);
      const c = confusionByLength(refDfa.value, drawn, LENGTH);
      const ed = editDistance(refDfa.value, drawn, 3);
      return { id, mark: Number(mark), raw: rawAgreement(c), balanced: balancedAgreement(c), jaccard: jaccard(c), edits: ed };
    });
  const marks = rows.map((r) => r.mark);
  const editScore = rows.map((r) => -(Number.isFinite(r.edits) ? r.edits : 4));
  const share = confusionByLength(refDfa.value, refDfa.value, LENGTH).map(([tp, , , tn]) => tp / (tp + tn));
  const measures: [string, number[]][] = [
    ["Raw agreement (the grader's measure, uncapped)", rows.map((r) => r.raw)],
    ["Balanced agreement", rows.map((r) => r.balanced)],
    ["Jaccard similarity of the languages (length ≤ 12)", rows.map((r) => r.jaccard)],
    ["DFA edit distance (fewer edits = higher; ≥4 counted as 4)", editScore],
  ];
  const outDir = dirname(marksPath);
  writeFileSync(
    join(outDir, "explore.csv"),
    toCsv(
      ["anon_id", "marker", "raw_agreement", "balanced_agreement", "jaccard", "edit_distance"],
      rows.map((r) => [r.id, r.mark, r.raw.toFixed(4), r.balanced.toFixed(4), r.jaccard.toFixed(4), Number.isFinite(r.edits) ? r.edits : ">3"]),
    ),
  );
  const wrong = rows.filter((r) => r.raw < 1);
  const md = [
    "# Evaluation 2, exploratory analysis (post hoc)",
    "",
    "Not pre-registered: chosen after seeing the pre-registered result. Same 30 submissions and marks.",
    "",
    `Share of words in the reference language, by length 0…${LENGTH}: ${share.map((x) => (x * 100).toFixed(0) + "%").join(", ")}.`,
    `Uncapped raw agreement of the ${wrong.length} wrong answers: min ${Math.min(...wrong.map((r) => r.raw)).toFixed(3)}, ` +
      `max ${Math.max(...wrong.map((r) => r.raw)).toFixed(3)} (cap 0.800).`,
    "",
    "| Measure | Pearson r | Spearman ρ | Spearman ρ, wrong answers only |",
    "|---|---|---|---|",
    ...measures.map(([name, xs]) => {
      const w = rows.map((r, i) => [r.raw < 1, xs[i], r.mark] as const).filter(([isWrong]) => isWrong);
      return `| ${name} | ${pearson(marks, xs).toFixed(3)} | ${spearman(marks, xs).toFixed(3)} | ${spearman(w.map((x) => x[2]), w.map((x) => x[1])).toFixed(3)} |`;
    }),
    "",
    "| id | marker | raw | balanced | Jaccard | edits |",
    "|---|---|---|---|---|---|",
    ...rows.map((r) => `| ${r.id} | ${r.mark} | ${r.raw.toFixed(3)} | ${r.balanced.toFixed(3)} | ${r.jaccard.toFixed(3)} | ${Number.isFinite(r.edits) ? r.edits : ">3"} |`),
    "",
  ].join("\n");
  writeFileSync(join(outDir, "explore.md"), md);
  process.stdout.write(md);
}
