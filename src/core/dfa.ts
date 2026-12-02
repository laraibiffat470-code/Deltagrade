import { type Dfa, NONE } from "./types";

export interface MissingTransition {
  readonly state: string;
  readonly symbol: string;
}

export function missingTransitions(dfa: Dfa): MissingTransition[] {
  return dfa.delta.flatMap((row, q) =>
    row.flatMap((to, a) => (to === NONE ? [{ state: dfa.names[q], symbol: dfa.alphabet[a] }] : [])),
  );
}

export const isComplete = (dfa: Dfa): boolean => missingTransitions(dfa).length === 0;

function freshName(base: string, taken: readonly string[]): string {
  let name = base;
  while (taken.includes(name)) name += "'";
  return name;
}

/** Adds a rejecting dead state for missing transitions; returns the input if already complete. */
export function complete(dfa: Dfa): Dfa {
  if (isComplete(dfa)) return dfa;
  const dead = dfa.names.length;
  return {
    ...dfa,
    names: [...dfa.names, freshName("dead", dfa.names)],
    accept: [...dfa.accept, false],
    delta: [...dfa.delta.map((row) => row.map((to) => (to === NONE ? dead : to))), dfa.alphabet.map(() => dead)],
  };
}

/**
 * Drops unreachable states and renumbers the rest in BFS order (symbols in alphabet order).
 * The order depends only on structure, so isomorphic DFAs get identical tables.
 */
export function trim(dfa: Dfa): Dfa {
  const order = [dfa.start];
  const newId = new Map([[dfa.start, 0]]);
  for (let i = 0; i < order.length; i++) {
    for (const to of dfa.delta[order[i]]) {
      if (to !== NONE && !newId.has(to)) {
        newId.set(to, order.length);
        order.push(to);
      }
    }
  }
  return {
    alphabet: dfa.alphabet,
    names: order.map((q) => dfa.names[q]),
    start: 0,
    accept: order.map((q) => dfa.accept[q]),
    delta: order.map((q) => dfa.delta[q].map((to) => (to === NONE ? NONE : newId.get(to)!))),
  };
}

/** Runs the DFA from `from`; returns the final state or NONE if a transition is missing. */
export function run(dfa: Dfa, word: string, from: number = dfa.start): number {
  let q = from;
  for (const c of word) {
    const a = dfa.alphabet.indexOf(c);
    if (a < 0 || q === NONE) return NONE;
    q = dfa.delta[q][a];
  }
  return q;
}

export function dfaAccepts(dfa: Dfa, word: string): boolean {
  const q = run(dfa, word);
  return q !== NONE && dfa.accept[q];
}
