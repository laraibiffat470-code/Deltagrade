import { trim } from "./dfa";
import { EMPTY, EPS, concat, star, sym, union, type Regex } from "./regex";
import { type Dfa, NONE } from "./types";

/**
 * State elimination on a generalized NFA. States with the fewest in×out edges go first,
 * which keeps the output shorter. Display only: grading never relies on this output.
 */
export function dfaToRegex(input: Dfa): Regex {
  const dfa = trim(input);
  const n = dfa.names.length;
  const S = n;
  const F = n + 1;
  const R: Regex[][] = Array.from({ length: n + 2 }, () => Array.from({ length: n + 2 }, () => EMPTY));
  R[S][dfa.start] = EPS;
  dfa.delta.forEach((row, p) => {
    if (dfa.accept[p]) R[p][F] = EPS;
    row.forEach((q, a) => {
      if (q !== NONE) R[p][q] = union(R[p][q], sym(dfa.alphabet[a]));
    });
  });

  const remaining = new Set(Array.from({ length: n }, (_, i) => i));
  const alive = () => [...remaining, S, F];
  while (remaining.size) {
    const cost = (k: number) => {
      const others = alive().filter((x) => x !== k);
      const ins = others.filter((i) => R[i][k].kind !== "empty").length;
      const outs = others.filter((j) => R[k][j].kind !== "empty").length;
      return ins * outs;
    };
    const k = [...remaining].reduce((best, x) => (cost(x) < cost(best) ? x : best));
    remaining.delete(k);
    const loop = star(R[k][k]);
    for (const i of alive()) {
      if (R[i][k].kind === "empty") continue;
      for (const j of alive()) {
        if (R[k][j].kind === "empty") continue;
        R[i][j] = union(R[i][j], concat(R[i][k], concat(loop, R[k][j])));
      }
    }
  }
  return R[S][F];
}
