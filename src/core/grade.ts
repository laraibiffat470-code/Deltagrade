import { z } from "zod";
import { generate, parseGrammar, shortlex, type Grammar } from "./cfg";
import { missingTransitions } from "./dfa";
import { stateHint } from "./hints";
import { agreementByLength, findCounterexample, type Counterexample } from "./equivalence";
import { minimize } from "./minimize";
import { determinize } from "./nfa";
import { parseRegex, regexToNfa } from "./regex";
import { EPSILON, parseAutomaton, toDfa, toNfa, type AutomatonJson } from "./schema";

type CfgJson = Extract<AutomatonJson, { type: "cfg" }>;
import type { Dfa, Result } from "./types";

export const gradeSettingsSchema = z.object({
  /** Which kind of answer the exercise asks for. "nfa" also accepts a DFA. */
  answerType: z.enum(["dfa", "nfa", "regex", "cfg"]).optional(),
  /** Grammar answers are compared on all strings up to this length. */
  cfgBound: z.number().int().min(1).max(12).default(8),
  requireComplete: z.boolean().default(false),
  maxStates: z.number().int().positive().optional(),
  partialCreditLength: z.number().int().min(0).max(20).default(12),
  /** Highest score a non-equivalent (or rule-breaking) answer can get. */
  partialCreditCap: z.number().min(0).max(1).default(0.8),
});
export type GradeSettings = z.input<typeof gradeSettingsSchema>;

export interface GradeResult {
  readonly correct: boolean;
  /** 0..1 */
  readonly score: number;
  readonly counterexample: Counterexample | null;
  /** Agreement ratio for each word length 0..partialCreditLength. */
  readonly agreementByLength: readonly number[];
  /** Exercise rules the answer breaks (it may still define the right language). */
  readonly violations: readonly string[];
  /** Why the answer could not be graded at all. */
  readonly errors: readonly string[];
  /** Set for grammar answers: they were compared only on strings up to this length. */
  readonly boundedTo?: number;
  /** For DFA answers: which of the student's states is involved in the counterexample. */
  readonly hint?: string;
}

const failed = (errors: string[]): GradeResult => ({
  correct: false,
  score: 0,
  counterexample: null,
  agreementByLength: [],
  violations: [],
  errors,
});

/** Any regular-language answer to a DFA. */
export function compile(answer: AutomatonJson): Result<Dfa> {
  switch (answer.type) {
    case "dfa":
      return { ok: true, value: toDfa(answer) };
    case "nfa":
      return determinize(toNfa(answer));
    case "regex": {
      const parsed = parseRegex(answer.regex, answer.alphabet);
      return parsed.ok ? determinize(regexToNfa(parsed.value, answer.alphabet)) : parsed;
    }
    case "cfg":
      return { ok: false, errors: ["grammar answers are graded by bounded checking, not by this function"] };
  }
}

function ruleViolations(answer: AutomatonJson, settings: Settings): string[] {
  if (answer.type !== "dfa" && answer.type !== "nfa") return [];
  const violations: string[] = [];
  if (settings.maxStates !== undefined && answer.states.length > settings.maxStates) {
    violations.push(`use at most ${settings.maxStates} states (you used ${answer.states.length})`);
  }
  if (settings.requireComplete && answer.type === "dfa") {
    const missing = missingTransitions(toDfa(answer));
    if (missing.length) {
      const list = missing.map((m) => `${m.state} on '${m.symbol}'`).join(", ");
      violations.push(`the DFA must be complete; missing transitions: ${list}`);
    }
  }
  return violations;
}

const sameSet = (x: readonly string[], y: readonly string[]) =>
  x.length === y.length && x.every((s) => y.includes(s));

type Settings = z.output<typeof gradeSettingsSchema>;

function scored(counterexample: Counterexample | null, agreement: number[], violations: string[], settings: Settings) {
  const partial = Math.min(settings.partialCreditCap, agreement.reduce((x, y) => x + y, 0) / agreement.length);
  const equivalent = counterexample === null;
  const correct = equivalent && violations.length === 0;
  return {
    correct,
    score: correct ? 1 : equivalent ? settings.partialCreditCap : partial,
    counterexample,
    agreementByLength: agreement,
    violations,
    errors: [],
  };
}

function bounded(g: Grammar, n: number): Result<ReadonlySet<string>> {
  const lang = generate(g, n);
  return lang.ok ? { ok: true, value: lang.value.get(g.start)! } : lang;
}

/** Grammar equivalence is undecidable: compare the strings both generate up to length `cfgBound`. */
function gradeGrammars(refGrammar: Grammar, sub: CfgJson, settings: Settings): GradeResult {
  const subGrammar = parseGrammar(sub.productions, sub.start, sub.alphabet);
  if (!subGrammar.ok) return failed(subGrammar.errors);
  const n = settings.cfgBound;
  const R = bounded(refGrammar, n);
  if (!R.ok) return failed(R.errors.map((e) => `reference answer is invalid: ${e}`));
  const S = bounded(subGrammar.value, n);
  if (!S.ok) return failed(S.errors);

  const diff = [...[...R.value].filter((w) => !S.value.has(w)), ...[...S.value].filter((w) => !R.value.has(w))];
  diff.sort(shortlex(sub.alphabet));
  const k = sub.alphabet.length;
  const agreement = Array.from({ length: n + 1 }, (_, len) => 1 - diff.filter((w) => w.length === len).length / k ** len);
  const counterexample = diff.length ? { word: diff[0], shouldAccept: R.value.has(diff[0]) } : null;
  return { ...scored(counterexample, agreement, [], settings), boundedTo: n };
}

export function grade(reference: unknown, submission: unknown, rawSettings: GradeSettings = {}): GradeResult {
  const settings = gradeSettingsSchema.parse(rawSettings);
  const ref = parseAutomaton(reference);
  if (!ref.ok) return failed(ref.errors.map((e) => `reference answer is invalid: ${e}`));
  const refCompiled =
    ref.value.type === "cfg" ? parseGrammar(ref.value.productions, ref.value.start, ref.value.alphabet) : compile(ref.value);
  if (!refCompiled.ok) return failed(refCompiled.errors.map((e) => `reference answer is invalid: ${e}`));
  const sub = parseAutomaton(submission);
  if (!sub.ok) return failed(sub.errors);

  const allowed = settings.answerType === "nfa" ? ["nfa", "dfa"] : settings.answerType ? [settings.answerType] : null;
  if (allowed && !allowed.includes(sub.value.type)) {
    return failed([`this exercise asks for a ${settings.answerType!.toUpperCase()}, but you submitted a ${sub.value.type.toUpperCase()}`]);
  }
  if (!sameSet(ref.value.alphabet, sub.value.alphabet)) {
    return failed([
      `your alphabet {${sub.value.alphabet.join(", ")}} differs from the exercise alphabet {${ref.value.alphabet.join(", ")}}`,
    ]);
  }
  if ((ref.value.type === "cfg") !== (sub.value.type === "cfg")) {
    return failed(["grammars can only be compared with grammars, and automata or regexes with automata or regexes"]);
  }
  if (sub.value.type === "cfg") return gradeGrammars(refCompiled.value as Grammar, sub.value, settings);

  const subDfa = compile(sub.value);
  if (!subDfa.ok) return failed(subDfa.errors);
  const r = minimize(refCompiled.value as Dfa);
  const s = minimize(subDfa.value);
  const agreement = agreementByLength(r, s, settings.partialCreditLength);
  const cex = findCounterexample(r, s);
  const result = scored(cex, agreement, ruleViolations(sub.value, settings), settings);
  // Hints name the student's own states, so they use the DFA as drawn (not minimized).
  return cex && sub.value.type === "dfa" ? { ...result, hint: stateHint(r, toDfa(sub.value), cex) } : result;
}

const show = (word: string) => (word === "" ? `the empty word ${EPSILON}` : `"${word}"`);

/** Student-facing feedback lines. */
export function explain(result: GradeResult): string[] {
  if (result.errors.length) return [...result.errors];
  const lines: string[] = [];
  const cex = result.counterexample;
  const isGrammar = result.boundedTo !== undefined;
  if (cex) {
    const w = show(cex.word);
    const missing = isGrammar ? `Your grammar does not generate ${w}, but it should.` : `Your answer rejects ${w}, but it should accept it.`;
    const extra = isGrammar ? `Your grammar generates ${w}, but it should not.` : `Your answer accepts ${w}, but it should reject it.`;
    lines.push(cex.shouldAccept ? missing : extra, "This is a shortest string on which your answer is wrong.");
    if (result.hint) lines.push(`Hint: ${result.hint}`);
  } else if (isGrammar) {
    lines.push(
      `Your grammar generates exactly the same strings as the reference, for every string up to length ${result.boundedTo}.`,
      "(Grammar equivalence cannot be decided in general, so it is checked up to this length.)",
    );
  } else {
    lines.push("Your answer accepts exactly the right language.");
  }
  lines.push(...result.violations.map((v) => `Rule not met: ${v}.`));
  lines.push(`Score: ${Math.round(result.score * 100)}%`);
  return lines;
}
