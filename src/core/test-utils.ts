import fc from "fast-check";
import { EMPTY, EPS, sym, type Regex } from "./regex";
import { type Dfa, type Nfa, NONE } from "./types";

export const AB = ["a", "b"] as const;

/** Every word over `alphabet` of length 0..maxLen, shortest first. */
export function allWords(alphabet: readonly string[], maxLen: number): string[] {
  const words = [""];
  let layer = [""];
  for (let len = 1; len <= maxLen; len++) {
    layer = layer.flatMap((w) => alphabet.map((a) => w + a));
    words.push(...layer);
  }
  return words;
}

/** Random DFA over {a,b}, possibly incomplete (NONE entries) and with unreachable states. */
export const arbDfa = (maxStates = 5): fc.Arbitrary<Dfa> =>
  fc.integer({ min: 1, max: maxStates }).chain((n) =>
    fc
      .record({
        accept: fc.array(fc.boolean(), { minLength: n, maxLength: n }),
        delta: fc.array(fc.array(fc.integer({ min: NONE, max: n - 1 }), { minLength: 2, maxLength: 2 }), {
          minLength: n,
          maxLength: n,
        }),
      })
      .map(({ accept, delta }) => ({
        alphabet: [...AB],
        names: accept.map((_, i) => `q${i}`),
        start: 0,
        accept,
        delta,
      })),
  );

export const arbNfa = (maxStates = 5): fc.Arbitrary<Nfa> =>
  fc.integer({ min: 1, max: maxStates }).chain((n) => {
    const targets = fc.uniqueArray(fc.integer({ min: 0, max: n - 1 }), { maxLength: 2 });
    return fc
      .record({
        accept: fc.array(fc.boolean(), { minLength: n, maxLength: n }),
        delta: fc.array(fc.array(targets, { minLength: 2, maxLength: 2 }), { minLength: n, maxLength: n }),
        eps: fc.array(fc.uniqueArray(fc.integer({ min: 0, max: n - 1 }), { maxLength: 1 }), {
          minLength: n,
          maxLength: n,
        }),
      })
      .map(({ accept, delta, eps }) => ({
        alphabet: [...AB],
        names: accept.map((_, i) => `p${i}`),
        start: 0,
        accept,
        delta,
        eps,
      }));
  });

export const arbRegex: fc.Arbitrary<Regex> = fc.letrec<{ node: Regex }>((tie) => ({
  node: fc.oneof(
    { maxDepth: 4 },
    fc.constantFrom<Regex>(EPS, EMPTY, sym("a"), sym("b")),
    fc.tuple(tie("node"), tie("node")).map(([left, right]): Regex => ({ kind: "union", left, right })),
    fc.tuple(tie("node"), tie("node")).map(([left, right]): Regex => ({ kind: "concat", left, right })),
    tie("node").map((inner): Regex => ({ kind: "star", inner })),
  ),
})).node;

/** Independent oracle: the same regex in JavaScript syntax. */
export function toJsRegex(r: Regex): string {
  switch (r.kind) {
    case "empty":
      return "(?!)";
    case "eps":
      return "(?:)";
    case "sym":
      return r.sym;
    case "union":
      return `(?:${toJsRegex(r.left)}|${toJsRegex(r.right)})`;
    case "concat":
      return `(?:${toJsRegex(r.left)}${toJsRegex(r.right)})`;
    case "star":
      return `(?:${toJsRegex(r.inner)})*`;
  }
}
