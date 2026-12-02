import { grade } from "../src/core/grade";
import type { EvalExercise } from "./exercises";
import { member, wordsUpTo } from "./oracle";

/** Words up to this length check the reference itself against the exercise's definition. */
export const REFERENCE_CHECK_LENGTH = 8;
export const CFG_BOUND = 8;

export interface WrongOutcome {
  readonly label: string;
  readonly caught: boolean;
  readonly counterexample: string | null;
  /** The counterexample really is misclassified by the answer (checked by the independent oracle). */
  readonly genuine: boolean;
  /** Every shorter word, and every equally long word that comes earlier, is classified correctly. */
  readonly provenShortest: boolean;
  readonly wordsChecked: number;
}

export interface ExerciseOutcome {
  readonly id: string;
  readonly title: string;
  readonly referenceMatchesDefinition: boolean;
  readonly correctAccepted: readonly { label: string; accepted: boolean }[];
  readonly wrong: readonly WrongOutcome[];
}

function rank(alphabet: readonly string[], w: string): string {
  return [...w].map((c) => String.fromCharCode(65 + alphabet.indexOf(c))).join("");
}

export function evaluateExercise(ex: EvalExercise): ExerciseOutcome {
  const settings = { cfgBound: CFG_BOUND };
  const referenceMatchesDefinition = wordsUpTo(ex.alphabet, REFERENCE_CHECK_LENGTH).every(
    (w) => member(ex.reference, w, REFERENCE_CHECK_LENGTH) === ex.inLanguage(w),
  );
  const correctAccepted = ex.correct.map(({ label, answer }) => ({ label, accepted: grade(ex.reference, answer, settings).correct }));

  const wrong = ex.wrong.map(({ label, answer }): WrongOutcome => {
    const r = grade(ex.reference, answer, settings);
    const cex = r.counterexample;
    if (r.correct || !cex) return { label, caught: false, counterexample: null, genuine: false, provenShortest: false, wordsChecked: 0 };
    const bound = Math.max(cex.word.length, 1);
    const isMember = (w: string) => member(answer, w, Math.max(bound, CFG_BOUND));
    const genuine = cex.shouldAccept === ex.inLanguage(cex.word) && isMember(cex.word) !== ex.inLanguage(cex.word);
    const earlier = wordsUpTo(ex.alphabet, cex.word.length).filter(
      (w) => w.length < cex.word.length || rank(ex.alphabet, w) < rank(ex.alphabet, cex.word),
    );
    const provenShortest = earlier.every((w) => isMember(w) === ex.inLanguage(w));
    return { label, caught: true, counterexample: cex.word, genuine, provenShortest, wordsChecked: earlier.length };
  });
  return { id: ex.id, title: ex.title, referenceMatchesDefinition, correctAccepted, wrong };
}

export function markdownReport(outcomes: readonly ExerciseOutcome[]): string {
  const wrong = outcomes.flatMap((o) => o.wrong);
  const correct = outcomes.flatMap((o) => o.correctAccepted);
  const ok = (b: boolean) => (b ? "yes" : "**NO**");
  const lines = [
    "# Evaluation 1: deliberately wrong submissions",
    "",
    `- Exercises: ${outcomes.length}; references matching their definition: ${outcomes.filter((o) => o.referenceMatchesDefinition).length}/${outcomes.length}`,
    `- Wrong submissions caught: ${wrong.filter((w) => w.caught).length}/${wrong.length}`,
    `- Counterexamples genuine: ${wrong.filter((w) => w.genuine).length}/${wrong.length}; proven shortest (shortlex-first): ${wrong.filter((w) => w.provenShortest).length}/${wrong.length}`,
    `- Correct alternative answers accepted: ${correct.filter((c) => c.accepted).length}/${correct.length}`,
    `- Words checked by brute force for the shortest-counterexample proofs: ${wrong.reduce((n, w) => n + w.wordsChecked, 0)}`,
    "",
    "Proof method: for each counterexample w, an independent membership check (JavaScript RegExp for regexes, direct",
    "state simulation for DFAs/NFAs, the exercise's own definition for the reference) confirms the answer is wrong on w",
    "and right on every word that comes before w in shortlex order. Grammar answers use the grader's bounded generator",
    `(length ≤ ${CFG_BOUND}) for membership.`,
    "",
    "| # | Exercise | Wrong answer | Caught | Counterexample | Genuine | Shortest |",
    "|---|---|---|---|---|---|---|",
  ];
  for (const o of outcomes) {
    for (const w of o.wrong) {
      const cex = w.counterexample === null ? "—" : `\`${w.counterexample === "" ? "ε" : w.counterexample}\``;
      lines.push(`| ${o.id} | ${o.title} | ${w.label} | ${ok(w.caught)} | ${cex} | ${ok(w.genuine)} | ${ok(w.provenShortest)} |`);
    }
  }
  return `${lines.join("\n")}\n`;
}
