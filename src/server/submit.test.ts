import { describe, expect, test, vi } from "vitest";
import { handleSubmit, MAX_BODY_CHARS, RATE_LIMIT, type ExerciseForGrading, type SubmitDeps } from "./submit";

const EXERCISE_ID = "6f1c2a9e-1b2c-4d3e-8f00-123456789abc";
const exercise: ExerciseForGrading = {
  courseId: "course-1",
  answerType: "regex",
  settings: { partialCreditCap: 0.5 },
  reference: { type: "regex", alphabet: ["a", "b"], regex: "(a+b)*abb" },
};

function deps(overrides: Partial<SubmitDeps> = {}): SubmitDeps {
  return {
    loadExercise: vi.fn(async () => exercise),
    canSubmit: vi.fn(async () => true),
    countRecent: vi.fn(async () => 0),
    save: vi.fn(async () => ({ id: "sub-1", created_at: "2026-12-02T10:00:00Z" })),
    now: () => new Date("2026-12-02T10:00:00Z"),
    ...overrides,
  };
}

const body = (payload: unknown, exerciseId = EXERCISE_ID) => JSON.stringify({ exerciseId, payload });
const regex = (r: string) => ({ type: "regex", alphabet: ["a", "b"], regex: r });

describe("handleSubmit", () => {
  test("grades, saves and returns feedback for a correct answer", async () => {
    const d = deps();
    const r = await handleSubmit("user-1", body(regex("(a|b)*abb")), d);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ id: "sub-1", feedback: ["Your answer accepts exactly the right language.", "Score: 100%"] });
    expect(d.save).toHaveBeenCalledWith(expect.objectContaining({ student_id: "user-1", score: 1, correct: true }));
  });

  test("applies the exercise's settings to wrong answers", async () => {
    const d = deps();
    const r = await handleSubmit("user-1", body(regex("(a+b)*ab")), d);
    expect(r.status).toBe(200);
    expect(d.save).toHaveBeenCalledWith(expect.objectContaining({ correct: false }));
    const saved = vi.mocked(d.save).mock.calls[0][0];
    expect(saved.score).toBeLessThanOrEqual(0.5);
    expect(saved.result.counterexample).toEqual({ word: "ab", shouldAccept: false });
  });

  test("enforces the exercise's answer type", async () => {
    const dfa = { type: "dfa", alphabet: ["a", "b"], states: ["s"], start: "s", accept: [], transitions: [] };
    const r = await handleSubmit("user-1", body(dfa), deps());
    expect(r.status).toBe(422);
    expect((r.body.feedback as string[])[0]).toContain("asks for a REGEX");
  });

  test("does not store ungradable answers", async () => {
    const d = deps();
    const r = await handleSubmit("user-1", body(regex("(ab")), d);
    expect(r.status).toBe(422);
    expect(d.save).not.toHaveBeenCalled();
  });

  test.each([
    [null, body(regex("a")), 401],
    ["u", "x".repeat(MAX_BODY_CHARS + 1), 413],
    ["u", "{not json", 400],
    ["u", JSON.stringify({ payload: {} }), 400],
    ["u", body(regex("a"), "not-a-uuid"), 400],
  ])("rejects bad requests (user=%s) with %i", async (user, raw, status) => {
    expect((await handleSubmit(user, raw, deps())).status).toBe(status);
  });

  test("404 for unknown exercises, 403 when not enrolled", async () => {
    expect((await handleSubmit("u", body(regex("a")), deps({ loadExercise: async () => null }))).status).toBe(404);
    expect((await handleSubmit("u", body(regex("a")), deps({ canSubmit: async () => false }))).status).toBe(403);
  });

  test("rate-limits within the window", async () => {
    const countRecent = vi.fn(async (...args: [string, string, Date]) => args && RATE_LIMIT.count);
    const r = await handleSubmit("u", body(regex("a")), deps({ countRecent }));
    expect(r.status).toBe(429);
    const since = countRecent.mock.calls[0][2];
    expect(since.toISOString()).toBe("2026-12-02T09:59:00.000Z");
  });

  test("500 for broken exercise settings or reference, nothing saved", async () => {
    const badSettings = deps({ loadExercise: async () => ({ ...exercise, settings: { partialCreditCap: 9 } }) });
    expect((await handleSubmit("u", body(regex("a")), badSettings)).status).toBe(500);
    const badRef = deps({ loadExercise: async () => ({ ...exercise, reference: regex("(") }) });
    const r = await handleSubmit("u", body(regex("a")), badRef);
    expect(r.status).toBe(500);
    expect(badRef.save).not.toHaveBeenCalled();
  });

  test("treats non-object settings as empty", async () => {
    const d = deps({ loadExercise: async () => ({ ...exercise, settings: null }) });
    expect((await handleSubmit("u", body(regex("(a+b)*abb")), d)).status).toBe(200);
  });
});
