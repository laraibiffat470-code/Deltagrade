import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { complete, dfaAccepts, isComplete, missingTransitions, run, trim } from "./dfa";
import { minimize } from "./minimize";
import { determinize, nfaAccepts } from "./nfa";
import { concat, EMPTY, EPS, parseRegex, printRegex, regexToNfa, star, sym, union, type Regex } from "./regex";
import { toDfa } from "./schema";
import { AB, allWords, arbDfa, arbNfa, arbRegex, toJsRegex } from "./test-utils";
import { dfaToRegex } from "./toRegex";
import { type Dfa, NONE } from "./types";

const WORDS = allWords(AB, 6);

function regexDfa(text: string): Dfa {
  const parsed = parseRegex(text, AB);
  if (!parsed.ok) throw new Error(parsed.errors.join("; "));
  const dfa = determinize(regexToNfa(parsed.value, AB));
  if (!dfa.ok) throw new Error(dfa.errors.join("; "));
  return dfa.value;
}

const sameLanguage = (x: Dfa, y: Dfa) => WORDS.every((w) => dfaAccepts(x, w) === dfaAccepts(y, w));

describe("parseRegex", () => {
  test.each([
    ["(a+b)*abb", true],
    ["(a|b)*", true],
    ["ε", true],
    ["∅", true],
    ["a b *", true],
  ])("accepts %s", (text, ok) => {
    expect(parseRegex(text, AB).ok).toBe(ok);
  });

  test.each([
    ["", "the regex is empty"],
    ["a+", "unexpected end of regex"],
    ["+a", "unexpected '+' at position 1"],
    ["(ab", "missing ')' for '(' at position 1"],
    ["ab)", "unexpected ')' at position 3"],
    ["()", "unexpected ')' at position 2"],
    ["ac", "'c' at position 2 is not in the alphabet {a, b}"],
  ])("rejects %j with a readable error", (text, message) => {
    const r = parseRegex(text, AB);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toContain(message);
  });

  test("star binds tighter than concat, concat tighter than union", () => {
    const d = regexDfa("a+bb*");
    expect(dfaAccepts(d, "a")).toBe(true);
    expect(dfaAccepts(d, "bbbb")).toBe(true);
    expect(dfaAccepts(d, "ab")).toBe(false);
  });

  test("printing then parsing is stable", () => {
    fc.assert(
      fc.property(arbRegex, (r) => {
        const printed = printRegex(r);
        const reparsed = parseRegex(printed, AB);
        return reparsed.ok && printRegex(reparsed.value) === printed;
      }),
    );
  });
});

describe("regex → NFA → DFA", () => {
  test("agrees with JavaScript's RegExp on all words up to length 6", () => {
    fc.assert(
      fc.property(arbRegex, (r) => {
        const js = new RegExp(`^(?:${toJsRegex(r)})$`);
        const dfa = regexDfa(printRegex(r));
        return WORDS.every((w) => dfaAccepts(dfa, w) === js.test(w));
      }),
      { numRuns: 300 },
    );
  });

  test("subset construction matches NFA simulation and is complete", () => {
    fc.assert(
      fc.property(arbNfa(), (nfa) => {
        const dfa = determinize(nfa);
        return dfa.ok && isComplete(dfa.value) && WORDS.every((w) => nfaAccepts(nfa, w) === dfaAccepts(dfa.value, w));
      }),
      { numRuns: 300 },
    );
  });

  test("subset construction stops at the state cap", () => {
    // (a+b)*a(a+b)^5 needs 2^6 DFA states.
    const parsed = parseRegex("(a+b)*a(a+b)(a+b)(a+b)(a+b)(a+b)", AB);
    if (!parsed.ok) throw new Error();
    const r = determinize(regexToNfa(parsed.value, AB), 10);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toContain("more than 10 states");
  });
});

describe("DFA utilities", () => {
  const partial = toDfa({
    type: "dfa",
    alphabet: ["a", "b"],
    states: ["s", "t", "u"],
    start: "s",
    accept: ["t"],
    transitions: [
      { from: "s", symbol: "a", to: "t" },
      { from: "u", symbol: "a", to: "s" },
    ],
  });

  test("missingTransitions lists every gap by name", () => {
    expect(missingTransitions(partial)).toContainEqual({ state: "s", symbol: "b" });
    expect(missingTransitions(partial)).toHaveLength(4);
  });

  test("complete adds one dead state and keeps the language", () => {
    const c = complete(partial);
    expect(isComplete(c)).toBe(true);
    expect(c.names).toEqual(["s", "t", "u", "dead"]);
    expect(sameLanguage(c, partial)).toBe(true);
    expect(complete(c)).toBe(c);
  });

  test("complete picks a fresh name when 'dead' is taken", () => {
    expect(complete({ ...partial, names: ["dead", "t", "u"] }).names[3]).toBe("dead'");
  });

  test("trim removes unreachable states", () => {
    expect(trim(partial).names).toEqual(["s", "t"]);
  });

  test("run returns NONE on missing transitions and foreign symbols", () => {
    expect(run(partial, "b")).toBe(NONE);
    expect(run(partial, "x")).toBe(NONE);
    expect(dfaAccepts(partial, "a")).toBe(true);
  });
});

describe("minimize", () => {
  test("collapses a 6-state mod-3 counter to 3 states", () => {
    const delta = [0, 1, 2, 3, 4, 5].map((q) => [(q + 1) % 6, q]);
    const dfa: Dfa = {
      alphabet: [...AB],
      names: delta.map((_, i) => `q${i}`),
      start: 0,
      accept: delta.map((_, i) => i % 3 === 0),
      delta,
    };
    const m = minimize(dfa);
    expect(m.names).toEqual(["{q0,q3}", "{q1,q4}", "{q2,q5}"]);
    expect(sameLanguage(m, dfa)).toBe(true);
  });

  test("preserves the language, is idempotent, and every state pair is distinguishable", () => {
    fc.assert(
      fc.property(arbDfa(6), (dfa) => {
        const m = minimize(dfa);
        const n = m.names.length;
        // Myhill–Nerode: distinct states of an n-state DFA differ on some word shorter than n.
        const probes = allWords(AB, Math.max(n - 1, 0));
        const signature = (q: number) => probes.map((w) => m.accept[run(m, w, q)]).join("");
        const distinct = new Set(m.names.map((_, q) => signature(q))).size === n;
        return sameLanguage(m, dfa) && isComplete(m) && minimize(m).names.length === n && distinct;
      }),
      { numRuns: 300 },
    );
  });
});

describe("DFA → regex (state elimination)", () => {
  test("round trip preserves the language", () => {
    fc.assert(
      fc.property(arbDfa(4), (dfa) => sameLanguage(regexDfa(printRegex(dfaToRegex(dfa))), dfa)),
      { numRuns: 300 },
    );
  });

  test("gives the expected regex for simple machines", () => {
    const evenAs = toDfa({
      type: "dfa",
      alphabet: ["a", "b"],
      states: ["e", "o"],
      start: "e",
      accept: ["o"],
      transitions: [
        { from: "e", symbol: "a", to: "o" },
        { from: "o", symbol: "b", to: "o" },
      ],
    });
    expect(printRegex(dfaToRegex(evenAs))).toBe("ab*");
    const none = toDfa({ type: "dfa", alphabet: ["a"], states: ["s"], start: "s", accept: [], transitions: [] });
    expect(printRegex(dfaToRegex(none))).toBe("∅");
  });

  test("simplifying constructors apply identities", () => {
    const a = sym("a");
    const checks: [Regex, string][] = [
      [union(EMPTY, a), "a"],
      [union(a, a), "a"],
      [union(EPS, star(a)), "a*"],
      [concat(EPS, a), "a"],
      [concat(a, EMPTY), "∅"],
      [star(EMPTY), "ε"],
      [star(star(a)), "a*"],
      [star(union(EPS, a)), "a*"],
    ];
    for (const [r, expected] of checks) expect(printRegex(r)).toBe(expected);
  });
});
