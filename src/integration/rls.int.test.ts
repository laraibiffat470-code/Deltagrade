import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { anonClient, signedIn } from "./clients";

let teacher: { client: SupabaseClient; id: string };
let student1: { client: SupabaseClient; id: string };
let student2: { client: SupabaseClient; id: string };
let courseId: string;
let joinCode: string;
let exerciseId: string;

beforeAll(async () => {
  [teacher, student1, student2] = await Promise.all([signedIn("TEACHER"), signedIn("STUDENT1"), signedIn("STUDENT2")]);
  const course = await teacher.client.from("courses").insert({ name: "RLS test course" }).select().single();
  if (course.error) throw course.error;
  courseId = course.data.id;
  joinCode = course.data.join_code;
  const exercise = await teacher.client
    .from("exercises")
    .insert({ course_id: courseId, title: "Ends in abb", answer_type: "dfa", alphabet: ["a", "b"] })
    .select()
    .single();
  if (exercise.error) throw exercise.error;
  exerciseId = exercise.data.id;
  const answer = await teacher.client
    .from("exercise_answers")
    .insert({ exercise_id: exerciseId, reference: { type: "regex", alphabet: ["a", "b"], regex: "(a+b)*abb" } });
  if (answer.error) throw answer.error;
});

afterAll(async () => {
  if (courseId) await teacher.client.from("courses").delete().eq("id", courseId);
});

describe("row level security", () => {
  test("anonymous visitors read nothing", async () => {
    const anon = anonClient();
    for (const table of ["profiles", "courses", "exercises", "exercise_answers", "submissions"]) {
      const { data } = await anon.from(table).select("*");
      expect(data ?? []).toEqual([]);
    }
  });

  test("students cannot create courses or promote themselves", async () => {
    const course = await student1.client.from("courses").insert({ name: "hack" });
    expect(course.error).not.toBeNull();
    const promote = await student1.client.from("profiles").update({ role: "teacher" }).eq("id", student1.id);
    expect(promote.error).not.toBeNull();
    const own = await student1.client.from("profiles").select("role").eq("id", student1.id).single();
    expect(own.data?.role).toBe("student");
  });

  test("students may rename themselves", async () => {
    const r = await student1.client.from("profiles").update({ display_name: "Test Student 1" }).eq("id", student1.id);
    expect(r.error).toBeNull();
  });

  test("courses are invisible before joining; a wrong code is rejected", async () => {
    const before = await student2.client.from("exercises").select("id").eq("id", exerciseId);
    expect(before.data).toEqual([]);
    const bad = await student2.client.rpc("join_course", { code: "NOPE0000" });
    expect(bad.error?.message).toContain("no course has that join code");
  });

  test("after joining, a student sees the exercise but never the reference answer", async () => {
    const joined = await student1.client.rpc("join_course", { code: joinCode.toLowerCase() });
    expect(joined.error).toBeNull();
    expect(joined.data).toBe(courseId);
    const ex = await student1.client.from("exercises").select("title").eq("id", exerciseId);
    expect(ex.data).toEqual([{ title: "Ends in abb" }]);
    const ref = await student1.client.from("exercise_answers").select("*");
    expect(ref.data).toEqual([]);
  });

  test("students cannot write submissions or exercises directly", async () => {
    const sub = await student1.client.from("submissions").insert({
      exercise_id: exerciseId,
      student_id: student1.id,
      payload: {},
      result: {},
      score: 1,
      correct: true,
    });
    expect(sub.error).not.toBeNull();
    const edit = await student1.client.from("exercises").update({ title: "x" }).eq("id", exerciseId).select();
    expect(edit.data ?? []).toEqual([]);
  });

  test("teachers see their own students' profiles only", async () => {
    const seen = await teacher.client.from("profiles").select("id").in("id", [student1.id, student2.id]);
    expect(seen.data?.map((p) => p.id)).toEqual([student1.id]);
  });

  test("teachers read their reference answers", async () => {
    const ref = await teacher.client.from("exercise_answers").select("reference").eq("exercise_id", exerciseId).single();
    expect(ref.data?.reference).toMatchObject({ type: "regex" });
  });
});
