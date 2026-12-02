import { describe, expect, test } from "vitest";
import { gradeBatch, readAnswerFile } from "./batch";
import { csvCell, toCsv } from "./csv";
import { parseJflap } from "./jflap";
import { findSimilar, isNonMinimal, layoutKey, structureKey } from "./similarity";

const evenAs = {
  type: "dfa",
  alphabet: ["a", "b"],
  states: ["e", "o"],
  start: "e",
  accept: ["e"],
  transitions: [
    { from: "e", symbol: "a", to: "o" },
    { from: "o", symbol: "a", to: "e" },
    { from: "e", symbol: "b", to: "e" },
    { from: "o", symbol: "b", to: "o" },
  ],
};
const rename = (m: typeof evenAs, map: Record<string, string>) => ({
  ...m,
  states: m.states.map((s) => map[s]),
  start: map[m.start],
  accept: m.accept.map((s) => map[s]),
  transitions: m.transitions.map((t) => ({ ...t, from: map[t.from], to: map[t.to] })),
});
const renamed = rename(evenAs, { e: "X", o: "Y" });
/** Wrong: accepts an odd number of a's. */
const wrong = { ...evenAs, accept: ["o"] };
const wrongRenamed = rename(wrong, { e: "p", o: "q" });

describe("structureKey / isNonMinimal / layoutKey", () => {
  test("renamed states and reordered transitions or alphabet give the same key", () => {
    const shuffled = { ...renamed, alphabet: ["b", "a"], transitions: [...renamed.transitions].reverse() };
    expect(structureKey(renamed)).toBe(structureKey(evenAs));
    expect(structureKey(shuffled)).toBe(structureKey(evenAs));
    expect(structureKey(wrong)).not.toBe(structureKey(evenAs));
  });

  test("regex keys ignore spaces and | vs +; invalid payloads have no key", () => {
    const re = (r: string) => ({ type: "regex", alphabet: ["a", "b"], regex: r });
    expect(structureKey(re("(a | b)*"))).toBe(structureKey(re("(a+b)*")));
    expect(structureKey({ nope: 1 })).toBeNull();
  });

  test("grammar keys ignore spacing and rule order", () => {
    const g = (p: string) => ({ type: "cfg", alphabet: ["a", "b"], start: "S", productions: p });
    expect(structureKey(g("S -> aA\nA -> b"))).toBe(structureKey(g("A->b\nS->aA")));
  });

  test("isNonMinimal detects redundant states", () => {
    expect(isNonMinimal(evenAs)).toBe(false);
    const redundant = {
      ...evenAs,
      states: ["e", "o", "e2"],
      transitions: [...evenAs.transitions.filter((t) => !(t.from === "o" && t.symbol === "a")), { from: "o", symbol: "a", to: "e2" }, { from: "e2", symbol: "a", to: "o" }, { from: "e2", symbol: "b", to: "e2" }],
      accept: ["e", "e2"],
    };
    expect(isNonMinimal(redundant)).toBe(true);
  });

  test("layoutKey needs at least 3 positioned states and ignores names", () => {
    const three = { ...evenAs, states: ["e", "o", "z"], layout: { e: { x: 1, y: 2 }, o: { x: 3, y: 4 }, z: { x: 5, y: 6 } } };
    const threeRenamed = { ...three, states: ["A", "B", "C"], start: "A", accept: ["A"], transitions: [], layout: { A: { x: 5, y: 6 }, B: { x: 1, y: 2 }, C: { x: 3, y: 4 } } };
    expect(layoutKey(three)).toBe(layoutKey(threeRenamed));
    expect(layoutKey({ ...evenAs, layout: { e: { x: 1, y: 1 }, o: { x: 2, y: 2 } } })).toBeNull();
  });
});

describe("findSimilar", () => {
  test("does not flag correct minimal answers even though they are isomorphic", () => {
    expect(findSimilar([{ student: "ann", payload: evenAs, correct: true }, { student: "bob", payload: renamed, correct: true }])).toEqual([]);
  });

  test("flags identical wrong answers with renamed states", () => {
    const flags = findSimilar([
      { student: "ann", payload: wrong, correct: false },
      { student: "bob", payload: wrongRenamed, correct: false },
      { student: "cat", payload: evenAs, correct: true },
    ]);
    expect(flags).toEqual([{ students: ["ann", "bob"], reason: expect.stringContaining("identical wrong answer") }]);
  });

  test("flags copied layouts and ignores a student matching themselves", () => {
    const withLayout = { ...evenAs, states: ["e", "o", "z"], layout: { e: { x: 1, y: 2 }, o: { x: 3, y: 4 }, z: { x: 5, y: 6 } } };
    expect(findSimilar([{ student: "ann", payload: withLayout, correct: true }, { student: "bob", payload: withLayout, correct: true }])[0].reason).toContain("state positions");
    expect(findSimilar([{ student: "ann", payload: wrong, correct: false }, { student: "ann", payload: wrong, correct: false }])).toEqual([]);
  });
});

describe("csv", () => {
  test("quotes commas, quotes and newlines; neutralises formulas", () => {
    expect(csvCell('say "hi", ok')).toBe('"say ""hi"", ok"');
    expect(csvCell("line\nbreak")).toBe('"line\nbreak"');
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("-1+2")).toBe("'-1+2");
    expect(csvCell(-0.5)).toBe("-0.5");
    expect(csvCell(null)).toBe("");
    expect(csvCell(true)).toBe("true");
  });

  test("toCsv writes a header and CRLF rows", () => {
    expect(toCsv(["name", "score"], [["ann", 1], ["bob", 0.5]])).toBe("name,score\r\nann,1\r\nbob,0.5\r\n");
  });
});

const JFF = `<?xml version="1.0" encoding="UTF-8" standalone="no"?><!--Created with JFLAP 7.1.--><structure>
  <type>fa</type>
  <automaton>
    <state id="0" name="q0"><x>81.0</x><y>132.5</y><initial/></state>
    <state id="1" name="q1"><x>200.0</x><y>100.0</y><final/></state>
    <transition><from>0</from><to>1</to><read>a</read></transition>
    <transition><from>1</from><to>1</to><read>b</read></transition>
  </automaton>
</structure>`;

describe("parseJflap", () => {
  test("imports states, start, accept, positions and transitions as a DFA", () => {
    const r = parseJflap(JFF, ["a", "b"]);
    expect(r).toEqual({
      ok: true,
      value: {
        type: "dfa",
        alphabet: ["a", "b"],
        states: ["q0", "q1"],
        start: "q0",
        accept: ["q1"],
        transitions: [
          { from: "q0", symbol: "a", to: "q1" },
          { from: "q1", symbol: "b", to: "q1" },
        ],
        layout: { q0: { x: 81, y: 133 }, q1: { x: 200, y: 100 } },
      },
    });
  });

  test("λ-transitions (empty read) make it an NFA; alphabet is inferred without an exercise", () => {
    const lambda = JFF.replace("<read>b</read>", "<read/>");
    const r = parseJflap(lambda);
    expect(r.ok && r.value.type).toBe("nfa");
    expect(r.ok && r.value.alphabet).toEqual(["a"]);
  });

  test("JFLAP 8 files without <automaton> and without names work", () => {
    const v8 = JFF.replace(/<\/?automaton>/g, "").replace(/ name="q\d"/g, "");
    const r = parseJflap(v8, ["a", "b"]);
    expect(r.ok && r.value.states).toEqual(["q0", "q1"]);
  });

  test.each([
    [JFF.replace("<type>fa</type>", "<type>pda</type>"), 'a "pda" machine'],
    [JFF.replace("<initial/>", ""), "no initial state"],
    [JFF.replace("<read>b</read>", "<read>bb</read>"), 'reads "bb"'],
    [JFF.replace("<from>0</from>", "<from>9</from>"), "unknown state"],
    ["<structure><type>fa</type></structure>", "no states"],
    [JFF.replace("<read>a</read>", "<read>c</read>"), "'c' is not in the alphabet"],
  ])("rejects bad files (%#)", (xml, message) => {
    const r = parseJflap(xml, ["a", "b"]);
    expect(r.ok ? "" : r.errors.join("; ")).toContain(message);
  });
});

describe("batch grading", () => {
  const reference = { type: "regex", alphabet: ["a", "b"], regex: "b*(ab*ab*)*" };

  test("grades each item and keeps ungradable ones as zero with the reason", () => {
    const rows = gradeBatch(reference, {}, [
      { name: "ann", payload: evenAs },
      { name: "bob", payload: wrong },
      readAnswerFile("cat.json", "{oops", ["a", "b"]),
      { name: "dan", payload: { type: "regex", alphabet: ["a", "b"], regex: "(ab" } },
    ]);
    expect(rows.map((r) => [r.name, r.correct, r.counterexample])).toEqual([
      ["ann", true, ""],
      ["bob", false, "ε"],
      ["cat", false, ""],
      ["dan", false, ""],
    ]);
    expect(rows[2]).toMatchObject({ score: 0, feedback: "cat.json is not valid JSON" });
    expect(rows[3].feedback).toContain("missing ')'");
  });

  test("readAnswerFile handles .json, .jff and broken files", () => {
    expect(readAnswerFile("ann.json", JSON.stringify(evenAs), ["a", "b"])).toEqual({ name: "ann", payload: evenAs });
    expect(readAnswerFile("bob.JFF", JFF, ["a", "b"]).payload).toMatchObject({ type: "dfa" });
    expect(readAnswerFile("cat.json", "{oops", ["a", "b"])).toEqual({ name: "cat", payload: null, error: "cat.json is not valid JSON" });
    expect(readAnswerFile("dan.jff", "<x/>", ["a", "b"]).error).toContain("dan.jff: this JFLAP file");
  });
});
