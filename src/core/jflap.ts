import { EPSILON, parseAutomaton, type MachineJson } from "./schema";
import type { Result } from "./types";

const ENTITIES: Record<string, string> = { "&lt;": "<", "&gt;": ">", "&amp;": "&", "&quot;": '"', "&apos;": "'" };
const decode = (s: string) => s.replace(/&(lt|gt|amp|quot|apos);/g, (m) => ENTITIES[m]);
const tag = (block: string, name: string) => block.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`))?.[1];
const attr = (open: string, name: string) => open.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];

/**
 * Imports a JFLAP finite-automaton file (.jff, versions 7 and 8).
 * shortcut: a small regex reader for JFLAP's fixed layout, not a general XML parser; upgrade if other XML must be read.
 * The alphabet comes from the exercise when given, else from the symbols used.
 */
export function parseJflap(xml: string, exerciseAlphabet?: readonly string[]): Result<MachineJson> {
  const type = tag(xml, "type")?.trim();
  if (type !== "fa") return { ok: false, errors: [`this JFLAP file is a "${type ?? "unknown"}" machine; only finite automata (fa) can be imported`] };

  const ids = new Map<string, string>();
  const names = new Set<string>();
  const states: string[] = [];
  const accept: string[] = [];
  const layout: Record<string, { x: number; y: number }> = {};
  let start: string | null = null;
  for (const m of xml.matchAll(/<state\b([^>]*)>([\s\S]*?)<\/state>/g)) {
    const id = attr(m[1], "id");
    if (id === undefined) return { ok: false, errors: ["a JFLAP state has no id"] };
    let name = decode(attr(m[1], "name") ?? `q${id}`);
    if (names.has(name)) name = `${name}#${id}`;
    names.add(name);
    ids.set(id, name);
    states.push(name);
    const x = Number(tag(m[2], "x"));
    const y = Number(tag(m[2], "y"));
    if (Number.isFinite(x) && Number.isFinite(y)) layout[name] = { x: Math.round(x), y: Math.round(y) };
    if (/<initial\s*\/>/.test(m[2])) start = name;
    if (/<final\s*\/>/.test(m[2])) accept.push(name);
  }
  if (states.length === 0) return { ok: false, errors: ["the JFLAP file has no states"] };
  if (start === null) return { ok: false, errors: ["the JFLAP file has no initial state"] };

  const transitions: { from: string; symbol: string; to: string }[] = [];
  for (const m of xml.matchAll(/<transition>([\s\S]*?)<\/transition>/g)) {
    const from = ids.get(tag(m[1], "from")?.trim() ?? "");
    const to = ids.get(tag(m[1], "to")?.trim() ?? "");
    if (!from || !to) return { ok: false, errors: ["a JFLAP transition refers to an unknown state"] };
    const read = decode(tag(m[1], "read") ?? "");
    if ([...read].length > 1) return { ok: false, errors: [`a transition reads "${read}"; only single symbols are supported`] };
    transitions.push({ from, symbol: read === "" ? EPSILON : read, to });
  }

  const symbols = transitions.map((t) => t.symbol).filter((s) => s !== EPSILON);
  const alphabet = exerciseAlphabet ? [...exerciseAlphabet] : [...new Set(symbols)].sort();
  const seen = new Set<string>();
  const deterministic = transitions.every((t) => t.symbol !== EPSILON && !seen.has(`${t.from}\u0000${t.symbol}`) && seen.add(`${t.from}\u0000${t.symbol}`));
  const machine = { type: deterministic ? "dfa" : "nfa", alphabet, states, start, accept, transitions, layout };
  const parsed = parseAutomaton(machine);
  return parsed.ok ? { ok: true, value: parsed.value as MachineJson } : parsed;
}
