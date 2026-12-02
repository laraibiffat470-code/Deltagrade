import { describe, expect, test } from "vitest";
import { runCli } from "./grade-cli";
import { explain, grade } from "./grade";

/** Reference: strings over {a,b} ending in "abb". */
const endsInAbb = { type: "regex", alphabet: ["a", "b"], regex: "(a+b)*abb" };

const correctDfa = {
  type: "dfa",
  alphabet: ["a", "b"],
  states: ["0", "1", "2", "3"],
  start: "0",
  accept: ["3"],
  transitions: [
    { from: "0", symbol: "a", to: "1" },
    { from: "0", symbol: "b", to: "0" },
    { from: "1", symbol: "a", to: "1" },
    { from: "1", symbol: "b", to: "2" },
    { from: "2", symbol: "a", to: "1" },
    { from: "2", symbol: "b", to: "3" },
    { from: "3", symbol: "a", to: "1" },
    { from: "3", symbol: "b", to: "0" },
  ],
};

/** Classic mistake: after reading "ab", an "a" restarts at 0 instead of staying in 1. */
const wrongDfa = {
  ...correctDfa,
  transitions: correctDfa.transitions.map((t) => (t.from === "2" && t.symbol === "a" ? { ...t, to: "0" } : t)),
};

describe("grade", () => {
  test("a correct DFA scores 100% against a regex reference", () => {
    const r = grade(endsInAbb, correctDfa);
    expect(r).toMatchObject({ correct: true, score: 1, counterexample: null, errors: [] });
    expect(explain(r)).toContain("Your answer accepts exactly the right language.");
  });

  test("a wrong DFA gets the shortest counterexample and capped partial credit", () => {
    const r = grade(endsInAbb, wrongDfa);
    expect(r.correct).toBe(false);
    expect(r.counterexample).toEqual({ word: "ababb", shouldAccept: true });
    expect(r.score).toBeGreaterThan(0);
    expect(r.score).toBeLessThanOrEqual(0.8);
    expect(r.agreementByLength).toHaveLength(13);
    expect(explain(r)[0]).toBe('Your answer rejects "ababb", but it should accept it.');
  });

  test("the empty-word counterexample is described in words", () => {
    const r = grade(endsInAbb, { type: "regex", alphabet: ["a", "b"], regex: "(a+b)*abb+ε" });
    expect(r.counterexample).toEqual({ word: "", shouldAccept: false });
    expect(explain(r)[0]).toBe("Your answer accepts the empty word ε, but it should reject it.");
  });

  test("an equivalent NFA is correct", () => {
    const nfa = {
      type: "nfa",
      alphabet: ["a", "b"],
      states: ["p", "q", "r", "s"],
      start: "p",
      accept: ["s"],
      transitions: [
        { from: "p", symbol: "a", to: "p" },
        { from: "p", symbol: "b", to: "p" },
        { from: "p", symbol: "a", to: "q" },
        { from: "q", symbol: "b", to: "r" },
        { from: "r", symbol: "b", to: "s" },
      ],
    };
    expect(grade(endsInAbb, nfa).correct).toBe(true);
    expect(grade(endsInAbb, nfa, { answerType: "nfa" }).correct).toBe(true);
  });

  test("invalid submissions get errors and zero", () => {
    const r = grade(endsInAbb, { ...correctDfa, start: "9" });
    expect(r).toMatchObject({ correct: false, score: 0 });
    expect(r.errors).toEqual(["start state '9' is not a declared state"]);
    expect(grade(endsInAbb, { type: "regex", alphabet: ["a", "b"], regex: "(ab" }).errors[0]).toContain("missing ')'");
  });

  test("an invalid reference is reported as such", () => {
    expect(grade({ type: "regex", alphabet: ["a"], regex: "" }, correctDfa).errors[0]).toMatch(/^reference answer/);
  });

  test("alphabet mismatch is an error", () => {
    const r = grade(endsInAbb, { type: "regex", alphabet: ["a", "b", "c"], regex: "(a+b)*abb" });
    expect(r.errors[0]).toContain("differs from the exercise alphabet {a, b}");
  });

  test("wrong answer type is an error; NFA exercises also take DFAs", () => {
    expect(grade(endsInAbb, endsInAbb, { answerType: "dfa" }).errors[0]).toContain("asks for a DFA");
    expect(grade(endsInAbb, correctDfa, { answerType: "nfa" }).correct).toBe(true);
  });

  test("rule violations keep the counterexample empty but block full marks", () => {
    const incomplete = { ...correctDfa, transitions: correctDfa.transitions.filter((t) => t.from !== "3") };
    const lenient = grade({ type: "regex", alphabet: ["a", "b"], regex: "(a+b)*abb" }, incomplete);
    expect(lenient.counterexample).not.toBeNull(); // dropping 3's edges changes the language
    const strict = grade(endsInAbb, correctDfa, { requireComplete: true, maxStates: 3 });
    expect(strict.correct).toBe(false);
    expect(strict.counterexample).toBeNull();
    expect(strict.score).toBe(0.8);
    expect(strict.violations).toEqual(["use at most 3 states (you used 4)"]);
    expect(explain(strict)).toContain("Rule not met: use at most 3 states (you used 4).");
  });

  test("requireComplete lists missing transitions", () => {
    const partial = { type: "dfa", alphabet: ["a"], states: ["s", "t"], start: "s", accept: ["t"], transitions: [{ from: "s", symbol: "a", to: "t" }] };
    const r = grade({ type: "regex", alphabet: ["a"], regex: "a" }, partial, { requireComplete: true });
    expect(r.counterexample).toBeNull();
    expect(r.violations).toEqual(["the DFA must be complete; missing transitions: t on 'a'"]);
  });

});

describe("grade (grammars)", () => {
  const anbn = { type: "cfg", alphabet: ["a", "b"], start: "S", productions: "S -> aSb | ε" };
  const cfg = (productions: string, start = "S") => ({ type: "cfg", alphabet: ["a", "b"], start, productions });

  test("an equivalent grammar is correct up to the bound, and the feedback says so", () => {
    const r = grade(anbn, cfg("S -> ε | aTb\nT -> aTb | ε"), { cfgBound: 10 });
    expect(r).toMatchObject({ correct: true, score: 1, boundedTo: 10, counterexample: null });
    expect(explain(r)[0]).toContain("for every string up to length 10");
  });

  test("a missing string is the shortest counterexample", () => {
    const r = grade(anbn, cfg("S -> aSb | ab"));
    expect(r.counterexample).toEqual({ word: "", shouldAccept: true });
    expect(explain(r)[0]).toBe("Your grammar does not generate the empty word ε, but it should.");
    expect(r.agreementByLength).toHaveLength(9);
  });

  test("an extra string is reported, shortest and alphabetically first", () => {
    const r = grade(anbn, cfg("S -> aSb | ε | ba | b"));
    expect(r.counterexample).toEqual({ word: "b", shouldAccept: false });
    expect(explain(r)[0]).toBe('Your grammar generates "b", but it should not.');
    expect(r.score).toBeGreaterThan(0);
    expect(r.score).toBeLessThanOrEqual(0.8);
  });

  test("grammar syntax errors and mixed answer kinds are errors", () => {
    expect(grade(anbn, cfg("S -> aXb")).errors[0]).toContain("'X'");
    expect(grade(anbn, endsInAbb).errors[0]).toContain("grammars can only be compared with grammars");
    expect(grade(anbn, cfg("S -> a"), { answerType: "cfg" }).errors).toEqual([]);
    expect(grade(cfg("S -> X"), cfg("S -> a")).errors[0]).toMatch(/^reference answer is invalid/);
  });

  test("an explosive grammar is reported instead of hanging", () => {
    const wide = { type: "cfg", alphabet: ["a", "b", "c"], start: "S", productions: "S -> aS | bS | cS | ε" };
    expect(grade(wide, wide, { cfgBound: 12 }).errors[0]).toContain("too many strings");
  });
});

describe("runCli", () => {
  const files: Record<string, string> = {
    "ref.json": JSON.stringify(endsInAbb),
    "good.json": JSON.stringify(correctDfa),
    "bad.json": JSON.stringify(wrongDfa),
    "settings.json": JSON.stringify({ partialCreditCap: 0.5 }),
    "badsettings.json": JSON.stringify({ partialCreditCap: 7 }),
    "broken.json": "{ not json",
  };
  const read = (path: string) => {
    if (!(path in files)) throw new Error("no such file");
    return files[path];
  };

  test("exit 0 and feedback for a correct answer", () => {
    const out = runCli(["ref.json", "good.json"], read);
    expect(out.code).toBe(0);
    expect(JSON.parse(out.stdout).feedback).toContain("Score: 100%");
  });

  test("exit 1 with counterexample for a wrong answer, settings applied", () => {
    const out = runCli(["ref.json", "bad.json", "settings.json"], read);
    expect(out.code).toBe(1);
    const body = JSON.parse(out.stdout);
    expect(body.counterexample.word).toBe("ababb");
    expect(body.score).toBeLessThanOrEqual(0.5);
  });

  test("exit 2 for usage, unreadable, malformed or invalid settings", () => {
    expect(runCli(["ref.json"], read).code).toBe(2);
    expect(runCli(["ref.json", "missing.json"], read).stdout).toContain("cannot read missing.json");
    expect(runCli(["ref.json", "broken.json"], read).code).toBe(2);
    expect(runCli(["ref.json", "good.json", "badsettings.json"], read).stdout).toContain("invalid settings");
  });
});
