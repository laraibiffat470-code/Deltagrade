import type { Result } from "../core/types";
import { emptyDraft, fromJson, toJson, type Draft } from "../editor/model";

export type AnswerType = "dfa" | "nfa" | "regex" | "cfg";
export const ANSWER_TYPES: readonly AnswerType[] = ["dfa", "nfa", "regex", "cfg"];

/** Everything a student or teacher may be editing; only the part matching the answer type is used. */
export interface Answer {
  readonly draft: Draft;
  readonly regex: string;
  readonly cfgStart: string;
  readonly productions: string;
}

export function initialAnswer(type: string, alphabet: readonly string[]): Answer {
  return { draft: emptyDraft(type === "nfa" ? "nfa" : "dfa", alphabet), regex: "", cfgStart: "S", productions: "" };
}

/** Restores an answer from a stored payload (a past attempt or a saved draft). */
export function withPayload(answer: Answer, payload: unknown): Answer {
  const p = (payload ?? {}) as { type?: string; regex?: string; start?: string; productions?: string };
  if (p.type === "regex") return { ...answer, regex: p.regex ?? "" };
  if (p.type === "cfg") return { ...answer, cfgStart: p.start ?? "S", productions: p.productions ?? "" };
  const draft = fromJson(payload);
  return draft.ok ? { ...answer, draft: { ...draft.value, type: answer.draft.type } } : answer;
}

/** The JSON sent for grading (or stored as a reference answer). */
export function buildPayload(type: string, alphabet: readonly string[], a: Answer): Result<unknown> {
  switch (type) {
    case "regex":
      return { ok: true, value: { type: "regex", alphabet: [...alphabet], regex: a.regex } };
    case "cfg":
      return { ok: true, value: { type: "cfg", alphabet: [...alphabet], start: a.cfgStart.trim(), productions: a.productions } };
    default:
      return toJson({ ...a.draft, alphabet, type: type === "nfa" ? "nfa" : "dfa" });
  }
}

/** "a, b c" → ["a","b","c"] (deduplicated). */
export const parseAlphabet = (text: string): string[] => [...new Set(text.split(/[\s,]+/).filter(Boolean))];
