import { describe, expect, test } from "vitest";
import { grade } from "../../src/core/grade";
import { parseAutomataTutor, parseCsv, sample, seededRandom, transitionTable } from "./automatatutor";

/** Builds a drawing in AutomataTutor's XML layout (single-quoted sids, as the tool writes them). */
function xml(states: string[], start: string, accept: string[], edges: [string, string, string][], labels?: Record<string, string>) {
  const s = states.map((sid, i) => `<state sid='${sid}' ><label>${labels?.[sid] ?? sid}</label><posX>${100 * i}</posX><posY>240</posY></state>`).join("\n");
  const t = edges
    .map(([from, read, to], i) => `<transition tid='${i}'>\n  <from>${from}</from>\n  <to>${to}</to>\n  <read>${read}</read>\n  <edgeDistance>30</edgeDistance>\n</transition>`)
    .join("\n");
  const a = accept.map((sid) => `<state sid='${sid}'/>`).join("");
  return `<automaton>\n <alphabet> <symbol>a</symbol> <symbol>b</symbol> </alphabet>\n <stateSet>${s}</stateSet>\n <transitionSet>${t}</transitionSet>\n <acceptingSet>${a}</acceptingSet><initState><state sid='${start}' /></initState></automaton>`;
}

// "Ends with b": 0 -a-> 0, 0 -b-> 1, 1 -a-> 0, 1 -b-> 1, accept 1.
const endsInB = xml(["0", "1"], "0", ["1"], [["0", "a", "0"], ["0", "b", "1"], ["1", "a", "0"], ["1", "b", "1"]]);

describe("parseCsv", () => {
  test("reads quoted fields with commas, doubled quotes, newlines and CRLF", () => {
    const text = 'x,"a, b","say ""hi""",\r\n"multi\nline",2,3\n';
    expect(parseCsv(text)).toEqual([
      ["x", "a, b", 'say "hi"', ""],
      ["multi\nline", "2", "3"],
    ]);
  });

  test("a quote inside an unquoted field is literal (as in Python's csv module)", () => {
    expect(parseCsv('\nat most one 1",x\n"q",y\n')).toEqual([[""], ['at most one 1"', "x"], ["q", "y"]]);
  });

  test("keeps a last row without a trailing newline", () => {
    expect(parseCsv("a,b\nc,d")).toEqual([["a", "b"], ["c", "d"]]);
  });
});

describe("parseAutomataTutor", () => {
  test("converts a complete DFA with labels, accepting set, start and layout", () => {
    const r = parseAutomataTutor(endsInB);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value).toMatchObject({ type: "dfa", alphabet: ["a", "b"], states: ["0", "1"], start: "0", accept: ["1"] });
    expect(r.value.transitions).toHaveLength(4);
    expect(r.value.layout).toEqual({ "0": { x: 0, y: 240 }, "1": { x: 100, y: 240 } });
  });

  test("the converted drawing grades like the language it draws", () => {
    const ref = parseAutomataTutor(endsInB);
    const endsInA = parseAutomataTutor(xml(["0", "1"], "0", ["1"], [["0", "b", "0"], ["0", "a", "1"], ["1", "b", "0"], ["1", "a", "1"]]));
    if (!ref.ok || !endsInA.ok) throw new Error("fixtures must parse");
    expect(grade(ref.value, ref.value).correct).toBe(true);
    const r = grade(ref.value, endsInA.value);
    expect(r.correct).toBe(false);
    expect(r.counterexample).toEqual({ word: "a", shouldAccept: false });
  });

  test("duplicate or empty labels fall back to q<sid>", () => {
    const r = parseAutomataTutor(xml(["0", "1"], "0", ["1"], [["0", "a", "1"]], { "0": "x", "1": "x" }));
    expect(r.ok && r.value.states).toEqual(["q0", "q1"]);
    expect(r.ok && r.value.transitions).toEqual([{ from: "q0", symbol: "a", to: "q1" }]);
  });

  test("repeated identical edges are merged; two targets for one symbol make an NFA", () => {
    const dup = parseAutomataTutor(xml(["0", "1"], "0", ["1"], [["0", "a", "1"], ["0", "a", "1"]]));
    expect(dup.ok && dup.value.type).toBe("dfa");
    expect(dup.ok && dup.value.transitions).toHaveLength(1);
    const nondet = parseAutomataTutor(xml(["0", "1"], "0", ["1"], [["0", "a", "1"], ["0", "a", "0"]]));
    expect(nondet.ok && nondet.value.type).toBe("nfa");
  });

  test("uses the exercise alphabet when given and rejects symbols outside it", () => {
    expect(parseAutomataTutor(endsInB, ["a", "b"]).ok).toBe(true);
    const r = parseAutomataTutor(endsInB, ["0", "1"]);
    expect(r.ok).toBe(false);
  });

  test("reports drawings without states or start state", () => {
    expect(parseAutomataTutor("<automaton></automaton>")).toMatchObject({ ok: false });
    expect(parseAutomataTutor(endsInB.replace(/<initState>[\s\S]*<\/initState>/, ""))).toMatchObject({ ok: false });
  });
});

describe("sampling", () => {
  test("the seeded generator is reproducible and the sample has distinct items", () => {
    const items = Array.from({ length: 100 }, (_, i) => i);
    const a = sample(items, 30, seededRandom(42));
    const b = sample(items, 30, seededRandom(42));
    expect(a).toEqual(b);
    expect(new Set(a).size).toBe(30);
    expect(sample(items, 30, seededRandom(43))).not.toEqual(a);
    expect(sample([1, 2], 5, seededRandom(1))).toHaveLength(2);
  });
});

test("transitionTable marks start, accepting and missing transitions", () => {
  const r = parseAutomataTutor(xml(["0", "1"], "0", ["1"], [["0", "a", "1"]]));
  if (!r.ok) throw new Error("fixture must parse");
  expect(transitionTable(r.value)).toBe(["| state | a | b |", "| --- | --- | --- |", "| →0 | 1 | – |", "| *1 | – | – |"].join("\n"));
});
