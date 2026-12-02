import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { env, signedIn } from "./clients";

let teacher: { client: SupabaseClient; id: string };
let student1: { client: SupabaseClient; id: string };
let student2: { client: SupabaseClient; id: string };
let courseId: string;
let exerciseId: string;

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
const wrongDfa = {
  ...correctDfa,
  transitions: correctDfa.transitions.map((t) => (t.from === "2" && t.symbol === "a" ? { ...t, to: "0" } : t)),
};

async function submit(client: SupabaseClient | null, payload: unknown) {
  const token = client ? (await client.auth.getSession()).data.session?.access_token : undefined;
  const res = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/grade`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ exerciseId, payload }),
  });
  return { status: res.status, body: await res.json() };
}

beforeAll(async () => {
  [teacher, student1, student2] = await Promise.all([signedIn("TEACHER"), signedIn("STUDENT1"), signedIn("STUDENT2")]);
  const course = await teacher.client.from("courses").insert({ name: "Grade function test" }).select().single();
  if (course.error) throw course.error;
  courseId = course.data.id;
  const exercise = await teacher.client
    .from("exercises")
    .insert({ course_id: courseId, title: "Ends in abb", answer_type: "dfa", alphabet: ["a", "b"], settings: { partialCreditCap: 0.6 } })
    .select()
    .single();
  if (exercise.error) throw exercise.error;
  exerciseId = exercise.data.id;
  const ans = await teacher.client
    .from("exercise_answers")
    .insert({ exercise_id: exerciseId, reference: { type: "regex", alphabet: ["a", "b"], regex: "(a+b)*abb" } });
  if (ans.error) throw ans.error;
  const joined = await student1.client.rpc("join_course", { code: course.data.join_code });
  if (joined.error) throw joined.error;
});

afterAll(async () => {
  if (courseId) await teacher.client.from("courses").delete().eq("id", courseId);
});

describe("grade edge function", () => {
  test("a correct DFA is graded 100% and stored", async () => {
    const r = await submit(student1.client, correctDfa);
    expect(r.status).toBe(200);
    expect(r.body.result).toMatchObject({ correct: true, score: 1 });
    expect(r.body.feedback).toContain("Score: 100%");
  });

  test("a wrong DFA gets the shortest counterexample and the exercise's cap", async () => {
    const r = await submit(student1.client, wrongDfa);
    expect(r.status).toBe(200);
    expect(r.body.result.counterexample).toEqual({ word: "ababb", shouldAccept: true });
    expect(r.body.result.score).toBeLessThanOrEqual(0.6);
    expect(r.body.feedback).toContain(
      'Hint: On "ababb" your DFA ends in state 0, which is not accepting. Making 0 accepting would break other strings, so check the transitions that lead there.',
    );
  });

  test("grammar exercises are graded by bounded comparison", async () => {
    const ex = await teacher.client
      .from("exercises")
      .insert({ course_id: courseId, title: "aⁿbⁿ", answer_type: "cfg", alphabet: ["a", "b"], settings: { cfgBound: 6 } })
      .select()
      .single();
    if (ex.error) throw ex.error;
    await teacher.client.from("exercise_answers").insert({ exercise_id: ex.data.id, reference: { type: "cfg", alphabet: ["a", "b"], start: "S", productions: "S -> aSb | ε" } });
    const saved = exerciseId;
    exerciseId = ex.data.id;
    try {
      const wrong = await submit(student1.client, { type: "cfg", alphabet: ["a", "b"], start: "S", productions: "S -> aSb | ab" });
      expect(wrong.status).toBe(200);
      expect(wrong.body.feedback[0]).toBe("Your grammar does not generate the empty word ε, but it should.");
      const right = await submit(student1.client, { type: "cfg", alphabet: ["a", "b"], start: "S", productions: "S -> ε | aTb\nT -> aTb | ε" });
      expect(right.body.result).toMatchObject({ correct: true, boundedTo: 6 });
    } finally {
      exerciseId = saved;
    }
  });

  test("answer-type and syntax problems return 422 and are not stored", async () => {
    const r = await submit(student1.client, { type: "regex", alphabet: ["a", "b"], regex: "(a+b)*abb" });
    expect(r.status).toBe(422);
    expect(r.body.feedback[0]).toContain("asks for a DFA");
  });

  test("students see their own stored submissions; the teacher sees them too", async () => {
    const own = await student1.client.from("submissions").select("correct").eq("exercise_id", exerciseId);
    expect(own.data?.map((s) => s.correct).sort()).toEqual([false, true]);
    const teacherView = await teacher.client.from("submissions").select("student_id").eq("exercise_id", exerciseId);
    expect(teacherView.data).toHaveLength(own.data!.length);
    const other = await student2.client.from("submissions").select("id").eq("exercise_id", exerciseId);
    expect(other.data).toEqual([]);
  });

  test("not enrolled → 403; not signed in → 401", async () => {
    expect((await submit(student2.client, correctDfa)).status).toBe(403);
    expect((await submit(null, correctDfa)).status).toBe(401);
  });
});
