import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { complete, dfaAccepts, run } from "./dfa";
import { findCounterexample } from "./equivalence";
import { reachablePairs, stateHint } from "./hints";
import { minimize } from "./minimize";
import { toDfa, type DfaJson } from "./schema";
import { AB, allWords, arbDfa } from "./test-utils";
import type { Dfa } from "./types";

const machine = (accept: string[], transitions: [string, string, string][], states = ["q0", "q1"]): Dfa =>
  toDfa({ type: "dfa", alphabet: ["a", "b"], states, start: "q0", accept, transitions: transitions.map(([from, symbol, to]) => ({ from, symbol, to })) } as DfaJson);

const all = machine(["q0"], [["q0", "a", "q0"], ["q0", "b", "q0"]], ["q0"]);

describe("stateHint", () => {
  test("names the state when flipping it is exactly the fix", () => {
    const parity = machine(["q0"], [["q0", "a", "q1"], ["q1", "a", "q0"], ["q0", "b", "q0"], ["q1", "b", "q1"]]);
    const cex = findCounterexample(all, parity)!;
    expect(stateHint(all, parity, cex)).toBe("State q1 should be accepting.");
  });

  test("only says where the word ends when flipping the state would break other strings", () => {
    // Reference: words ending in b. Student: q1 = "last symbol a", but q1 also gets reached after "b".
    const endsInB = machine(["q1"], [["q0", "a", "q0"], ["q0", "b", "q1"], ["q1", "a", "q0"], ["q1", "b", "q1"]]);
    const wrong = machine(["q1"], [["q0", "a", "q0"], ["q0", "b", "q1"], ["q1", "a", "q1"], ["q1", "b", "q1"]]);
    const cex = findCounterexample(endsInB, wrong)!;
    expect(cex).toEqual({ word: "ba", shouldAccept: false });
    expect(stateHint(endsInB, wrong, cex)).toBe(
      'On "ba" your DFA ends in state q1, which is accepting. Making q1 non-accepting would break other strings, so check the transitions that lead there.',
    );
  });

  test("reports a missing transition when the DFA gets stuck", () => {
    const partial = machine(["q0"], [["q0", "a", "q0"]], ["q0"]);
    const cex = findCounterexample(all, partial)!;
    expect(stateHint(all, partial, cex)).toBe("While reading \"b\", your DFA is stuck in state q0: it has no transition on 'b', so the word is rejected.");
  });

  test("a strong hint is always right: flipping the named state removes this counterexample without creating shorter ones", () => {
    fc.assert(
      fc.property(arbDfa(4), arbDfa(4), (ref, sub) => {
        const cex = findCounterexample(ref, sub);
        if (!cex) return true;
        const hint = stateHint(ref, sub, cex);
        const m = hint.match(/^State (\S+) should be/);
        if (!m) return true;
        const q = sub.names.indexOf(m[1]);
        const fixed = { ...sub, accept: sub.accept.map((a, i) => (i === q ? !a : a)) };
        // Every word reaching q now agrees with the reference.
        return allWords(AB, 6).every((w) => run(fixed, w) !== q || dfaAccepts(fixed, w) === dfaAccepts(ref, w));
      }),
      { numRuns: 500 },
    );
  });
});

test("reachablePairs starts at the start pair and only lists reachable pairs", () => {
  const ref = minimize(all);
  const pairs = reachablePairs(ref, complete(all));
  expect(pairs[0]).toEqual([ref.start, 0]);
  expect(pairs).toHaveLength(1);
});
