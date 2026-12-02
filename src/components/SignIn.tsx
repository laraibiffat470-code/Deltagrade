"use client";

import { useState, type FormEvent } from "react";
import { supabase } from "../lib/supabase";

const MIN_PASSWORD = 8;

export function SignIn() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setMessage("");
    if (mode === "up" && password.length < MIN_PASSWORD) {
      setMessage(`Use at least ${MIN_PASSWORD} characters for your password.`);
      return;
    }
    setBusy(true);
    const r =
      mode === "in"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password, options: { data: { display_name: name.trim() } } });
    setBusy(false);
    if (r.error) setMessage(r.error.message);
    else if (mode === "up" && !r.data.session) setMessage("Account created. Check your email to confirm it, then sign in.");
  }

  return (
    <main className="narrow">
      <p className="eyebrow">Theory of Automata</p>
      <h1>Auto-Grader</h1>
      <p className="lede">
        Draw DFAs and NFAs, write regexes and grammars, and get instant feedback with the <em>shortest string</em> your answer
        gets wrong.
      </p>
      <form className="card stack" onSubmit={handleSubmit}>
        <h2>{mode === "in" ? "Sign in" : "Create an account"}</h2>
        {mode === "up" && (
          <label>
            Your name
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required autoComplete="name" />
          </label>
        )}
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete={mode === "in" ? "current-password" : "new-password"}
          />
        </label>
        <button className="primary" disabled={busy}>
          {busy ? "Please wait…" : mode === "in" ? "Sign in" : "Create account"}
        </button>
        <p role="status" className="message">
          {message}
        </p>
        <button type="button" className="link" onClick={() => setMode(mode === "in" ? "up" : "in")}>
          {mode === "in" ? "New here? Create an account" : "Already have an account? Sign in"}
        </button>
      </form>
    </main>
  );
}
