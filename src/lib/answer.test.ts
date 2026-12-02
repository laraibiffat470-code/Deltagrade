import { describe, expect, test } from "vitest";
import { addState, toggleAccept } from "../editor/model";
import { buildPayload, initialAnswer, parseAlphabet, withPayload } from "./answer";

const AB = ["a", "b"];

describe("answer helpers", () => {
  test("parseAlphabet splits on commas and spaces and dedupes", () => {
    expect(parseAlphabet(" a, b  c,a ")).toEqual(["a", "b", "c"]);
  });

  test("buildPayload per type", () => {
    const a = { ...initialAnswer("regex", AB), regex: "(a+b)*" };
    expect(buildPayload("regex", AB, a)).toEqual({ ok: true, value: { type: "regex", alphabet: AB, regex: "(a+b)*" } });
    const g = { ...initialAnswer("cfg", AB), cfgStart: " S ", productions: "S -> a" };
    expect(buildPayload("cfg", AB, g)).toEqual({ ok: true, value: { type: "cfg", alphabet: AB, start: "S", productions: "S -> a" } });
    expect(buildPayload("dfa", AB, initialAnswer("dfa", AB))).toEqual({ ok: false, errors: ["add at least one state"] });
  });

  test("machines use the current alphabet and type, so a teacher can change them after drawing", () => {
    const drawn = { ...initialAnswer("dfa", ["x"]), draft: toggleAccept(addState(initialAnswer("dfa", ["x"]).draft), "q0") };
    const r = buildPayload("nfa", AB, drawn);
    expect(r.ok && r.value).toMatchObject({ type: "nfa", alphabet: AB, states: ["q0"] });
  });

  test("withPayload restores each kind and ignores junk", () => {
    const base = initialAnswer("dfa", AB);
    expect(withPayload(base, { type: "regex", regex: "ab" }).regex).toBe("ab");
    expect(withPayload(base, { type: "cfg", start: "T", productions: "T -> a" })).toMatchObject({ cfgStart: "T", productions: "T -> a" });
    const machine = buildPayload("dfa", AB, { ...base, draft: addState(base.draft) });
    expect(withPayload(base, machine.ok ? machine.value : null).draft.states).toEqual(["q0"]);
    expect(withPayload(base, null)).toBe(base);
  });
});
