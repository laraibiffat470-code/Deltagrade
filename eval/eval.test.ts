import { describe, expect, test } from "vitest";
import { evaluateExercise } from "./evaluate";
import { EXERCISES } from "./exercises";
import { courseRegexToJs, simulateMachine } from "./oracle";

test("the evaluation set has 20 exercises with at least 5 wrong answers each", () => {
  expect(EXERCISES).toHaveLength(20);
  expect(new Set(EXERCISES.map((e) => e.id)).size).toBe(20);
  for (const e of EXERCISES) expect(e.wrong.length).toBeGreaterThanOrEqual(5);
});

describe.each(EXERCISES.map((e) => [`${e.id} ${e.title}`, e] as const))("%s", (_, exercise) => {
  const outcome = evaluateExercise(exercise);

  test("reference answer matches the exercise's definition", () => {
    expect(outcome.referenceMatchesDefinition).toBe(true);
  });

  test("correct alternative answers are accepted", () => {
    for (const c of outcome.correctAccepted) expect(c, c.label).toMatchObject({ accepted: true });
  });

  test.each(outcome.wrong.map((w) => [w.label, w] as const))("wrong: %s is caught with a genuine, proven-shortest counterexample", (_, w) => {
    expect(w).toMatchObject({ caught: true, genuine: true, provenShortest: true });
  });
});

describe("independent oracles", () => {
  test("course regex translation", () => {
    expect(courseRegexToJs("(a+b)*abb").test("babb")).toBe(true);
    expect(courseRegexToJs("ε+a").test("")).toBe(true);
    expect(courseRegexToJs("∅").test("")).toBe(false);
  });

  test("machine simulation follows ε-moves and rejects on missing transitions", () => {
    const m = {
      states: ["p", "q"],
      start: "p",
      accept: ["q"],
      transitions: [
        { from: "p", symbol: "ε", to: "q" },
        { from: "q", symbol: "a", to: "q" },
      ],
    };
    expect(simulateMachine(m, "")).toBe(true);
    expect(simulateMachine(m, "aa")).toBe(true);
    expect(simulateMachine(m, "b")).toBe(false);
  });
});
