import { EPSILON, isEpsilon, parseAutomaton, type MachineJson } from "../core/schema";
import type { Result } from "../core/types";

/** Editable automaton. Every operation returns a new draft (never mutates). */
export interface Point {
  readonly x: number;
  readonly y: number;
}
export interface Transition {
  readonly from: string;
  readonly symbol: string;
  readonly to: string;
}
export interface Draft {
  readonly type: "dfa" | "nfa";
  readonly alphabet: readonly string[];
  readonly states: readonly string[];
  readonly start: string | null;
  readonly accept: readonly string[];
  readonly transitions: readonly Transition[];
  readonly layout: Readonly<Record<string, Point>>;
}

export const MAX_NAME_LENGTH = 32;

export const emptyDraft = (type: Draft["type"], alphabet: readonly string[]): Draft => ({
  type,
  alphabet,
  states: [],
  start: null,
  accept: [],
  transitions: [],
  layout: {},
});

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const err = <T>(message: string): Result<T> => ({ ok: false, errors: [message] });

export function nextStateName(d: Draft): string {
  for (let i = 0; ; i++) if (!d.states.includes(`q${i}`)) return `q${i}`;
}

/** Default spot for a new state: a row layout that avoids existing positions. */
export function freePosition(d: Draft): Point {
  const taken = Object.values(d.layout);
  for (let i = 0; ; i++) {
    const p = { x: 100 + (i % 6) * 120, y: 100 + Math.floor(i / 6) * 120 };
    if (!taken.some((t) => Math.abs(t.x - p.x) < 40 && Math.abs(t.y - p.y) < 40)) return p;
  }
}

export function addState(d: Draft, at: Point = freePosition(d)): Draft {
  const name = nextStateName(d);
  return { ...d, states: [...d.states, name], start: d.start ?? name, layout: { ...d.layout, [name]: at } };
}

export const moveState = (d: Draft, name: string, at: Point): Draft => ({ ...d, layout: { ...d.layout, [name]: at } });

export function removeState(d: Draft, name: string): Draft {
  const layout = Object.fromEntries(Object.entries(d.layout).filter(([k]) => k !== name));
  return {
    ...d,
    states: d.states.filter((s) => s !== name),
    start: d.start === name ? null : d.start,
    accept: d.accept.filter((s) => s !== name),
    transitions: d.transitions.filter((t) => t.from !== name && t.to !== name),
    layout,
  };
}

export function renameState(d: Draft, from: string, rawTo: string): Result<Draft> {
  const to = rawTo.trim();
  if (!to) return err("a state name cannot be empty");
  if (to.length > MAX_NAME_LENGTH) return err(`state names are at most ${MAX_NAME_LENGTH} characters`);
  if (to !== from && d.states.includes(to)) return err(`there is already a state named ${to}`);
  const swap = (s: string) => (s === from ? to : s);
  const layout = Object.fromEntries(Object.entries(d.layout).map(([k, v]) => [swap(k), v]));
  return ok({
    ...d,
    states: d.states.map(swap),
    start: d.start === null ? null : swap(d.start),
    accept: d.accept.map(swap),
    transitions: d.transitions.map((t) => ({ ...t, from: swap(t.from), to: swap(t.to) })),
    layout,
  });
}

export const setStart = (d: Draft, name: string): Draft => ({ ...d, start: name });

export const toggleAccept = (d: Draft, name: string): Draft => ({
  ...d,
  accept: d.accept.includes(name) ? d.accept.filter((s) => s !== name) : [...d.accept, name],
});

/** "a, b ε" → ["a","b","ε"]. "eps" is accepted as a typing shortcut for ε. */
export function parseLabel(label: string, alphabet: readonly string[], allowEpsilon: boolean): Result<string[]> {
  const parts = label
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((p) => (p === "eps" ? EPSILON : p));
  const symbols: string[] = [];
  for (const p of parts) {
    if (isEpsilon(p)) {
      if (!allowEpsilon) return err("ε-transitions are only allowed in an NFA");
    } else if (!alphabet.includes(p)) {
      return err(`'${p}' is not in the alphabet {${alphabet.join(", ")}}`);
    }
    if (!symbols.includes(p)) symbols.push(p);
  }
  return ok(symbols);
}

/** Replaces all transitions from→to with the symbols in `label`; an empty label deletes them. */
export function setEdgeLabel(d: Draft, from: string, to: string, label: string): Result<Draft> {
  const parsed = parseLabel(label, d.alphabet, d.type === "nfa");
  if (!parsed.ok) return parsed;
  const others = d.transitions.filter((t) => !(t.from === from && t.to === to));
  if (d.type === "dfa") {
    for (const symbol of parsed.value) {
      const clash = others.find((t) => t.from === from && t.symbol === symbol);
      if (clash) return err(`${from} already goes to ${clash.to} on '${symbol}'; a DFA allows only one`);
    }
  }
  return ok({ ...d, transitions: [...others, ...parsed.value.map((symbol) => ({ from, symbol, to }))] });
}

export interface EdgeLabel {
  readonly from: string;
  readonly to: string;
  readonly label: string;
}

/** One entry per (from, to) pair with its symbols joined, in first-seen order. */
export function edgeLabels(d: Draft): EdgeLabel[] {
  const groups = new Map<string, { from: string; to: string; symbols: string[] }>();
  for (const t of d.transitions) {
    const key = JSON.stringify([t.from, t.to]);
    const g = groups.get(key) ?? { from: t.from, to: t.to, symbols: [] };
    g.symbols.push(t.symbol);
    groups.set(key, g);
  }
  return [...groups.values()].map((g) => ({ from: g.from, to: g.to, label: g.symbols.join(", ") }));
}

/** Submission JSON. Checks what the editor can know; the grader validates the rest. */
export function toJson(d: Draft): Result<MachineJson> {
  if (d.states.length === 0) return err("add at least one state");
  if (d.start === null) return err("mark one state as the start state");
  const json = {
    type: d.type,
    alphabet: [...d.alphabet],
    states: [...d.states],
    start: d.start,
    accept: [...d.accept],
    transitions: d.transitions.map((t) => ({ ...t })),
    layout: { ...d.layout },
  };
  const parsed = parseAutomaton(json);
  return parsed.ok ? ok(parsed.value as MachineJson) : parsed;
}

/** Imports JSON (e.g. an exported file); states without positions are placed on a circle. */
export function fromJson(input: unknown): Result<Draft> {
  const parsed = parseAutomaton(input);
  if (!parsed.ok) return parsed;
  const m = parsed.value;
  if (m.type !== "dfa" && m.type !== "nfa") return err("only DFA and NFA files can be opened in the editor");
  const radius = Math.max(120, m.states.length * 25);
  const layout: Record<string, Point> = {};
  m.states.forEach((s, i) => {
    const angle = (2 * Math.PI * i) / m.states.length - Math.PI;
    layout[s] = m.layout?.[s] ?? {
      x: Math.round(radius + 80 + radius * Math.cos(angle)),
      y: Math.round(radius + 60 + radius * Math.sin(angle)),
    };
  });
  return ok({
    type: m.type,
    alphabet: m.alphabet,
    states: m.states,
    start: m.start,
    accept: m.accept,
    transitions: m.transitions.map((t) => ({ ...t, symbol: isEpsilon(t.symbol) ? EPSILON : t.symbol })),
    layout,
  });
}
