import { describe, expect, test } from "vitest";
import { cohenKappa, compareMarks, mean, meanAbsoluteError, median, pearson, ranks, spearman, standardDeviation, susScore } from "./stats";

describe("correlation", () => {
  test("pearson on perfect, inverse and constant data", () => {
    expect(pearson([1, 2, 3], [2, 4, 6])).toBeCloseTo(1);
    expect(pearson([1, 2, 3], [3, 2, 1])).toBeCloseTo(-1);
    expect(pearson([1, 1, 1], [1, 2, 3])).toBeNaN();
    expect(() => pearson([1], [1])).toThrow();
  });

  test("ranks average ties", () => {
    expect(ranks([10, 20, 20, 5])).toEqual([2, 3.5, 3.5, 1]);
  });

  test("spearman is 1 for any monotone relation", () => {
    expect(spearman([1, 2, 3, 4], [1, 8, 27, 64])).toBeCloseTo(1);
  });

  test("known textbook value", () => {
    // x = 1..5, y = 2,1,4,3,5 → Spearman 0.8
    expect(spearman([1, 2, 3, 4, 5], [2, 1, 4, 3, 5])).toBeCloseTo(0.8);
  });
});

describe("agreement", () => {
  test("Cohen's kappa worked example", () => {
    // observed 0.75, chance 0.5 → 0.5
    expect(cohenKappa([true, true, false, false], [true, false, false, false])).toBeCloseTo(0.5);
    expect(cohenKappa([true, true], [true, true])).toBe(1);
  });

  test("compareMarks summarises everything", () => {
    const r = compareMarks([90, 40, 70, 20], [100, 30, 80, 20]);
    expect(r).toMatchObject({ n: 4, passAgreement: 1, kappa: 1, meanAbsoluteError: 7.5 });
    expect(r.spearman).toBeCloseTo(1);
    expect(meanAbsoluteError([0], [10])).toBe(10);
  });
});

describe("usability statistics", () => {
  test("SUS scoring", () => {
    expect(susScore([3, 3, 3, 3, 3, 3, 3, 3, 3, 3])).toBe(50);
    expect(susScore([5, 1, 5, 1, 5, 1, 5, 1, 5, 1])).toBe(100);
    expect(susScore([1, 5, 1, 5, 1, 5, 1, 5, 1, 5])).toBe(0);
    expect(() => susScore([3, 3])).toThrow();
    expect(() => susScore([6, 3, 3, 3, 3, 3, 3, 3, 3, 3])).toThrow();
  });

  test("median, mean, standard deviation", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    expect(mean([1, 2, 3])).toBe(2);
    expect(standardDeviation([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2.138, 3);
  });
});
