/**
 * Independent membership checks for the evaluation. Nothing here imports the grader's automata code,
 * so "the counterexample is correct and shortest" is proven without trusting the code under test
 * (except for grammar answers, which reuse the grader's bounded generator; see eval/README.md).
 */
import { generate, parseGrammar } from "../src/core/cfg";

/** Course regex → JavaScript RegExp: the syntaxes differ only in union and ε/∅. */
export function courseRegexToJs(regex: string): RegExp {
  const body = regex.replace(/\s+/g, "").replaceAll("+", "|").replaceAll("ε", "(?:)").replaceAll("∅", "(?!)");
  return new RegExp(`^(?:${body})$`);
}

interface MachineLike {
  readonly states: readonly string[];
  readonly start: string;
  readonly accept: readonly string[];
  readonly transitions: readonly { from: string; symbol: string; to: string }[];
}

/** Direct NFA simulation (a DFA is a special case); ε is "" or "ε"; missing transitions reject. */
export function simulateMachine(m: MachineLike, word: string): boolean {
  const isEps = (s: string) => s === "" || s === "ε";
  const close = (set: Set<string>) => {
    const stack = [...set];
    while (stack.length) {
      const q = stack.pop()!;
      for (const t of m.transitions) {
        if (t.from === q && isEps(t.symbol) && !set.has(t.to)) {
          set.add(t.to);
          stack.push(t.to);
        }
      }
    }
    return set;
  };
  let current = close(new Set([m.start]));
  for (const c of word) {
    current = close(new Set(m.transitions.filter((t) => current.has(t.from) && t.symbol === c).map((t) => t.to)));
  }
  return [...current].some((q) => m.accept.includes(q));
}

/** Membership for any answer JSON used in the evaluation. */
export function member(answer: unknown, word: string, cfgBound: number): boolean {
  const a = answer as { type: string; regex?: string; start?: string; productions?: string; alphabet?: string[] };
  if (a.type === "regex") return courseRegexToJs(a.regex!).test(word);
  if (a.type === "dfa" || a.type === "nfa") return simulateMachine(answer as MachineLike, word);
  const g = parseGrammar(a.productions!, a.start!, a.alphabet!);
  if (!g.ok) throw new Error(g.errors.join("; "));
  const lang = generate(g.value, cfgBound);
  if (!lang.ok) throw new Error(lang.errors.join("; "));
  return lang.value.get(a.start!)!.has(word);
}

/** All words over the alphabet up to maxLen, in shortlex order (alphabet order as given). */
export function wordsUpTo(alphabet: readonly string[], maxLen: number): string[] {
  const out = [""];
  let layer = [""];
  for (let n = 1; n <= maxLen; n++) {
    layer = layer.flatMap((w) => alphabet.map((a) => w + a));
    out.push(...layer);
  }
  return out;
}
