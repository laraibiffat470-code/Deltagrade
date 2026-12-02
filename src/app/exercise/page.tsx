"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { AnswerInput } from "../../components/AnswerInput";
import { Feedback } from "../../components/Feedback";
import { Shell } from "../../components/Shell";
import type { GradeResult } from "../../core/grade";
import { buildPayload, initialAnswer, withPayload, type Answer } from "../../lib/answer";
import { submitAnswer, type SubmitOutcome } from "../../lib/api";
import type { Profile } from "../../lib/auth";
import type { Row } from "../../lib/database.types";
import { supabase } from "../../lib/supabase";

type Exercise = Row<"exercises">;
type Attempt = Pick<Row<"submissions">, "id" | "created_at" | "score" | "correct" | "payload" | "result">;

export default function ExercisePage() {
  return (
    <Shell>
      {(profile) => (
        <Suspense>
          <ExerciseView profile={profile} />
        </Suspense>
      )}
    </Shell>
  );
}

function ExerciseView({ profile }: { profile: Profile }) {
  const id = useSearchParams().get("id") ?? "";
  const storageKey = `answer:${profile.id}:${id}`;
  const [exercise, setExercise] = useState<Exercise | null>(null);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [outcome, setOutcome] = useState<SubmitOutcome | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const fetchAttempts = useCallback(
    () =>
      supabase
        .from("submissions")
        .select("id, created_at, score, correct, payload, result")
        .eq("exercise_id", id)
        .eq("student_id", profile.id)
        .order("created_at", { ascending: false })
        .limit(20),
    [id, profile.id],
  );

  useEffect(() => {
    let active = true;
    Promise.all([supabase.from("exercises").select("*").eq("id", id).maybeSingle(), fetchAttempts()]).then(([ex, att]) => {
      if (!active) return;
      if (ex.error || !ex.data) return setError(ex.error?.message ?? "Exercise not found, or you have not joined its course.");
      let restored = initialAnswer(ex.data.answer_type, ex.data.alphabet);
      try {
        const saved = localStorage.getItem(storageKey);
        if (saved) restored = withPayload(restored, JSON.parse(saved));
      } catch {
        // A corrupt saved draft is ignored; the student starts fresh.
      }
      setExercise(ex.data);
      setAnswer(restored);
      setAttempts(att.data ?? []);
    });
    return () => {
      active = false;
    };
  }, [id, storageKey, fetchAttempts]);

  // Keep work across reloads (machines are saved even when incomplete).
  useEffect(() => {
    if (!exercise || !answer) return;
    const p = buildPayload(exercise.answer_type, exercise.alphabet, answer);
    localStorage.setItem(storageKey, JSON.stringify(p.ok ? p.value : answer.draft));
  }, [exercise, answer, storageKey]);

  if (error) return <p className="error">{error}</p>;
  if (!exercise || !answer) return <p className="muted">Loading…</p>;

  async function handleSubmit() {
    if (!exercise || !answer) return;
    const payload = buildPayload(exercise.answer_type, exercise.alphabet, answer);
    if (!payload.ok) return setOutcome({ saved: false, result: null, feedback: payload.errors });
    setBusy(true);
    setOutcome(await submitAnswer(exercise.id, payload.value));
    setBusy(false);
    const att = await fetchAttempts();
    setAttempts(att.data ?? []);
  }

  return (
    <>
      <p className="eyebrow">
        <Link href={`/course/?id=${exercise.course_id}`}>Back to course</Link> · {exercise.answer_type.toUpperCase()}
      </p>
      <h1>{exercise.title}</h1>
      <p className="prompt">{exercise.prompt}</p>
      <p className="muted">
        Alphabet: <span className="alphabet">{`{${exercise.alphabet.join(", ")}}`}</span>
      </p>
      <div className="split">
        <section className="stack">
          <AnswerInput type={exercise.answer_type} alphabet={exercise.alphabet} answer={answer} onChange={setAnswer} />
          <div className="row">
            <button className="primary" onClick={handleSubmit} disabled={busy}>
              {busy ? "Grading…" : "Submit for grading"}
            </button>
          </div>
          {outcome && <Feedback outcome={outcome} />}
        </section>
        <aside className="card">
          <h3>Your attempts</h3>
          {attempts.length === 0 ? (
            <p className="muted">No attempts yet.</p>
          ) : (
            <ul className="list history">
              {attempts.map((a) => (
                <li key={a.id}>
                  <span className={`score ${a.correct ? "full" : ""}`}>{Math.round(a.score * 100)}%</span>
                  <span className="muted">{new Date(a.created_at).toLocaleString()}</span>
                  <CounterexampleNote result={a.result as unknown as GradeResult} />
                  <button className="link" onClick={() => setAnswer(withPayload(answer, a.payload))}>
                    Load
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </>
  );
}

function CounterexampleNote({ result }: { result: GradeResult }) {
  const word = result?.counterexample?.word;
  if (word === undefined) return null;
  return <code title="shortest counterexample">{word === "" ? "ε" : word}</code>;
}
