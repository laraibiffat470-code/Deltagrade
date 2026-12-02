/** Statistics for comparing auto-grades with instructor marks, and for scoring the usability study. */

const mean = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export function pearson(x: readonly number[], y: readonly number[]): number {
  if (x.length !== y.length || x.length < 2) throw new Error("pearson needs two equal-length samples of size ≥ 2");
  const mx = mean(x);
  const my = mean(y);
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  x.forEach((xi, i) => {
    sxy += (xi - mx) * (y[i] - my);
    sxx += (xi - mx) ** 2;
    syy += (y[i] - my) ** 2;
  });
  return sxx === 0 || syy === 0 ? NaN : sxy / Math.sqrt(sxx * syy);
}

/** Ranks starting at 1; tied values share their average rank. */
export function ranks(xs: readonly number[]): number[] {
  const order = xs.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
  const r = new Array<number>(xs.length);
  for (let i = 0; i < order.length; ) {
    let j = i;
    while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j++;
    for (let k = i; k <= j; k++) r[order[k][1]] = (i + j) / 2 + 1;
    i = j + 1;
  }
  return r;
}

export const spearman = (x: readonly number[], y: readonly number[]) => pearson(ranks(x), ranks(y));

export const meanAbsoluteError = (x: readonly number[], y: readonly number[]) => mean(x.map((xi, i) => Math.abs(xi - y[i])));

/** Cohen's kappa for two raters giving binary decisions. */
export function cohenKappa(a: readonly boolean[], b: readonly boolean[]): number {
  const n = a.length;
  const agree = a.filter((ai, i) => ai === b[i]).length / n;
  const pa = a.filter(Boolean).length / n;
  const pb = b.filter(Boolean).length / n;
  const chance = pa * pb + (1 - pa) * (1 - pb);
  return chance === 1 ? 1 : (agree - chance) / (1 - chance);
}

export interface MarkComparison {
  readonly n: number;
  readonly pearson: number;
  readonly spearman: number;
  readonly meanAbsoluteError: number;
  readonly passAgreement: number;
  readonly kappa: number;
}

/** Marks are on a 0–100 scale; "pass" means ≥ passMark for both graders. */
export function compareMarks(instructor: readonly number[], auto: readonly number[], passMark = 50): MarkComparison {
  const pi = instructor.map((m) => m >= passMark);
  const pa = auto.map((m) => m >= passMark);
  return {
    n: instructor.length,
    pearson: pearson(instructor, auto),
    spearman: spearman(instructor, auto),
    meanAbsoluteError: meanAbsoluteError(instructor, auto),
    passAgreement: pi.filter((p, i) => p === pa[i]).length / pi.length,
    kappa: cohenKappa(pi, pa),
  };
}

/** System Usability Scale: ten answers 1–5 → score 0–100 (odd items positive, even items negative). */
export function susScore(answers: readonly number[]): number {
  if (answers.length !== 10 || answers.some((a) => !Number.isInteger(a) || a < 1 || a > 5)) {
    throw new Error("SUS needs ten answers, each an integer from 1 to 5");
  }
  return answers.reduce((sum, a, i) => sum + (i % 2 === 0 ? a - 1 : 5 - a), 0) * 2.5;
}

export function median(xs: readonly number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export function standardDeviation(xs: readonly number[]): number {
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1));
}

export { mean };
