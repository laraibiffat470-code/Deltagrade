# Evaluation 2: pre-registered protocol (AutomataTutor data)

Written and committed **before** the sample was drawn, before any submission was marked, and before the auto-grader
was run on any submission. Git history is the audit trail: protocol → sample manifest → marks → comparison.

## Data

- **Source:** the public AutomataTutor dataset, https://github.com/AutomataTutor/automatatutor-data (MIT licence;
  usage policy: free for non-commercial use, not to be re-hosted). It holds real student attempts submitted to
  automatatutor.com, with the teacher's solution for each problem. There are no student names or IDs, so the data is
  already anonymous. The sample is regenerated from the dataset by a script; the attempts are **not** committed here.
- **Assignment:** DFA construction, *"Contains 'aaa' exactly once"*, alphabet {a, b}. Chosen because it is the most
  attempted DFA problem in the dataset (1,883 attempts across several course offerings) and has one teacher solution.
  The teacher's solution counts overlapping occurrences, so `aaaa` contains `aaa` twice and is rejected.
- **Frame:** every attempt at that problem in `dfa/dfa*.csv` (file order, then row order), with exact duplicates
  removed (whitespace ignored) and drawings that cannot be read as an automaton over {a, b} removed.
- **Sample:** 30 attempts, simple random sample without replacement from the frame, PRNG mulberry32 with
  **seed 20261209**; anonymous ids A01…A30 in draw order.
- **Reproduce:** `npm run eval:sample -- <automatatutor-data> eval/real/automatatutor-aaa` regenerates
  `reference.json`, `submissions/`, `marking-sheet.md`; `manifest.json` records the source row and SHA-256 of each.

## Who marks: limitation stated up front

The dataset has no instructor marks, and no instructor was available. The "instructor" marks are therefore produced by
a **stand-in marker** (Claude, the AI assistant doing this evaluation) who marks every submission by hand from its
transition table and the teacher's solution, using the rubric below, **without running the auto-grader or any other
code on the submissions**. The marks are committed before the comparison is run. This tests the *pipeline* and the
*agreement between DeltaGrade and a rubric-based human-style marker*; it is not a substitute for a real instructor's
marks. `marking-sheet.md` is a ready marking pack for a real instructor; rerunning the comparison with their marks
takes one command.

## Marking rubric (out of 100, steps of 5)

| Band | Mark | Descriptor |
|---|---|---|
| Correct | 100 | Accepts exactly the strings with exactly one occurrence of `aaa` (overlaps count). Extra states are fine. |
| Minor slip | 80–90 | Correct construction with one small error that affects a narrow family of strings, e.g. only the overlapping case `aaaa` is accepted (80), or one misdirected transition with a narrow effect (85–90). |
| Substantial error | 60–75 | The idea is there (counts a-runs, resets on b, detects the first `aaa`, has an "after" phase) but with one substantial error or two small ones, e.g. a second `aaa` after a `b` is not detected. |
| Partly right | 35–55 | Detects `aaa` but builds a clearly different language, e.g. "contains `aaa`" (at least once), or the phase after the first occurrence is badly broken. |
| Little right | 10–30 | Some relevant states, but the language is far from the target (e.g. counts the total number of a's). |
| Nothing | 0–5 | Empty, trivial (accepts everything or nothing) or unrelated. |

Pre-registered decisions: missing transitions reject and are not penalised by themselves; non-minimal answers are not
penalised; the marker may trace strings by hand but may not execute code on a submission.

## Auto mark and analysis (fixed in `eval/real/compare.ts` before this study)

- DeltaGrade default settings (`settings.json` = `{}`): partial-credit cap 80%, partial credit over lengths 0–12,
  incomplete DFAs allowed. Auto mark = round(score × 100). Pass = mark ≥ 50 for both graders.
- Report Pearson r, Spearman ρ, mean absolute difference, pass/fail agreement and Cohen's κ, and explain **every**
  submission where the marks differ by 20 or more.

## Deviation log

1. **Sample redrawn once, before any submission was viewed.** The first draw used a CSV reader that treated a stray
   quote in `dfa2.csv` as opening a quoted field, so it silently dropped that file's 63 attempts (frame 1,813 instead
   of 1,876). Only the manifest metadata (source file, row, state count) had been printed; no submission had been
   viewed, marked or graded. The reader was fixed to match Python's `csv` module (checked row-for-row on all 22 DFA
   files) and the sample was redrawn with the **same seed**. Frame: 1,883 attempts, 7 exact duplicates removed,
   0 unreadable, 1,876 distinct. Every attempt in the frame is a complete, deterministic DFA.
