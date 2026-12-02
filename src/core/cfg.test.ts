import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { generate, MAX_STRINGS, parseGrammar, shortlex, type Grammar } from "./cfg";
import { dfaAccepts } from "./dfa";
import { AB, allWords, arbDfa } from "./test-utils";
import { NONE } from "./types";

function grammar(text: string, start = "S"): Grammar {
  const r = parseGrammar(text, start, AB);
  if (!r.ok) throw new Error(r.errors.join("; "));
  return r.value;
}
function language(text: string, n: number, start = "S"): string[] {
  const r = generate(grammar(text, start), n);
  if (!r.ok) throw new Error(r.errors.join("; "));
  return [...r.value.get(start)!].sort(shortlex(AB));
}
function errorsOf(text: string, start = "S"): string[] {
  const r = parseGrammar(text, start, AB);
  return r.ok ? [] : r.errors;
}

describe("parseGrammar", () => {
  test("reads alternatives, ε, several arrow styles and separators", () => {
    const g = grammar("S -> aSb | ε\nA → a; B ::= b");
    expect(g.rules.get("S")).toEqual([["a", "S", "b"], []]);
    expect(g.rules.get("A")).toEqual([["a"]]);
    expect(g.rules.get("B")).toEqual([["b"]]);
  });

  test.each([
    ["S aSb", '"S aSb" is not a rule'],
    ["SA -> a", 'the left side "SA" must be a single nonterminal'],
    ["a -> b", "'a' is in the alphabet"],
    ["| -> a", "'|' cannot be a nonterminal"],
    ["S -> aXb", "'X' in \"S -> aXb\" is not in the alphabet"],
    ["S -> a |", "empty alternative"],
    ["", "the grammar has no rules"],
  ])("rejects %j", (text, message) => {
    expect(errorsOf(text).join("\n")).toContain(message);
  });

  test("requires a rule for the start symbol", () => {
    expect(errorsOf("A -> a")).toContain("the start symbol 'S' has no rule");
  });
});

describe("generate", () => {
  test("aⁿbⁿ up to length 6", () => {
    expect(language("S -> aSb | ε", 6)).toEqual(["", "ab", "aabb", "aaabbb"]);
  });

  test("terminates on left recursion and unit cycles", () => {
    expect(language("S -> S | Sa | a | ε", 3)).toEqual(["", "a", "aa", "aaa"]);
  });

  test("combines several nonterminals", () => {
    expect(language("S -> AB\nA -> aA | ε\nB -> b", 3)).toEqual(["b", "ab", "aab"]);
  });

  test("nonterminals that derive nothing contribute nothing", () => {
    expect(language("S -> a | X\nX -> aX", 4)).toEqual(["a"]);
  });

  test("stops at the size cap", () => {
    expect(MAX_STRINGS).toBeLessThan(2 ** 21);
    expect(generate(grammar("S -> aS | bS | ε"), 20).ok).toBe(false);
  });

  test("a right-linear grammar built from a DFA generates exactly the DFA's language", () => {
    const names = ["S", "A", "B", "C", "D"];
    fc.assert(
      fc.property(arbDfa(5), (dfa) => {
        const rules = dfa.delta.map((row, q) => {
          const alts = row.flatMap((to, a) => (to === NONE ? [] : [`${dfa.alphabet[a]}${names[to]}`]));
          if (dfa.accept[q]) alts.push("ε");
          // A state with no way out still needs a rule; a self-loop derives nothing extra.
          return `${names[q]} -> ${alts.length ? alts.join(" | ") : `a${names[q]}`}`;
        });
        const words = language(rules.join("\n"), 6);
        const expected = allWords(AB, 6).filter((w) => dfaAccepts(dfa, w));
        return JSON.stringify(words) === JSON.stringify(expected);
      }),
      { numRuns: 200 },
    );
  });
});

test("shortlex orders by length, then by alphabet order", () => {
  expect(["ba", "b", "ab", "", "a"].sort(shortlex(["b", "a"]))).toEqual(["", "b", "a", "ba", "ab"]);
});
