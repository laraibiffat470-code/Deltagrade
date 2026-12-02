import { describe, expect, test } from "vitest";
import { parseAutomaton, toDfa, toNfa, LIMITS, type DfaJson } from "./schema";
import { NONE } from "./types";

const evenAs: DfaJson = {
  type: "dfa",
  alphabet: ["a", "b"],
  states: ["even", "odd"],
  start: "even",
  accept: ["even"],
  transitions: [
    { from: "even", symbol: "a", to: "odd" },
    { from: "odd", symbol: "a", to: "even" },
    { from: "even", symbol: "b", to: "even" },
  ],
};

function errorsOf(input: unknown): string[] {
  const r = parseAutomaton(input);
  return r.ok ? [] : r.errors;
}

describe("parseAutomaton", () => {
  test("accepts a valid DFA (missing transitions allowed)", () => {
    expect(parseAutomaton(evenAs).ok).toBe(true);
  });

  test("rejects non-objects and unknown types", () => {
    expect(errorsOf(null).length).toBeGreaterThan(0);
    expect(errorsOf({ type: "turing" }).length).toBeGreaterThan(0);
  });

  test("reports unknown start, accept and transition states", () => {
    const errors = errorsOf({
      ...evenAs,
      start: "q9",
      accept: ["q8"],
      transitions: [{ from: "even", symbol: "a", to: "q7" }],
    });
    expect(errors).toContain("start state 'q9' is not a declared state");
    expect(errors).toContain("accept state 'q8' is not a declared state");
    expect(errors.some((e) => e.includes("unknown state 'q7'"))).toBe(true);
  });

  test("reports symbols outside the alphabet", () => {
    const errors = errorsOf({ ...evenAs, transitions: [{ from: "even", symbol: "c", to: "odd" }] });
    expect(errors).toEqual(["transition even --c--> odd: 'c' is not in the alphabet"]);
  });

  test("rejects nondeterminism and ε in a DFA", () => {
    const errors = errorsOf({
      ...evenAs,
      transitions: [
        { from: "even", symbol: "a", to: "odd" },
        { from: "even", symbol: "a", to: "even" },
        { from: "odd", symbol: "ε", to: "even" },
      ],
    });
    expect(errors).toContain("nondeterministic: even on 'a' goes to both odd and even");
    expect(errors.some((e) => e.includes("cannot have ε-transitions"))).toBe(true);
  });

  test("allows a repeated identical DFA transition", () => {
    const t = { from: "even", symbol: "a", to: "odd" };
    expect(parseAutomaton({ ...evenAs, transitions: [t, t] }).ok).toBe(true);
  });

  test("allows ε and nondeterminism in an NFA", () => {
    const nfa = {
      ...evenAs,
      type: "nfa",
      transitions: [
        { from: "even", symbol: "a", to: "odd" },
        { from: "even", symbol: "a", to: "even" },
        { from: "odd", symbol: "", to: "even" },
      ],
    };
    expect(parseAutomaton(nfa).ok).toBe(true);
  });

  test("rejects bad alphabets: multi-char, reserved, duplicate, empty", () => {
    expect(errorsOf({ ...evenAs, alphabet: ["ab"] }).length).toBeGreaterThan(0);
    expect(errorsOf({ ...evenAs, alphabet: ["ε"] }).length).toBeGreaterThan(0);
    expect(errorsOf({ ...evenAs, alphabet: ["+"] }).length).toBeGreaterThan(0);
    expect(errorsOf({ ...evenAs, alphabet: [] }).length).toBeGreaterThan(0);
    expect(errorsOf({ ...evenAs, alphabet: ["a", "b", "a"] })).toContain("duplicate alphabet symbol 'a'");
  });

  test("rejects duplicate states and over-limit sizes", () => {
    expect(errorsOf({ ...evenAs, states: ["even", "odd", "odd"] })).toContain("duplicate state 'odd'");
    const many = Array.from({ length: LIMITS.states + 1 }, (_, i) => `q${i}`);
    expect(errorsOf({ ...evenAs, states: many, start: "q0", accept: [], transitions: [] }).length).toBeGreaterThan(0);
  });

  test("accepts regex and cfg answers", () => {
    expect(parseAutomaton({ type: "regex", alphabet: ["a", "b"], regex: "(a+b)*" }).ok).toBe(true);
    expect(parseAutomaton({ type: "cfg", alphabet: ["a", "b"], start: "S", productions: "S -> aSb | ε" }).ok).toBe(true);
  });
});

describe("conversion to index form", () => {
  test("toDfa maps transitions and marks missing ones NONE", () => {
    const dfa = toDfa(evenAs);
    expect(dfa.start).toBe(0);
    expect(dfa.accept).toEqual([true, false]);
    expect(dfa.delta).toEqual([
      [1, 0],
      [0, NONE],
    ]);
  });

  test("toNfa separates ε-moves from symbol moves", () => {
    const nfa = toNfa({
      ...evenAs,
      type: "nfa",
      transitions: [
        { from: "even", symbol: "a", to: "odd" },
        { from: "even", symbol: "a", to: "even" },
        { from: "odd", symbol: "ε", to: "even" },
      ],
    });
    expect([...nfa.delta[0][0]].sort()).toEqual([0, 1]);
    expect(nfa.delta[0][1]).toEqual([]);
    expect(nfa.eps).toEqual([[], [0]]);
  });
});
