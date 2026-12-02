import { EMPTY_SET } from "./schema";
import type { Dfa, Nfa, Result } from "./types";

/** Cap on subset construction so a hostile NFA cannot exhaust the server. */
export const MAX_DFA_STATES = 5000;

export function epsilonClosure(nfa: Nfa, states: Iterable<number>): number[] {
  const seen = new Set(states);
  const stack = [...seen];
  while (stack.length) {
    for (const next of nfa.eps[stack.pop()!]) {
      if (!seen.has(next)) {
        seen.add(next);
        stack.push(next);
      }
    }
  }
  return [...seen].sort((a, b) => a - b);
}

function step(nfa: Nfa, states: readonly number[], symbol: number): number[] {
  return epsilonClosure(nfa, states.flatMap((q) => nfa.delta[q][symbol]));
}

export function nfaAccepts(nfa: Nfa, word: string): boolean {
  let current = epsilonClosure(nfa, [nfa.start]);
  for (const c of word) {
    const symbol = nfa.alphabet.indexOf(c);
    if (symbol < 0) return false;
    current = step(nfa, current, symbol);
  }
  return current.some((q) => nfa.accept[q]);
}

/** Subset construction. The result is complete (∅ becomes an ordinary dead state). */
export function determinize(nfa: Nfa, maxStates: number = MAX_DFA_STATES): Result<Dfa> {
  const sets: number[][] = [];
  const ids = new Map<string, number>();
  const delta: number[][] = [];
  const idOf = (set: number[]): number => {
    const key = set.join(",");
    let id = ids.get(key);
    if (id === undefined) {
      id = sets.length;
      ids.set(key, id);
      sets.push(set);
    }
    return id;
  };

  idOf(epsilonClosure(nfa, [nfa.start]));
  for (let current = 0; current < sets.length; current++) {
    if (sets.length > maxStates) {
      return {
        ok: false,
        errors: [`converting this automaton to a DFA needs more than ${maxStates} states; please simplify it`],
      };
    }
    delta.push(nfa.alphabet.map((_, a) => idOf(step(nfa, sets[current], a))));
  }
  return {
    ok: true,
    value: {
      alphabet: [...nfa.alphabet],
      names: sets.map((s) => (s.length ? `{${s.map((q) => nfa.names[q]).join(",")}}` : EMPTY_SET)),
      start: 0,
      accept: sets.map((s) => s.some((q) => nfa.accept[q])),
      delta,
    },
  };
}
