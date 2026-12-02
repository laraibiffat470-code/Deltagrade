"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { AnswerInput } from "../../components/AnswerInput";
import { Shell } from "../../components/Shell";
import { explain, grade } from "../../core/grade";
import { ANSWER_TYPES, buildPayload, initialAnswer, parseAlphabet, type AnswerType } from "../../lib/answer";
import type { Json } from "../../lib/database.types";
import { supabase } from "../../lib/supabase";

export default function NewExercisePage() {
  return (
    <Shell>
      {() => (
        <Suspense>
          <NewExercise />
        </Suspense>
      )}
    </Shell>
  );
}

const TYPE_LABELS: Record<AnswerType, string> = {
  dfa: "DFA (draw)",
  nfa: "NFA (draw; DFAs also accepted)",
  regex: "Regular expression",
  cfg: "Context-free grammar",
};

function NewExercise() {
  const courseId = useSearchParams().get("course") ?? "";
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [prompt, setPrompt] = useState("");
  const [type, setType] = useState<AnswerType>("dfa");
  const [alphabetText, setAlphabetText] = useState("a, b");
  const [answer, setAnswer] = useState(() => initialAnswer("dfa", ["a", "b"]));
  const [requireComplete, setRequireComplete] = useState(false);
  const [maxStates, setMaxStates] = useState("");
  const [capPercent, setCapPercent] = useState(80);
  const [cfgBound, setCfgBound] = useState(8);
  const [messages, setMessages] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const alphabet = parseAlphabet(alphabetText);
  const settings = {
    partialCreditCap: capPercent / 100,
    ...(type === "dfa" && requireComplete ? { requireComplete: true } : {}),
    ...((type === "dfa" || type === "nfa") && maxStates ? { maxStates: Number(maxStates) } : {}),
    ...(type === "cfg" ? { cfgBound } : {}),
  };

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const reference = buildPayload(type, alphabet, answer);
    if (!reference.ok) return setMessages(reference.errors.map((m) => `Reference answer: ${m}`));
    // Grading the reference against itself runs every check the student grader will run.
    const self = grade(reference.value, reference.value, { ...settings, answerType: type });
    if (self.errors.length) return setMessages(explain(self));
    if (!self.correct) return setMessages(["The reference answer breaks this exercise's own rules:", ...self.violations]);

    setBusy(true);
    setMessages([]);
    const ex = await supabase
      .from("exercises")
      .insert({ course_id: courseId, title: title.trim(), prompt: prompt.trim(), answer_type: type, alphabet, settings })
      .select("id")
      .single();
    if (ex.error) {
      setBusy(false);
      return setMessages([ex.error.message]);
    }
    const ans = await supabase.from("exercise_answers").insert({ exercise_id: ex.data.id, reference: reference.value as NonNullable<Json> });
    if (ans.error) {
      await supabase.from("exercises").delete().eq("id", ex.data.id);
      setBusy(false);
      return setMessages([`Could not save the reference answer: ${ans.error.message}`]);
    }
    router.push(`/course/?id=${courseId}`);
  }

  return (
    <>
      <p className="eyebrow">
        <Link href={`/course/?id=${courseId}`}>Back to course</Link> · new exercise
      </p>
      <h1>New exercise</h1>
      <form className="stack" onSubmit={handleSubmit}>
        <div className="split">
          <div className="stack">
            <label>
              Title
              <input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} />
            </label>
            <label>
              Task for students
              <textarea rows={3} value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={5000} placeholder="Draw a DFA for all strings over {a,b} that end in abb." />
            </label>
          </div>
          <div className="stack card">
            <label>
              Answer type
              <select
                value={type}
                onChange={(e) => {
                  const next = e.target.value as AnswerType;
                  setType(next);
                  setAnswer({ ...answer, draft: { ...answer.draft, type: next === "nfa" ? "nfa" : "dfa" } });
                }}
              >
                {ANSWER_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Alphabet (single characters, comma-separated)
              <input className="mono" value={alphabetText} onChange={(e) => setAlphabetText(e.target.value)} required />
            </label>
            <label>
              Most partial credit for a wrong answer: {capPercent}%
              <input type="range" min={0} max={100} step={5} value={capPercent} onChange={(e) => setCapPercent(Number(e.target.value))} />
            </label>
            {type === "dfa" && (
              <label className="inline">
                <input type="checkbox" checked={requireComplete} onChange={(e) => setRequireComplete(e.target.checked)} />
                Require a complete DFA (every state has every transition)
              </label>
            )}
            {(type === "dfa" || type === "nfa") && (
              <label>
                Maximum number of states (optional)
                <input type="number" min={1} max={200} className="short" value={maxStates} onChange={(e) => setMaxStates(e.target.value)} />
              </label>
            )}
            {type === "cfg" && (
              <label>
                Compare grammars on all strings up to length
                <input type="number" min={1} max={12} className="short" value={cfgBound} onChange={(e) => setCfgBound(Number(e.target.value))} />
              </label>
            )}
          </div>
        </div>
        <h2>Reference answer</h2>
        <p className="muted">Students never see this. Their answers are compared with it.</p>
        <AnswerInput type={type} alphabet={alphabet} answer={answer} onChange={setAnswer} />
        {messages.length > 0 && (
          <ul className="feedback bad" role="alert">
            {messages.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        )}
        <div className="row">
          <button className="primary" disabled={busy}>
            {busy ? "Saving…" : "Create exercise"}
          </button>
        </div>
      </form>
    </>
  );
}
