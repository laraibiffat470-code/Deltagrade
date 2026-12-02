// Grades a submission with the service role (students cannot read reference answers).
// The grading logic lives in ./bundle.js, built from src/server/submit.ts.
import { createClient } from "npm:@supabase/supabase-js@2";
import { handleSubmit } from "./bundle.js";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function check<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

const deps = {
  async loadExercise(id: string) {
    const row = check(
      await admin
        .from("exercises")
        .select("course_id, answer_type, settings, exercise_answers(reference)")
        .eq("id", id)
        .maybeSingle(),
    );
    if (!row) return null;
    const answers = row.exercise_answers as { reference: unknown } | { reference: unknown }[] | null;
    const answer = Array.isArray(answers) ? answers[0] : answers;
    return { courseId: row.course_id, answerType: row.answer_type, settings: row.settings, reference: answer?.reference ?? null };
  },
  async canSubmit(courseId: string, userId: string) {
    const [course, enrollment] = await Promise.all([
      admin.from("courses").select("id").eq("id", courseId).eq("teacher_id", userId).maybeSingle(),
      admin.from("enrollments").select("course_id").eq("course_id", courseId).eq("student_id", userId).maybeSingle(),
    ]);
    return Boolean(check(course) || check(enrollment));
  },
  async countRecent(exerciseId: string, userId: string, since: Date) {
    const r = await admin
      .from("submissions")
      .select("id", { count: "exact", head: true })
      .eq("exercise_id", exerciseId)
      .eq("student_id", userId)
      .gte("created_at", since.toISOString());
    if (r.error) throw new Error(r.error.message);
    return r.count ?? 0;
  },
  async save(row: Record<string, unknown>) {
    return check(await admin.from("submissions").insert(row).select("id, created_at").single());
  },
  now: () => new Date(),
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "use POST" });
  try {
    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
    const { data } = token ? await admin.auth.getUser(token) : { data: { user: null } };
    const result = await handleSubmit(data.user?.id ?? null, await req.text(), deps);
    return json(result.status, result.body);
  } catch (e) {
    console.error("grade function failed", e);
    return json(500, { error: "grading failed; please try again" });
  }
});
