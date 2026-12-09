"use client";

import { useState } from "react";

// Matches the exported DFA JSON: states are strings, start/accept are stored separately.
type Draft = {
  states: string[];
  start: string;
  accept: string[];
  transitions: { from: string; symbol: string; to: string }[];
  layout: Record<string, { x: number; y: number }>;
};

type Props<A extends { draft: unknown }> = {
  answer: A;
  onChange: (next: A) => void;
};

export function StateToolbar<A extends { draft: unknown }>({ answer, onChange }: Props<A>) {
  const d = answer.draft as unknown as Partial<Draft>;
  const states = d.states ?? [];
  const accept = d.accept ?? [];
  const transitions = d.transitions ?? [];
  const layout = d.layout ?? {};
  const start = d.start ?? "";

  const [selected, setSelected] = useState("");
  const [newName, setNewName] = useState("");
  const [error, setError] = useState("");

  const current = states.includes(selected) ? selected : "";

  function commit(patch: Partial<Draft>) {
    onChange({ ...answer, draft: { ...(answer.draft as object), ...patch } });
    setError("");
  }

  // Smallest unused qN, so the sequence is q0, q1, q2, ... and gaps get reused.
  function nextId() {
    const used = new Set(states);
    let i = 0;
    while (used.has(`q${i}`)) i++;
    return `q${i}`;
  }

  function addState() {
    const id = nextId();
    const n = states.length;
    commit({
      states: [...states, id],
      start: start && states.includes(start) ? start : id,
      layout: { ...layout, [id]: { x: 120 + (n % 5) * 140, y: 120 + Math.floor(n / 5) * 140 } },
    });
    setSelected(id);
  }

  function renameState() {
    if (!current) return setError("Select a state first.");
    const name = newName.trim();
    if (!name) return setError("Type a new name.");
    if (/\s/.test(name)) return setError("State names can't contain spaces.");
    if (name !== current && states.includes(name)) return setError(`A state named "${name}" already exists.`);
    const swap = (s: string) => (s === current ? name : s);
    const { [current]: pos, ...restLayout } = layout;
    commit({
      states: states.map(swap),
      start: swap(start),
      accept: accept.map(swap),
      transitions: transitions.map((t) => ({ ...t, from: swap(t.from), to: swap(t.to) })),
      layout: pos ? { ...restLayout, [name]: pos } : restLayout,
    });
    setSelected(name);
    setNewName("");
  }

  function toggleFinal() {
    if (!current) return setError("Select a state first.");
    commit({ accept: accept.includes(current) ? accept.filter((s) => s !== current) : [...accept, current] });
  }

  function makeStart() {
    if (!current) return setError("Select a state first.");
    commit({ start: current });
  }

  function deleteState() {
    if (!current) return setError("Select a state first.");
    const remaining = states.filter((s) => s !== current);
    const { [current]: _removed, ...restLayout } = layout;
    commit({
      states: remaining,
      start: start === current ? (remaining[0] ?? "") : start,
      accept: accept.filter((s) => s !== current),
      transitions: transitions.filter((t) => t.from !== current && t.to !== current),
      layout: restLayout,
    });
    setSelected("");
  }

  function clearAll() {
    if (states.length === 0 && transitions.length === 0) return;
    if (!window.confirm("Remove all states and transitions?")) return;
    commit({ states: [], start: "", accept: [], transitions: [], layout: {} });
    setSelected("");
  }

  const isFinal = current !== "" && accept.includes(current);

  return (
    <div className="stack">
      <div className="row">
        <button type="button" onClick={addState}>
          + State
        </button>
        <select value={current} onChange={(e) => setSelected(e.target.value)} aria-label="Selected state">
          <option value="">Select a state…</option>
          {states.map((s) => (
            <option key={s} value={s}>
              {s}
              {s === start ? " (start)" : ""}
              {accept.includes(s) ? " (final)" : ""}
            </option>
          ))}
        </select>
        <input
          className="short"
          placeholder="New name"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              renameState();
            }
          }}
          aria-label="New state name"
        />
        <button type="button" onClick={renameState} disabled={!current}>
          Rename
        </button>
        <button type="button" onClick={toggleFinal} disabled={!current}>
          {isFinal ? "Remove final" : "Final state"}
        </button>
        <button type="button" onClick={makeStart} disabled={!current || current === start}>
          Start state
        </button>
        <button type="button" onClick={deleteState} disabled={!current}>
          Delete state
        </button>
        <button type="button" onClick={clearAll} disabled={states.length === 0 && transitions.length === 0}>
          Clear all
        </button>
      </div>
      {error && (
        <p className="feedback bad" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
