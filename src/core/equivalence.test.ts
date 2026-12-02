import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { complete, dfaAccepts, trim } from "./dfa";
import { agreementByLength, findCounterexample } from "./equivalence";
import { minimize } from "./minimize";
import { determinize } from "./nfa";
import { AB, allWords, arbDfa, arbNfa } from "./test-utils";
import type { Dfa } from "./types";

const MAX = 7;
const WORDS = allWords(AB, MAX); // shortlex order

/** Brute force: first word (shortlex) of length ≤ MAX where the two DFAs disagree. */
const firstDifference = (x: Dfa, y: Dfa) => WORDS.find((w) => dfaAccepts(x, w) !== dfaAccepts(y, w));

describe("findCounterexample", () => {
  test("returns exactly the shortlex-first disagreeing word (vs brute force)", () => {
    fc.assert(
      fc.property(arbDfa(5), arbDfa(5), (x, y) => {
        const cex = findCounterexample(x, y);
        const brute = firstDifference(x, y);
        if (brute !== undefined) {
          return cex !== null && cex.word === brute && cex.shouldAccept === dfaAccepts(x, brute);
        }
        // No difference up to MAX: any counterexample must be longer than MAX.
        return cex === null || cex.word.length > MAX;
      }),
      { numRuns: 1000 },
    );
  });

  test("works on determinized NFAs", () => {
    fc.assert(
      fc.property(arbNfa(4), arbDfa(4), (nfa, y) => {
        const x = determinize(nfa);
        if (!x.ok) return false;
        const cex = findCounterexample(x.value, y);
        const brute = firstDifference(x.value, y);
        return brute === undefined ? cex === null || cex.word.length > MAX : cex?.word === brute;
      }),
      { numRuns: 500 },
    );
  });

  test("finds no counterexample between structurally different equivalent DFAs", () => {
    fc.assert(
      fc.property(arbDfa(6), (x) => {
        return (
          findCounterexample(x, minimize(x)) === null &&
          findCounterexample(complete(x), trim(x)) === null
        );
      }),
    );
  });

  test("reports the empty word when start states disagree", () => {
    const yes: Dfa = { alphabet: ["a"], names: ["s"], start: 0, accept: [true], delta: [[0]] };
    const no: Dfa = { ...yes, accept: [false] };
    expect(findCounterexample(yes, no)).toEqual({ word: "", shouldAccept: true });
  });

  test("matches alphabets by symbol, not by position", () => {
    const x: Dfa = { alphabet: ["a", "b"], names: ["s", "t"], start: 0, accept: [false, true], delta: [[1, 0], [1, 1]] };
    const y: Dfa = { ...x, alphabet: ["b", "a"], delta: [[0, 1], [1, 1]] };
    expect(findCounterexample(x, y)).toBeNull();
  });

  test("rejects different alphabets", () => {
    const x: Dfa = { alphabet: ["a"], names: ["s"], start: 0, accept: [true], delta: [[0]] };
    expect(() => findCounterexample(x, { ...x, alphabet: ["b"] })).toThrow(/same alphabet/);
  });
});

describe("agreementByLength", () => {
  test("equals brute-force agreement ratios for every length", () => {
    fc.assert(
      fc.property(arbDfa(5), arbDfa(5), (x, y) => {
        const ratios = agreementByLength(x, y, 6);
        return ratios.every((ratio, len) => {
          const words = allWords(AB, len).filter((w) => w.length === len);
          const agree = words.filter((w) => dfaAccepts(x, w) === dfaAccepts(y, w)).length;
          return Math.abs(ratio - agree / words.length) < 1e-12;
        });
      }),
      { numRuns: 300 },
    );
  });

  test("is all ones for equivalent automata", () => {
    fc.assert(fc.property(arbDfa(5), (x) => agreementByLength(x, minimize(x), 12).every((r) => r === 1)));
  });
});
