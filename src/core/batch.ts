import { explain, grade, type GradeSettings } from "./grade";
import { parseJflap } from "./jflap";

export interface BatchItem {
  /** Student name, email or file name. */
  readonly name: string;
  readonly payload: unknown;
  /** Set when the file could not be read; the item is then reported, not graded. */
  readonly error?: string;
}

export interface BatchRow {
  readonly name: string;
  readonly score: number;
  readonly correct: boolean;
  /** Shortest counterexample ("ε" for the empty word), empty when none. */
  readonly counterexample: string;
  readonly feedback: string;
}

/** Grades every item against one reference; unreadable or ungradable items get score 0 and the reason. */
export function gradeBatch(reference: unknown, settings: GradeSettings, items: readonly BatchItem[]): BatchRow[] {
  return items.map(({ name, payload, error }) => {
    if (error !== undefined) return { name, score: 0, correct: false, counterexample: "", feedback: error };
    const r = grade(reference, payload, settings);
    const word = r.counterexample?.word;
    return {
      name,
      score: r.score,
      correct: r.correct,
      counterexample: word === undefined ? "" : word === "" ? "ε" : word,
      feedback: explain(r).join(" "),
    };
  });
}

/** Reads an uploaded answer file: .json (our format) or .jff (JFLAP). */
export function readAnswerFile(fileName: string, text: string, alphabet: readonly string[]): BatchItem {
  const name = fileName.replace(/\.(json|jff)$/i, "");
  if (/\.jff$/i.test(fileName)) {
    const machine = parseJflap(text, alphabet);
    return machine.ok ? { name, payload: machine.value } : { name, payload: null, error: `${fileName}: ${machine.errors.join("; ")}` };
  }
  try {
    return { name, payload: JSON.parse(text) };
  } catch {
    return { name, payload: null, error: `${fileName} is not valid JSON` };
  }
}
