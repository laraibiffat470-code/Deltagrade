# Evaluation 2: DeltaGrade vs. hand marks on 30 real student submissions

**Requirement:** *Grade 30 real anonymised submissions from a past assignment and compare with the instructor's marks.*
**Status:** done on real, public student data with a rubric-based stand-in marker. Rerunning it with a real
instructor's marks takes one command (see [Next steps](#next-steps)).

## Summary

| | Result |
|---|---|
| Correct vs. incorrect | **30/30 agree** (5 correct, 25 wrong; κ = 1.00) |
| Counterexamples | **25/25** show the mistake the marker found by hand |
| Marks, pre-registered rule | Pearson r = 0.742, Spearman ρ = 0.649, mean absolute difference **25.8 marks** |
| Pass/fail (≥ 50), pre-registered | 56.7% agreement, **Cohen's κ = 0.00** |
| Why | Partial credit saturates: **all 25 wrong answers scored exactly 80**, the cap |
| Exploratory fix (post hoc) | Jaccard partial credit: ρ = 0.899; as 80 × Jaccard, mean difference 10.8, κ = 0.68 |
| Production | All 25 live exercises use the same 80% cap; the deployed `grade` function runs the evaluated code |

DeltaGrade decides correctness reliably, and its counterexamples point at the actual mistake. Its partial credit
does not separate a nearly right answer from a badly wrong one. On this exercise every wrong answer scored 80, from a
one-transition slip (marker: 80) to a DFA accepting only the word `aaa` (marker: 15).

## 1. Data

- **Source:** [AutomataTutor dataset](https://github.com/AutomataTutor/automatatutor-data) (commit `4ce8bcb`, MIT
  licence, non-commercial use, no re-hosting). Real attempts submitted to automatatutor.com, with each problem's
  teacher solution. No names or IDs, so the data is already anonymous. No instructor marks are included.
- **Assignment:** DFA construction, *"Contains 'aaa' exactly once"*, alphabet {a, b}. This is the dataset's most
  attempted DFA problem. The teacher's solution counts overlapping occurrences (`aaaa` is rejected).
- **Frame:** 1,883 attempts; 7 exact duplicates removed; 1,876 distinct, all readable, all complete deterministic DFAs.
- **Sample:** 30 drawn at random (mulberry32, seed 20261209), ids A01–A30, 4–10 states each.
- Attempts are **not committed** (the dataset's policy forbids re-hosting). `npm run eval:sample` rebuilds them
  exactly; `manifest.json` has each one's source row and SHA-256.

## 2. Method and blinding

The protocol was fixed before any submission was seen, and git history shows the order:

| Commit | Step |
|---|---|
| `61c9330` | Protocol, rubric and tools committed; nothing sampled yet |
| `b96fdc9` | Sample drawn; manifest committed; nothing marked or graded |
| `f83a86c` | Hand marks committed (`marks.csv`, sha256 `6db2552d…`) **before the auto-grader was run** |
| (this commit) | Comparison, exploratory analysis, this report |

**Marker.** No instructor marks exist for this data and none was available, so the marks come from a **stand-in
marker: Claude, the AI assistant that ran this evaluation.** Each submission was marked by hand from its transition
table against the teacher's solution, with the 6-band rubric in [PROTOCOL.md](PROTOCOL.md) and no code run on any
submission. Reasons for every mark are in [marking-notes.md](marking-notes.md). This is the main limitation (§7).

**Auto mark (fixed earlier in `eval/real/compare.ts`):** round(score × 100) with default settings (80% cap, partial
credit over lengths 0–12); pass = ≥ 50.

**Deviation:** the first draw used a CSV reader that dropped 63 attempts from one file. It was fixed and the sample
redrawn with the same seed before any submission was viewed (logged in PROTOCOL.md).

## 3. Results (pre-registered)

| id | marker | auto | diff | shortest counterexample | marker's diagnosis (short) |
|---|---|---|---|---|---|
| A01 | 100 | 100 | 0 | – | correct |
| A02 | 40 | 80 | +40 | rejects `aaab` | after-phase not accepting and returns to "just saw aaa" |
| A03 | 50 | 80 | +30 | accepts `aaaa` | overlap missed; after-phase counts total a's |
| A04 | 65 | 80 | +15 | accepts `aaabaaa` | second `aaa` after a `b` not detected |
| A05 | 60 | 80 | +20 | rejects `aaabba` | after-phase `b` returns to "just saw aaa" |
| A06 | 65 | 80 | +15 | rejects `aaabaaba` | `b` does not reset the a-count after the occurrence |
| A07 | 100 | 100 | 0 | – | correct |
| A08 | 50 | 80 | +30 | accepts `aaaa` | same language as A03 |
| A09 | 80 | 80 | 0 | accepts `aaaaaaa` | no trap state: second occurrence resets to start |
| A10 | 35 | 80 | +45 | accepts `aaaaa` | no after-phase; falls back into the counter |
| A11 | 35 | 80 | +45 | rejects `aaab` | everything after `aaa` rejected |
| A12 | 15 | 80 | +65 | rejects `aaab` | accepts only the word `aaa` |
| A13 | 100 | 100 | 0 | – | correct |
| A14 | 60 | 80 | +20 | rejects `aaabba` | same error as A05 |
| A15 | 35 | 80 | +45 | rejects `aaab` | same as A11 |
| A16 | 70 | 80 | +10 | rejects `aaab` | structure right, after-phase states not accepting |
| A17 | 100 | 100 | 0 | – | correct |
| A18 | 30 | 80 | +50 | rejects `aaab` | after-phase broken, trap escapes |
| A19 | 45 | 80 | +35 | accepts `aaaa` | overlap missed; allows one more a only |
| A20 | 75 | 80 | +5 | rejects `aaaba` | two after-phase states not accepting |
| A21 | 40 | 80 | +40 | rejects `aaaba` | any `a` after the occurrence rejected |
| A22 | 80 | 80 | 0 | accepts `aaaa` | overlap missed only |
| A23 | 35 | 80 | +45 | rejects `aaaba` | after `aaab` forgets the occurrence |
| A24 | 40 | 80 | +40 | rejects `aaaba` | `a` after the occurrence re-enters the counter |
| A25 | 55 | 80 | +25 | accepts `aaaa` | overlap missed; one after-phase state not accepting |
| A26 | 80 | 80 | 0 | rejects `aaababaa` | one misdirected `b` transition |
| A27 | 100 | 100 | 0 | – | correct |
| A28 | 25 | 80 | +55 | rejects `aaab` | `b` restarts the counter: "ends in exactly aaa" |
| A29 | 20 | 80 | +60 | accepts `aaaa` | "ends with aaa" |
| A30 | 40 | 80 | +40 | rejects `aaaba` | same as A21 |

| Statistic | Value |
|---|---|
| Pearson r / Spearman ρ | 0.742 / 0.649 |
| Mean marks (marker / auto) | 57.5 / 83.3 |
| Mean absolute difference | 25.8 (the auto mark is never below the marker's) |
| Pass/fail agreement | 17/30 = 56.7%, Cohen's κ = 0.00 (every submission passes on the auto mark) |
| Exact correct/incorrect agreement | 30/30, κ = 1.00 |

## 4. Disagreements of 20 marks or more (18 of 30)

All 18 have **one cause**: the auto mark is 80 whatever the mistake is.

- **13 answers the marker failed (15–45) but the grader gave 80:** A02, A10, A11, A12, A15, A18, A19, A21, A23,
  A24, A28, A29, A30. They implement a different language ("ends with `aaa`", only `aaa`, nothing allowed after the
  occurrence) or have a broken after-phase. Language agreement still exceeds 84% because most short words are
  rejected by both the reference and the answer (§5).
- **5 answers with substantial errors, marked 50–60, given 80:** A03, A05, A08, A14, A25: a conceptual error in
  the after-phase, sometimes together with the overlap error.

In no case did the grader miss a mistake the marker found, or the reverse. Correctness agreed 30/30, and every
counterexample shows the error in the marking notes. For A05, A09 and A26 the counterexample is the very string the
marker had written down. For A06 the grader found a shorter one (`aaabaaba` vs. `aaabababa`).

**Hints:** in 3 of 25 cases the hint names a fix: "State 5 should be accepting" (A02, A16), "State 6 should be
accepting" (A20). For A16 and A20 that is the marker's diagnosis (A16 needs two more states flipped too); for A02 it
fixes one of two errors. The other 22 hints say where the counterexample ends and that flipping that state would
break other strings: true, but less useful.

## 5. Why partial credit saturates

Partial credit is the share of words of each length 0–12 classified alike, averaged over lengths, capped at 80%.
This language is **sparse**: 0% of words of length 0–2 are in it, and 13–25% of longer words. So an answer that
rejects almost everything still agrees on most words. A12, which accepts only `aaa`, agrees on 85.8% before the cap.
The uncapped agreement of the 25 wrong answers ranges from 0.842 to 0.995, all above the 0.80 cap, so all 25 become 80.

It is not specific to this exercise. Grading Evaluation 1's 105 deliberately wrong answers with the same code,
**42 (40%) score exactly 80 and 91 (87%) score ≥ 50.**

## 6. Exploratory analysis (post hoc, not pre-registered)

Chosen after seeing §3, on the same 30 marks, so it may overfit; confirm it before changing the grader.
Code in `eval/real/explore.ts`, output in [explore.md](explore.md).

| Partial-credit measure | Pearson r | Spearman ρ | ρ, wrong answers only |
|---|---|---|---|
| Current (agreement, uncapped) | 0.806 | 0.777 | 0.615 |
| Balanced agreement (right words accepted, wrong words rejected, averaged) | 0.832 | 0.889 | 0.809 |
| Jaccard similarity of the languages (words ≤ 12) | 0.896 | 0.899 | 0.826 |
| DFA edit distance (edits to make the drawing correct, as in AutomataTutor) | 0.930 | 0.910 | 0.841 |

As an **illustration** (no tuning), scoring a wrong answer as 80 × Jaccard gives r = 0.915, mean absolute
difference 10.8, pass/fail agreement 83.3% and κ = 0.68 (vs. 0.00 now). Two large gaps remain: A16 (marker 70,
Jaccard-based 13) and A22 (80 vs. 42). Both are near-correct constructions whose single error affects many words. An
instructor gives method marks there, and edit distance captures that (A16: 3 edits, A22: 1). The edit distance's
advantage is partly built in, though: the rubric also thinks in terms of "how many things are wrong in the drawing".

## 7. Production check (Supabase)

On the linked project *TOA-Homework-grader* (read-only checks):

- The deployed `grade` Edge Function (version 3, JWT verification on) contains, verbatim, the grading code used here:
  default settings, partial-credit formula, agreement counting, counterexample search, minimisation, hints. A fresh
  `npm run build:edge` reproduces the committed bundle with no diff.
- All 25 exercises on the live project use cap 0.8 and length 12, so the saturation in §5 affects real students now.
- No evaluation data was written to Supabase: the dataset's licence forbids re-hosting, and that database holds real
  users' data.

## 8. Limitations

1. **The marker is not the course instructor.** The marks come from an AI stand-in applying a rubric it wrote. A real
   instructor may weigh errors differently, especially method marks. The correctness result (30/30) does not depend
   on this; the size of the partial-credit gap does.
2. One exercise, 30 attempts, one marker: no inter-rater reliability.
3. Attempts are not students: AutomataTutor logged every attempt and the data has no student IDs, so one student may
   appear more than once. Those students also saw AutomataTutor's own feedback while working.
4. §6 is post hoc on the same data.

## Next steps

1. **Real instructor marks.** `marking-sheet.md` (generated by `npm run eval:sample`) is a printable pack with the 30
   transition tables and no auto-grades. Have an instructor fill in `marks.csv`, then run the comparison command
   below. A second marker would also give inter-rater reliability.
2. **Fix partial credit**, e.g. score = cap × max(Jaccard, edit-distance credit). Pre-register a confirmation on a
   fresh sample (new seed or another exercise, e.g. "Ends with 'abba'") before shipping it.
3. Until then, teachers should read any score below 100 as *incorrect* and use the counterexample, not the percentage.

## Reproduce

```bash
git clone https://github.com/AutomataTutor/automatatutor-data /path/to/automatatutor-data
npm run eval:sample -- /path/to/automatatutor-data eval/real/automatatutor-aaa
npm run eval:real -- eval/real/automatatutor-aaa/marks.csv eval/real/automatatutor-aaa/reference.json eval/real/automatatutor-aaa/settings.json
npm run eval:explore -- eval/real/automatatutor-aaa/marks.csv eval/real/automatatutor-aaa/reference.json
```

Reference: R. Alur, L. D'Antoni, S. Gulwani, D. Kini, M. Viswanathan, "Automated Grading of DFA Constructions",
IJCAI 2013 (AutomataTutor's grader, which combines DFA edit distance with language-based measures).
