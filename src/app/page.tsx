"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Shell } from "../components/Shell";
import { errorMessage } from "../lib/api";
import type { Profile } from "../lib/auth";
import type { Row } from "../lib/database.types";
import { supabase } from "../lib/supabase";

type Course = Pick<Row<"courses">, "id" | "name" | "join_code" | "teacher_id">;

const fetchCourses = () =>
  supabase.from("courses").select("id, name, join_code, teacher_id").order("created_at", { ascending: false });

export default function HomePage() {
  return <Shell>{(profile) => <Dashboard profile={profile} />}</Shell>;
}

function Dashboard({ profile }: { profile: Profile }) {
  const [courses, setCourses] = useState<Course[] | null>(null);
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const isTeacher = profile.role === "teacher";

  useEffect(() => {
    let active = true;
    fetchCourses().then(({ data, error }) => {
      if (!active) return;
      if (error) setError(error.message);
      else setCourses(data);
    });
    return () => {
      active = false;
    };
  }, [version]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const r = isTeacher
        ? await supabase.from("courses").insert({ name: input.trim() })
        : await supabase.rpc("join_course", { code: input });
      if (r.error) throw r.error;
      setInput("");
      setVersion((v) => v + 1);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const emptyText = isTeacher
    ? "No courses yet. Create one above."
    : "You have not joined a course yet. Ask your teacher for the join code.";

  return (
    <>
      <p className="eyebrow">{isTeacher ? "Teaching" : "Learning"}</p>
      <h1>Your courses</h1>
      <form className="row spaced" onSubmit={handleSubmit}>
        <label>
          {isTeacher ? "New course name" : "Join a course with its code"}
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            required
            maxLength={200}
            className={isTeacher ? "" : "mono"}
            placeholder={isTeacher ? "Theory of Automata — Fall" : "e.g. 3F9A1C0B"}
          />
        </label>
        <button className="primary">{isTeacher ? "Create course" : "Join"}</button>
      </form>
      <p className="error" role="alert">
        {error}
      </p>
      {courses === null && <p className="muted">Loading…</p>}
      {courses?.length === 0 && <p className="muted">{emptyText}</p>}
      {courses && courses.length > 0 && (
        <ul className="list">
          {courses.map((c) => (
            <li key={c.id}>
              <Link href={`/course/?id=${c.id}`}>{c.name}</Link>
              {c.teacher_id === profile.id && (
                <span className="muted">
                  join code <code>{c.join_code}</code>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
