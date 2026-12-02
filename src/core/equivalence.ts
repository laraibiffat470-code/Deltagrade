import { complete } from "./dfa";
import type { Dfa } from "./types";

export interface Counterexample {
  /** The word ("" is the empty word). */
  readonly word: string;
  /** Whether the reference accepts it (the submission does the opposite). */
  readonly shouldAccept: boolean;
}

interface Product {
  readonly ref: Dfa;
  readonly sub: Dfa;
  /** subSymbol[a] = index in sub.alphabet of ref.alphabet[a]. */
  readonly subSymbol: readonly number[];
  readonly width: number;
}

function product(reference: Dfa, submission: Dfa): Product {
  const ref = complete(reference);
  const sub = complete(submission);
  const subSymbol = ref.alphabet.map((a) => sub.alphabet.indexOf(a));
  if (subSymbol.includes(-1) || ref.alphabet.length !== sub.alphabet.length) {
    throw new Error("product construction needs both automata over the same alphabet");
  }
  return { ref, sub, subSymbol, width: sub.names.length };
}

const pairNext = (P: Product, pair: number, a: number) =>
  P.ref.delta[Math.floor(pair / P.width)][a] * P.width + P.sub.delta[pair % P.width][P.subSymbol[a]];
const disagrees = (P: Product, pair: number) =>
  P.ref.accept[Math.floor(pair / P.width)] !== P.sub.accept[pair % P.width];

/**
 * BFS over the product automaton, trying symbols in the reference's alphabet order.
 * Pairs are dequeued in shortlex order of the first word reaching them, so the first
 * disagreeing pair gives the shortest (and, among those, alphabetically first) counterexample.
 * Returns null when the languages are equal.
 */
export function findCounterexample(reference: Dfa, submission: Dfa): Counterexample | null {
  const P = product(reference, submission);
  const startPair = P.ref.start * P.width + P.sub.start;
  const parent = new Map<number, readonly [number, number]>([[startPair, [-1, -1]]]);
  const queue = [startPair];
  for (let i = 0; i < queue.length; i++) {
    const pair = queue[i];
    if (disagrees(P, pair)) {
      const symbols: string[] = [];
      for (let at = pair; parent.get(at)![0] !== -1; at = parent.get(at)![0]) {
        symbols.push(P.ref.alphabet[parent.get(at)![1]]);
      }
      return { word: symbols.reverse().join(""), shouldAccept: P.ref.accept[Math.floor(pair / P.width)] };
    }
    for (let a = 0; a < P.ref.alphabet.length; a++) {
      const next = pairNext(P, pair, a);
      if (!parent.has(next)) {
        parent.set(next, [pair, a]);
        queue.push(next);
      }
    }
  }
  return null;
}

/**
 * Fraction of words of each length 0..maxLength on which the automata agree,
 * by counting paths through the product automaton (no enumeration).
 */
export function agreementByLength(reference: Dfa, submission: Dfa, maxLength: number): number[] {
  const P = product(reference, submission);
  const k = P.ref.alphabet.length;
  let counts = new Map([[P.ref.start * P.width + P.sub.start, 1]]);
  const ratios: number[] = [];
  for (let len = 0; len <= maxLength; len++) {
    let agree = 0;
    for (const [pair, c] of counts) if (!disagrees(P, pair)) agree += c;
    ratios.push(agree / k ** len);
    const next = new Map<number, number>();
    for (const [pair, c] of counts) {
      for (let a = 0; a < k; a++) {
        const to = pairNext(P, pair, a);
        next.set(to, (next.get(to) ?? 0) + c);
      }
    }
    counts = next;
  }
  return ratios;
}
