import { complete } from "./dfa";
import type { Counterexample } from "./equivalence";
import { EPSILON } from "./schema";
import { type Dfa, NONE } from "./types";

const show = (w: string) => (w === "" ? EPSILON : `"${w}"`);

/** Product states (reference, submission) reachable from the start pair, matching symbols by name. */
export function reachablePairs(reference: Dfa, submission: Dfa): [number, number][] {
  const ref = complete(reference);
  const sub = complete(submission);
  const subSymbol = ref.alphabet.map((a) => sub.alphabet.indexOf(a));
  const key = (r: number, s: number) => r * sub.names.length + s;
  const seen = new Set([key(ref.start, sub.start)]);
  const pairs: [number, number][] = [[ref.start, sub.start]];
  for (let i = 0; i < pairs.length; i++) {
    const [r, s] = pairs[i];
    ref.alphabet.forEach((_, a) => {
      const next: [number, number] = [ref.delta[r][a], sub.delta[s][subSymbol[a]]];
      if (!seen.has(key(...next))) {
        seen.add(key(...next));
        pairs.push(next);
      }
    });
  }
  return pairs;
}

/**
 * Names the state where the student's DFA goes wrong on the counterexample.
 * "State q should be accepting" is only claimed when every string reaching q should be accepted
 * (otherwise flipping q would break other strings); else the hint just says where the word ends.
 */
export function stateHint(reference: Dfa, submission: Dfa, cex: Counterexample): string {
  let q = submission.start;
  const symbols = [...cex.word];
  for (let i = 0; i < symbols.length; i++) {
    const next = submission.delta[q][submission.alphabet.indexOf(symbols[i])];
    if (next === NONE) {
      return `While reading ${show(cex.word)}, your DFA is stuck in state ${submission.names[q]}: it has no transition on '${symbols[i]}', so the word is rejected.`;
    }
    q = next;
  }
  const name = submission.names[q];
  const flip = cex.shouldAccept ? "accepting" : "non-accepting";
  const refAcceptsWith = reachablePairs(reference, submission)
    .filter(([, s]) => s === q)
    .map(([r]) => complete(reference).accept[r]);
  if (refAcceptsWith.every((acc) => acc === cex.shouldAccept)) return `State ${name} should be ${flip}.`;
  const now = cex.shouldAccept ? "not accepting" : "accepting";
  return `On ${show(cex.word)} your DFA ends in state ${name}, which is ${now}. Making ${name} ${flip} would break other strings, so check the transitions that lead there.`;
}
