"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Shell } from "../../components/Shell";
import { gradeBatch, readAnswerFile, type BatchRow } from "../../core/batch";
import { toCsv } from "../../core/csv";
import { gradeSettingsSchema, type GradeResult } from "../../core/grade";
import { findSimilar } from "../../core/similarity";
import type { Row } from "../../lib/database.types";
import { downloadText } from "../../lib/download";
import { supabase } from "../../lib/supabase";

export default function ResultsPage() {
  return (
    <Shell>
      {() => (
        <Suspense>
          <Results />
        </Suspense>
      )}
    </Shell>
  );
}

type Submission = Pick<Row<"submissions">, "student_id" | "score" | "correct" | "created_at" | "payload" | "result">;

interface StudentRow {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly attempts: number;
  readonly best: number | null;
  readonly latest: Submission | null;
}

interface Loaded {
  readonly exercise: Row<"exercises">;
  readonly reference: unknown;
  readonly students: StudentRow[];
}

const pct = (x: number | null) => (x === null ? "" : `${Math.round(x * 100)}%`);
const cexOf = (s: Submission | null) => {
  const w = (s?.result as unknown as GradeResult | undefined)?.counterexample?.word;
  return w === undefined ? "" : w === "" ? "ε" : w;
};

async function load(id: string): Promise<Loaded | string> {
  const ex = await supabase.from("exercises").select("*").eq("id", id).maybeSingle();
  if (ex.error || !ex.data) return ex.error?.message ?? "Exercise not found.";
  const [ans, enr, subs] = await Promise.all([
    supabase.from("exercise_answers").select("reference").eq("exercise_id", id).maybeSingle(),
    supabase.from("enrollments").select("student_id, profiles(display_name, email)").eq("course_id", ex.data.course_id),
    supabase
      .from("submissions")
      .select("student_id, score, correct, created_at, payload, result")
      .eq("exercise_id", id)
      .order("created_at", { ascending: false }),
  ]);
  const failure = ans.error ?? enr.error ?? subs.error;
  if (failure) return failure.message;
  if (!ans.data) return "Only the course's teacher can see results.";
  const students = (enr.data ?? []).map((e): StudentRow => {
    const mine = (subs.data ?? []).filter((s) => s.student_id === e.student_id);
    return {
      id: e.student_id,
      name: e.profiles?.display_name || "(no name)",
      email: e.profiles?.email ?? "",
      attempts: mine.length,
      best: mine.length ? Math.max(...mine.map((s) => s.score)) : null,
      latest: mine[0] ?? null,
    };
  });
  students.sort((a, b) => a.name.localeCompare(b.name));
  return { exercise: ex.data, reference: ans.data.reference, students };
}

function Results() {
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState("");
  const [batch, setBatch] = useState<{ title: string; rows: BatchRow[] } | null>(null);

  useEffect(() => {
    let active = true;
    load(id).then((r) => {
      if (!active) return;
      if (typeof r === "string") setError(r);
      else setData(r);
    });
    return () => {
      active = false;
    };
  }, [id]);

  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="muted">Loading…</p>;
  const { exercise, reference, students } = data;
  const settings = gradeSettingsSchema.parse({ ...(exercise.settings as object), answerType: exercise.answer_type });
  const label = (s: StudentRow) => (s.name === "(no name)" ? s.email : s.name);
  const submitted = students.filter((s) => s.latest !== null);
  const flags = findSimilar(submitted.map((s) => ({ student: label(s), payload: s.latest!.payload, correct: s.latest!.correct })));
  const slug = exercise.title.replace(/[^\w]+/g, "-").toLowerCase();

  const exportClass = () =>
    downloadText(
      `${slug}-results.csv`,
      toCsv(
        ["student", "email", "attempts", "best score", "latest score", "latest correct", "latest counterexample", "last submitted"],
        students.map((s) => [s.name, s.email, s.attempts, pct(s.best), pct(s.latest?.score ?? null), s.latest?.correct ?? "", cexOf(s.latest), s.latest?.created_at ?? ""]),
      ),
    );

  const regradeClass = () =>
    setBatch({
      title: "Latest submissions re-graded with the current reference",
      rows: gradeBatch(reference, settings, submitted.map((s) => ({ name: label(s), payload: s.latest!.payload }))),
    });

  const gradeFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const answers = [...files].filter((f) => /\.(json|jff)$/i.test(f.name));
    const items = await Promise.all(answers.map(async (f) => readAnswerFile(f.name, await f.text(), exercise.alphabet)));
    setBatch({ title: `${items.length} uploaded file(s)`, rows: gradeBatch(reference, settings, items) });
  };

  const deleteExercise = async () => {
    if (!window.confirm(`Delete "${exercise.title}" and all its submissions? This cannot be undone.`)) return;
    const r = await supabase.from("exercises").delete().eq("id", exercise.id);
    if (r.error) return setError(r.error.message);
    router.push(`/course/?id=${exercise.course_id}`);
  };

  return (
    <>
      <p className="eyebrow">
        <Link href={`/course/?id=${exercise.course_id}`}>Back to course</Link> · results
      </p>
      <h1>{exercise.title}</h1>
      <p className="muted">
        {exercise.answer_type.toUpperCase()} over <span className="alphabet">{`{${exercise.alphabet.join(", ")}}`}</span>
      </p>

      <div className="row spaced">
        <button className="primary" onClick={exportClass}>
          Export CSV
        </button>
        <button onClick={regradeClass}>Re-grade latest submissions</button>
        <label className="button">
          Grade files…
          <input type="file" multiple accept=".json,.jff" hidden onChange={(e) => gradeFiles(e.target.files)} />
        </label>
        <label className="button">
          Grade a folder…
          <input type="file" hidden {...{ webkitdirectory: "", directory: "" }} onChange={(e) => gradeFiles(e.target.files)} />
        </label>
        <button className="danger" onClick={deleteExercise}>
          Delete exercise
        </button>
      </div>

      {flags.length > 0 && (
        <section aria-label="Suspicious similarities" className="spaced">
          <h2>Similar submissions</h2>
          {flags.map((f) => (
            <p key={`${f.reason}:${f.students.join()}`} className="flag">
              <strong>{f.students.join(", ")}</strong> — {f.reason}
            </p>
          ))}
        </section>
      )}

      <h2>Class ({students.length} students)</h2>
      <table>
        <thead>
          <tr>
            <th>Student</th>
            <th>Attempts</th>
            <th>Best</th>
            <th>Latest</th>
            <th>Latest counterexample</th>
          </tr>
        </thead>
        <tbody>
          {students.map((s) => (
            <tr key={s.id}>
              <td>
                {s.name} <span className="muted">{s.email}</span>
              </td>
              <td>{s.attempts}</td>
              <td className={`score ${s.best === 1 ? "full" : ""}`}>{pct(s.best) || "—"}</td>
              <td className="score">{pct(s.latest?.score ?? null) || "—"}</td>
              <td>
                <code>{cexOf(s.latest)}</code>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {batch && <BatchTable title={batch.title} rows={batch.rows} fileName={`${slug}-batch.csv`} />}
    </>
  );
}

function BatchTable({ title, rows, fileName }: { title: string; rows: BatchRow[]; fileName: string }) {
  const csv = () =>
    downloadText(fileName, toCsv(["name", "score", "correct", "counterexample", "feedback"], rows.map((r) => [r.name, pct(r.score), r.correct, r.counterexample, r.feedback])));
  return (
    <section className="stack spaced">
      <div className="row">
        <h2>{title}</h2>
        <button onClick={csv}>Export CSV</button>
      </div>
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Score</th>
            <th>Counterexample</th>
            <th>Feedback</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={`${r.name}:${i}`}>
              <td>{r.name}</td>
              <td className={`score ${r.correct ? "full" : ""}`}>{pct(r.score)}</td>
              <td>
                <code>{r.counterexample}</code>
              </td>
              <td>{r.feedback}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
