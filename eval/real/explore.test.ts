import { describe, expect, test } from "vitest";
import { toDfa, type DfaJson } from "../../src/core/schema";
import { balancedAgreement, confusionByLength, editDistance, jaccard, rawAgreement } from "./explore";

const dfa = (states: string[], accept: string[], edges: string): DfaJson => ({
  type: "dfa",
  alphabet: ["a", "b"],
  states,
  start: states[0],
  accept,
  transitions: edges.split(";").map((e) => {
    const [from, symbol, to] = e.trim().split(/\s+/);
    return { from, symbol, to };
  }),
});
// Reference: ends with "ab".
const endsAb = toDfa(dfa(["0", "1", "2"], ["2"], "0 a 1; 0 b 0; 1 a 1; 1 b 2; 2 a 1; 2 b 0"));
// One accepting flag wrong: also accepts words ending in "a".
const alsoA = toDfa(dfa(["0", "1", "2"], ["1", "2"], "0 a 1; 0 b 0; 1 a 1; 1 b 2; 2 a 1; 2 b 0"));
// Accepts nothing.
const empty = toDfa(dfa(["0"], [], "0 a 0; 0 b 0"));

describe("confusion counts and the measures built on them", () => {
  test("counts every word of each length exactly once", () => {
    const c = confusionByLength(endsAb, alsoA, 5);
    c.forEach((cell, len) => expect(cell.reduce((x, y) => x + y, 0)).toBe(2 ** len));
    // Length 2: ab is in both; aa, ba only in the submission; bb in neither.
    expect(c[2]).toEqual([1, 0, 2, 1]);
  });

  test("an identical answer scores 1 on every measure", () => {
    const c = confusionByLength(endsAb, endsAb, 8);
    expect([rawAgreement(c), balancedAgreement(c), jaccard(c)]).toEqual([1, 1, 1]);
  });

  test("raw agreement rewards an empty answer for a sparse language; balanced agreement and Jaccard do not", () => {
    const c = confusionByLength(endsAb, empty, 12);
    expect(rawAgreement(c)).toBeGreaterThan(0.75);
    // Lengths 0 and 1 have no word in the language, so only "rejects the wrong words" (1) counts there; 0.5 after.
    expect(balancedAgreement(c)).toBeCloseTo((2 + 11 * 0.5) / 13, 10);
    expect(jaccard(c)).toBe(0);
  });
});

describe("editDistance", () => {
  test("0 for a correct answer, 1 for one wrong accepting flag", () => {
    expect(editDistance(endsAb, endsAb, 2)).toBe(0);
    expect(editDistance(endsAb, alsoA, 2)).toBe(1);
  });

  test("a one-state answer cannot be fixed without adding states", () => {
    expect(editDistance(endsAb, empty, 3)).toBe(Infinity);
  });
});
