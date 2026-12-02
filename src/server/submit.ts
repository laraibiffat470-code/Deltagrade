import { z } from "zod";
import { explain, grade, gradeSettingsSchema, type GradeResult } from "../core/grade";

export const MAX_BODY_CHARS = 200_000;
export const RATE_LIMIT = { count: 20, windowMs: 60_000 } as const;

const submitRequestSchema = z.object({ exerciseId: z.uuid(), payload: z.unknown() });

export type AnswerType = "dfa" | "nfa" | "regex" | "cfg";

export interface ExerciseForGrading {
  readonly courseId: string;
  readonly answerType: AnswerType;
  readonly settings: unknown;
  readonly reference: unknown;
}

export interface SubmissionRow {
  readonly exercise_id: string;
  readonly student_id: string;
  readonly payload: unknown;
  readonly result: GradeResult;
  readonly score: number;
  readonly correct: boolean;
}

/** Database access, injected so the handler is testable without Supabase. */
export interface SubmitDeps {
  loadExercise(id: string): Promise<ExerciseForGrading | null>;
  canSubmit(courseId: string, userId: string): Promise<boolean>;
  countRecent(exerciseId: string, userId: string, since: Date): Promise<number>;
  save(row: SubmissionRow): Promise<{ id: string; created_at: string }>;
  now(): Date;
}

export interface HandlerResponse {
  readonly status: number;
  readonly body: Record<string, unknown>;
}

const fail = (status: number, error: string): HandlerResponse => ({ status, body: { error } });

export async function handleSubmit(userId: string | null, rawBody: string, deps: SubmitDeps): Promise<HandlerResponse> {
  if (!userId) return fail(401, "please sign in first");
  if (rawBody.length > MAX_BODY_CHARS) return fail(413, "your answer is too large");
  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return fail(400, "request body is not valid JSON");
  }
  const request = submitRequestSchema.safeParse(json);
  if (!request.success) return fail(400, "request must have an exerciseId and a payload");
  const { exerciseId, payload } = request.data;

  const exercise = await deps.loadExercise(exerciseId);
  if (!exercise) return fail(404, "exercise not found");
  if (!(await deps.canSubmit(exercise.courseId, userId))) return fail(403, "you are not enrolled in this course");

  const since = new Date(deps.now().getTime() - RATE_LIMIT.windowMs);
  if ((await deps.countRecent(exerciseId, userId, since)) >= RATE_LIMIT.count) {
    return fail(429, "too many submissions in the last minute; please wait a moment");
  }

  const settings = gradeSettingsSchema.safeParse({
    ...(typeof exercise.settings === "object" ? exercise.settings : {}),
    answerType: exercise.answerType,
  });
  if (!settings.success) return fail(500, "this exercise is misconfigured; please tell your teacher");

  const result = grade(exercise.reference, payload, settings.data);
  if (result.errors.some((e) => e.startsWith("reference answer"))) {
    return fail(500, "the reference answer for this exercise is invalid; please tell your teacher");
  }
  // Ungradable answers (syntax errors etc.) are not stored, so they never count as attempts.
  if (result.errors.length) return { status: 422, body: { result, feedback: explain(result) } };

  const saved = await deps.save({
    exercise_id: exerciseId,
    student_id: userId,
    payload,
    result,
    score: result.score,
    correct: result.correct,
  });
  return { status: 200, body: { ...saved, result, feedback: explain(result) } };
}
