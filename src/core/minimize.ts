import { complete, trim } from "./dfa";
import type { Dfa } from "./types";

/**
 * Moore partition refinement. Returns the minimal complete DFA, states in BFS order,
 * each named after the original states it merges.
 */
export function minimize(input: Dfa): Dfa {
  const dfa = complete(trim(input));
  let block: number[] = dfa.accept.map((a) => (a ? 1 : 0));
  let count = new Set(block).size;
  for (;;) {
    const signatures = new Map<string, number>();
    const next = dfa.delta.map((row, q) => {
      const key = [block[q], ...row.map((to) => block[to])].join(",");
      if (!signatures.has(key)) signatures.set(key, signatures.size);
      return signatures.get(key)!;
    });
    block = next;
    if (signatures.size === count) break;
    count = signatures.size;
  }

  const members: string[][] = Array.from({ length: count }, () => []);
  const representative: number[] = [];
  block.forEach((b, q) => {
    if (members[b].length === 0) representative[b] = q;
    members[b].push(dfa.names[q]);
  });
  return trim({
    alphabet: dfa.alphabet,
    names: members.map((m) => (m.length === 1 ? m[0] : `{${m.join(",")}}`)),
    start: block[dfa.start],
    accept: representative.map((q) => dfa.accept[q]),
    delta: representative.map((q) => dfa.delta[q].map((to) => block[to])),
  });
}
