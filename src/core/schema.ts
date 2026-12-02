import { z } from "zod";
import { type Dfa, type Nfa, type Result, NONE } from "./types";

/** Hard caps so one submission cannot exhaust the grader. */
export const LIMITS = {
  states: 200,
  alphabet: 10,
  transitions: 4000,
  regexLength: 500,
  grammarLength: 2000,
} as const;

export const EPSILON = "ε";
export const EMPTY_SET = "∅";
const RESERVED = new Set([EPSILON, EMPTY_SET, "(", ")", "*", "+", "|", "-", ">", ","]);

export const isEpsilon = (symbol: string) => symbol === "" || symbol === EPSILON;

const symbol = z
  .string()
  .refine(
    (s) => [...s].length === 1 && !RESERVED.has(s) && s.trim() === s,
    "alphabet symbols must be single characters other than ε ∅ ( ) * + | - > , and whitespace",
  );
const alphabet = z.array(symbol).min(1).max(LIMITS.alphabet);
const stateName = z.string().min(1).max(32);
const position = z.object({ x: z.number(), y: z.number() });
const transition = z.object({ from: stateName, symbol: z.string(), to: stateName });

const machineFields = {
  alphabet,
  states: z.array(stateName).min(1).max(LIMITS.states),
  start: stateName,
  accept: z.array(stateName),
  transitions: z.array(transition).max(LIMITS.transitions),
  layout: z.record(z.string(), position).optional(),
};

export const automatonSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("dfa"), ...machineFields }),
  z.object({ type: z.literal("nfa"), ...machineFields }),
  z.object({ type: z.literal("regex"), alphabet, regex: z.string().max(LIMITS.regexLength) }),
  z.object({
    type: z.literal("cfg"),
    alphabet,
    start: z.string().min(1),
    productions: z.string().min(1).max(LIMITS.grammarLength),
  }),
]);

export type AutomatonJson = z.infer<typeof automatonSchema>;
export type MachineJson = Extract<AutomatonJson, { type: "dfa" | "nfa" }>;
export type DfaJson = Extract<AutomatonJson, { type: "dfa" }>;

/** Validates untrusted JSON: shape via zod, then cross-references between fields. */
export function parseAutomaton(input: unknown): Result<AutomatonJson> {
  const parsed = automatonSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`),
    };
  }
  const data = parsed.data;
  const errors =
    data.type === "dfa" || data.type === "nfa"
      ? machineErrors(data)
      : duplicateErrors("alphabet symbol", data.alphabet);
  return errors.length ? { ok: false, errors } : { ok: true, value: data };
}

function duplicateErrors(what: string, items: readonly string[]): string[] {
  const seen = new Set<string>();
  const dups = new Set(items.filter((x) => seen.has(x) || !seen.add(x)));
  return [...dups].map((d) => `duplicate ${what} '${d}'`);
}

function machineErrors(m: MachineJson): string[] {
  const errors = [...duplicateErrors("alphabet symbol", m.alphabet), ...duplicateErrors("state", m.states)];
  const states = new Set(m.states);
  const symbols = new Set(m.alphabet);
  if (!states.has(m.start)) errors.push(`start state '${m.start}' is not a declared state`);
  for (const a of m.accept) if (!states.has(a)) errors.push(`accept state '${a}' is not a declared state`);

  const targets = new Map<string, string>();
  for (const t of m.transitions) {
    const where = `transition ${t.from} --${t.symbol || EPSILON}--> ${t.to}`;
    if (!states.has(t.from)) errors.push(`${where}: unknown state '${t.from}'`);
    if (!states.has(t.to)) errors.push(`${where}: unknown state '${t.to}'`);
    if (isEpsilon(t.symbol)) {
      if (m.type === "dfa") errors.push(`${where}: a DFA cannot have ε-transitions`);
      continue;
    }
    if (!symbols.has(t.symbol)) errors.push(`${where}: '${t.symbol}' is not in the alphabet`);
    if (m.type !== "dfa") continue;
    const key = `${t.from}\u0000${t.symbol}`;
    const previous = targets.get(key);
    if (previous !== undefined && previous !== t.to) {
      errors.push(`nondeterministic: ${t.from} on '${t.symbol}' goes to both ${previous} and ${t.to}`);
    }
    targets.set(key, t.to);
  }
  return errors;
}

/** Converts a validated DFA to index form; missing transitions become NONE. */
export function toDfa(m: DfaJson): Dfa {
  const index = new Map(m.states.map((s, i) => [s, i]));
  const sym = new Map(m.alphabet.map((a, i) => [a, i]));
  const delta = m.states.map(() => m.alphabet.map(() => NONE));
  for (const t of m.transitions) delta[index.get(t.from)!][sym.get(t.symbol)!] = index.get(t.to)!;
  const accept = new Set(m.accept);
  return {
    alphabet: [...m.alphabet],
    names: [...m.states],
    start: index.get(m.start)!,
    accept: m.states.map((s) => accept.has(s)),
    delta,
  };
}

/** Converts a validated DFA or NFA to NFA index form. */
export function toNfa(m: MachineJson): Nfa {
  const index = new Map(m.states.map((s, i) => [s, i]));
  const sym = new Map(m.alphabet.map((a, i) => [a, i]));
  const delta = m.states.map(() => m.alphabet.map(() => new Set<number>()));
  const eps = m.states.map(() => new Set<number>());
  for (const t of m.transitions) {
    const from = index.get(t.from)!;
    const to = index.get(t.to)!;
    if (isEpsilon(t.symbol)) eps[from].add(to);
    else delta[from][sym.get(t.symbol)!].add(to);
  }
  const accept = new Set(m.accept);
  return {
    alphabet: [...m.alphabet],
    names: [...m.states],
    start: index.get(m.start)!,
    accept: m.states.map((s) => accept.has(s)),
    delta: delta.map((row) => row.map((set) => [...set])),
    eps: eps.map((set) => [...set]),
  };
}
