// Readers for the public AutomataTutor dataset (https://github.com/AutomataTutor/automatatutor-data):
// CSV rows of "English description", "teacher's solution", "student attempt", where both automata are
// AutomataTutor XML. Used by Evaluation 2 to obtain real, already-anonymous student submissions.
import { parseAutomaton, type MachineJson } from "../../src/core/schema";
import type { Result } from "../../src/core/types";

/**
 * RFC 4180 CSV: quoted fields may contain commas, newlines and doubled quotes ("").
 * The dataset's XML columns span many lines, so a line-based split would break them.
 * Lenient like Python's csv module: a quote opens a quoted field only at the start of the field, and is literal
 * elsewhere. One file of the dataset (dfa2.csv) has such a stray quote; a strict reader would swallow 1,000+ rows.
 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let atStart = true;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
      continue;
    }
    if (c === '"' && atStart) {
      quoted = true;
      atStart = false;
    } else if (c === ",") {
      row.push(field);
      field = "";
      atStart = true;
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      atStart = true;
    } else {
      field += c;
      atStart = false;
    }
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const ENTITIES: Record<string, string> = { "&lt;": "<", "&gt;": ">", "&amp;": "&", "&quot;": '"', "&apos;": "'" };
const decode = (s: string) => s.replace(/&(lt|gt|amp|quot|apos);/g, (m) => ENTITIES[m]).trim();
const tag = (block: string, name: string) => block.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`))?.[1];
const sids = (block: string) => [...block.matchAll(/<state\s+sid\s*=\s*['"]([^'"]*)['"]/g)].map((m) => m[1]);

/**
 * Imports an AutomataTutor DFA/NFA drawing:
 *   <automaton><alphabet><symbol>a</symbol>…</alphabet>
 *     <stateSet><state sid='0'><label>0</label><posX>…</posX><posY>…</posY></state>…</stateSet>
 *     <transitionSet><transition tid='0'><from>0</from><to>1</to><read>a</read>…</transition>…</transitionSet>
 *     <acceptingSet><state sid='3'/></acceptingSet><initState><state sid='0'/></initState></automaton>
 * shortcut: a small regex reader for this fixed layout (as for JFLAP), not a general XML parser.
 * States keep their drawn labels when those are unique, otherwise they become q<sid>. Repeated identical edges are
 * merged; two different targets for one symbol, or an empty label, make the answer an NFA.
 */
export function parseAutomataTutor(xml: string, exerciseAlphabet?: readonly string[]): Result<MachineJson> {
  const stateSet = tag(xml, "stateSet");
  const transitionSet = tag(xml, "transitionSet") ?? "";
  if (stateSet === undefined) return { ok: false, errors: ["not an AutomataTutor automaton: no <stateSet>"] };

  const drawn: { sid: string; label: string; x: number; y: number }[] = [];
  for (const m of stateSet.matchAll(/<state\s+sid\s*=\s*['"]([^'"]*)['"][^>]*>([\s\S]*?)<\/state>/g)) {
    drawn.push({ sid: m[1], label: decode(tag(m[2], "label") ?? ""), x: Number(tag(m[2], "posX")), y: Number(tag(m[2], "posY")) });
  }
  if (drawn.length === 0) return { ok: false, errors: ["the automaton has no states"] };
  const labels = drawn.map((s) => s.label);
  const useLabels = labels.every((l) => l !== "" && l.length <= 32) && new Set(labels).size === labels.length;
  const name = new Map(drawn.map((s) => [s.sid, useLabels ? s.label : `q${s.sid}`]));

  const start = sids(tag(xml, "initState") ?? "")[0];
  if (start === undefined || !name.has(start)) return { ok: false, errors: ["the automaton has no valid initial state"] };
  const accept = [...new Set(sids(tag(xml, "acceptingSet") ?? ""))];
  if (accept.some((s) => !name.has(s))) return { ok: false, errors: ["an accepting state is not a declared state"] };

  const seen = new Set<string>();
  const transitions: { from: string; symbol: string; to: string }[] = [];
  for (const m of transitionSet.matchAll(/<transition\b[^>]*>([\s\S]*?)<\/transition>/g)) {
    const from = name.get(decode(tag(m[1], "from") ?? ""));
    const to = name.get(decode(tag(m[1], "to") ?? ""));
    if (!from || !to) return { ok: false, errors: ["a transition refers to an unknown state"] };
    const symbol = decode(tag(m[1], "read") ?? "");
    const key = `${from}\u0000${symbol}\u0000${to}`;
    if (!seen.has(key)) transitions.push({ from, symbol, to });
    seen.add(key);
  }

  const declared = [...(tag(xml, "alphabet") ?? "").matchAll(/<symbol>([\s\S]*?)<\/symbol>/g)].map((m) => decode(m[1]));
  const alphabet = exerciseAlphabet ? [...exerciseAlphabet] : declared;
  const targets = new Set<string>();
  const deterministic = transitions.every((t) => t.symbol !== "" && !targets.has(`${t.from}\u0000${t.symbol}`) && targets.add(`${t.from}\u0000${t.symbol}`));
  const layout = Object.fromEntries(
    drawn.filter((s) => Number.isFinite(s.x) && Number.isFinite(s.y)).map((s) => [name.get(s.sid)!, { x: Math.round(s.x), y: Math.round(s.y) }]),
  );
  const machine = {
    type: deterministic ? "dfa" : "nfa",
    alphabet,
    states: drawn.map((s) => name.get(s.sid)!),
    start: name.get(start)!,
    accept: accept.map((s) => name.get(s)!),
    transitions,
    layout,
  };
  const parsed = parseAutomaton(machine);
  return parsed.ok ? { ok: true, value: parsed.value as MachineJson } : parsed;
}

/** Deterministic PRNG (mulberry32) so the sample can be drawn again from the seed. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** k distinct items chosen uniformly at random (partial Fisher–Yates), in the order they were drawn. */
export function sample<T>(items: readonly T[], k: number, random: () => number): T[] {
  const pool = [...items];
  const n = Math.min(k, pool.length);
  for (let i = 0; i < n; i++) {
    const j = i + Math.floor(random() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, n);
}

/** The transition table an instructor reads: one row per state, "→" start, "*" accepting, "–" missing. */
export function transitionTable(m: MachineJson): string {
  const cell = (from: string, symbol: string) => {
    const to = m.transitions.filter((t) => t.from === from && t.symbol === symbol).map((t) => t.to);
    return to.length ? to.join(",") : "–";
  };
  const hasEps = m.transitions.some((t) => t.symbol === "");
  const header = ["state", ...m.alphabet, ...(hasEps ? ["ε"] : [])];
  const body = m.states.map((s) => [
    `${s === m.start ? "→" : ""}${m.accept.includes(s) ? "*" : ""}${s}`,
    ...m.alphabet.map((a) => cell(s, a)),
    ...(hasEps ? [cell(s, "")] : []),
  ]);
  return [header, header.map(() => "---"), ...body].map((r) => `| ${r.join(" | ")} |`).join("\n");
}
