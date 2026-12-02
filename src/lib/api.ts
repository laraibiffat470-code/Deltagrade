import { FunctionsHttpError } from "@supabase/supabase-js";
import type { GradeResult } from "../core/grade";
import { supabase } from "./supabase";

export interface SubmitOutcome {
  /** Stored and graded (false for ungradable answers, which are not saved). */
  readonly saved: boolean;
  readonly result: GradeResult | null;
  readonly feedback: readonly string[];
}

/** Sends an answer to the `grade` edge function and normalises every outcome into feedback lines. */
export async function submitAnswer(exerciseId: string, payload: unknown): Promise<SubmitOutcome> {
  const { data, error } = await supabase.functions.invoke("grade", { body: { exerciseId, payload } });
  if (!error) return { saved: true, result: data.result, feedback: data.feedback };
  if (error instanceof FunctionsHttpError) {
    const body = await error.context.json().catch(() => ({}));
    if (body.feedback) return { saved: false, result: body.result ?? null, feedback: body.feedback };
    return { saved: false, result: null, feedback: [body.error ?? "The grader rejected this answer."] };
  }
  return { saved: false, result: null, feedback: ["Could not reach the grader. Check your connection and try again."] };
}

export function errorMessage(e: unknown): string {
  if (e && typeof e === "object" && "message" in e && typeof e.message === "string") return e.message;
  return "Something went wrong.";
}
