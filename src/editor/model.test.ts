import { describe, expect, test } from "vitest";
import {
  addState,
  edgeLabels,
  emptyDraft,
  freePosition,
  fromJson,
  moveState,
  parseLabel,
  removeState,
  renameState,
  setEdgeLabel,
  setStart,
  toggleAccept,
  toJson,
  type Draft,
} from "./model";

const AB = ["a", "b"];

function unwrap<T>(r: { ok: true; value: T } | { ok: false; errors: string[] }): T {
  if (!r.ok) throw new Error(r.errors.join("; "));
  return r.value;
}
function errorOf(r: { ok: boolean; errors?: string[] }): string {
  return r.ok ? "" : (r.errors ?? [])[0];
}

/** q0 --a--> q1, q1 accepting. */
function twoStates(type: Draft["type"] = "dfa"): Draft {
  const d = addState(addState(emptyDraft(type, AB)));
  return toggleAccept(unwrap(setEdgeLabel(d, "q0", "q1", "a")), "q1");
}

describe("states", () => {
  test("addState names q0, q1… and the first state becomes start", () => {
    const d = addState(addState(emptyDraft("dfa", AB)));
    expect(d.states).toEqual(["q0", "q1"]);
    expect(d.start).toBe("q0");
    expect(d.layout.q0).not.toEqual(d.layout.q1);
  });

  test("addState reuses the first free name", () => {
    const d = removeState(addState(addState(emptyDraft("dfa", AB))), "q0");
    expect(addState(d).states).toEqual(["q1", "q0"]);
  });

  test("freePosition avoids occupied spots", () => {
    const d = addState(emptyDraft("dfa", AB), { x: 100, y: 100 });
    expect(freePosition(d)).toEqual({ x: 220, y: 100 });
  });

  test("removeState drops its transitions, accept flag, start flag and layout", () => {
    const d = removeState(twoStates(), "q1");
    expect(d.states).toEqual(["q0"]);
    expect(d.transitions).toEqual([]);
    expect(d.accept).toEqual([]);
    expect(d.layout).not.toHaveProperty("q1");
    expect(removeState(d, "q0").start).toBeNull();
  });

  test("renameState updates every reference", () => {
    const d = unwrap(renameState(setStart(twoStates(), "q1"), "q1", " end "));
    expect(d.states).toEqual(["q0", "end"]);
    expect(d.start).toBe("end");
    expect(d.accept).toEqual(["end"]);
    expect(d.transitions).toEqual([{ from: "q0", symbol: "a", to: "end" }]);
    expect(d.layout).toHaveProperty("end");
  });

  test("renameState rejects empty, too long and duplicate names", () => {
    expect(errorOf(renameState(twoStates(), "q0", "  "))).toContain("cannot be empty");
    expect(errorOf(renameState(twoStates(), "q0", "x".repeat(33)))).toContain("at most 32");
    expect(errorOf(renameState(twoStates(), "q0", "q1"))).toContain("already a state named q1");
    expect(renameState(twoStates(), "q0", "q0").ok).toBe(true);
  });

  test("toggleAccept toggles; moveState moves", () => {
    expect(toggleAccept(twoStates(), "q1").accept).toEqual([]);
    expect(moveState(twoStates(), "q0", { x: 5, y: 6 }).layout.q0).toEqual({ x: 5, y: 6 });
  });
});

describe("transitions", () => {
  test("parseLabel splits on commas/spaces, dedupes, maps eps to ε", () => {
    expect(unwrap(parseLabel("a, b a", AB, false))).toEqual(["a", "b"]);
    expect(unwrap(parseLabel("eps ε", AB, true))).toEqual(["ε"]);
    expect(errorOf(parseLabel("ε", AB, false))).toContain("only allowed in an NFA");
    expect(errorOf(parseLabel("c", AB, false))).toContain("'c' is not in the alphabet {a, b}");
  });

  test("setEdgeLabel replaces the pair's symbols; empty label deletes", () => {
    const d = unwrap(setEdgeLabel(twoStates(), "q0", "q1", "a,b"));
    expect(edgeLabels(d)).toEqual([{ from: "q0", to: "q1", label: "a, b" }]);
    expect(unwrap(setEdgeLabel(d, "q0", "q1", "")).transitions).toEqual([]);
  });

  test("a DFA refuses a second target for the same symbol; an NFA allows it", () => {
    expect(errorOf(setEdgeLabel(twoStates(), "q0", "q0", "a"))).toBe("q0 already goes to q1 on 'a'; a DFA allows only one");
    const nfa = unwrap(setEdgeLabel(twoStates("nfa"), "q0", "q0", "a ε"));
    expect(nfa.transitions).toHaveLength(3);
  });

  test("self-loops get their own label", () => {
    const d = unwrap(setEdgeLabel(twoStates(), "q1", "q1", "b"));
    expect(edgeLabels(d)).toContainEqual({ from: "q1", to: "q1", label: "b" });
  });
});

describe("JSON import/export", () => {
  test("toJson produces a valid machine including layout", () => {
    const json = unwrap(toJson(twoStates()));
    expect(json).toMatchObject({ type: "dfa", start: "q0", accept: ["q1"], states: ["q0", "q1"] });
    expect(json.layout).toHaveProperty("q0");
  });

  test("toJson explains what is missing", () => {
    expect(errorOf(toJson(emptyDraft("dfa", AB)))).toBe("add at least one state");
    expect(errorOf(toJson(removeState(twoStates(), "q0")))).toBe("mark one state as the start state");
  });

  test("fromJson round-trips and lays out states without positions", () => {
    const json = unwrap(toJson(twoStates()));
    expect(unwrap(fromJson(json))).toEqual(twoStates());
    const bare = unwrap(fromJson({ ...json, layout: undefined, transitions: [{ from: "q0", symbol: "", to: "q1" }], type: "nfa" }));
    expect(Object.keys(bare.layout)).toEqual(["q0", "q1"]);
    expect(bare.transitions[0].symbol).toBe("ε");
  });

  test("fromJson rejects invalid files and non-machines", () => {
    expect(fromJson({ type: "dfa" }).ok).toBe(false);
    expect(errorOf(fromJson({ type: "regex", alphabet: AB, regex: "a" }))).toContain("only DFA and NFA");
  });
});
