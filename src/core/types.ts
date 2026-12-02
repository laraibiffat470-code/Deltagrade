/**
 * Index-based automata used inside the core. States are 0..n-1 and symbols are
 * indexes into `alphabet`, so algorithms work on arrays instead of string maps.
 */
export const NONE = -1;

export interface Dfa {
  readonly alphabet: readonly string[];
  readonly names: readonly string[];
  readonly start: number;
  readonly accept: readonly boolean[];
  /** delta[state][symbol] = next state, or NONE when the transition is missing. */
  readonly delta: readonly (readonly number[])[];
}

export interface Nfa {
  readonly alphabet: readonly string[];
  readonly names: readonly string[];
  readonly start: number;
  readonly accept: readonly boolean[];
  /** delta[state][symbol] = successor states. */
  readonly delta: readonly (readonly (readonly number[])[])[];
  /** eps[state] = states reachable by one ε-move. */
  readonly eps: readonly (readonly number[])[];
}

export type Result<T> = { ok: true; value: T } | { ok: false; errors: string[] };
