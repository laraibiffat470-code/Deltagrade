# Evaluation

| # | Requirement | Status | How to run |
|---|---|---|---|
| 1 | 20 exercises × ≥5 deliberately wrong submissions; every one caught; counterexamples proven shortest | **Done**: see [report.md](report.md) (105/105 caught, 105/105 proven shortest, 21/21 correct alternatives accepted) | `npm run eval` (also runs inside `npm test`) |
| 2 | 30 real anonymised submissions vs the instructor's marks | **Done on real public data** (AutomataTutor, 30 DFAs), marked by a rubric-based stand-in marker: correctness 30/30, but partial credit saturates (κ = 0.00 on pass/fail); see [real/automatatutor-aaa/REPORT.md](real/automatatutor-aaa/REPORT.md). Real instructor marks still welcome | `npm run eval:sample`, then `npm run eval:real -- <marks.csv> <reference.json> [settings.json]` |
| 3 | Usability test with ≥10 students from another section | Protocol and scoring ready, needs participants | `npm run eval:usability -- <results.csv>` |

## 1. Deliberately wrong submissions

`exercises.ts` holds 20 exercises: 18 regular-language exercises (DFA, NFA and regex references) and 2 grammar
exercises, each with a plain-JavaScript definition of the language (`inLanguage`), at least 5 wrong answers modelled on
typical mistakes, and at least one correct answer written differently.

For every wrong answer the evaluation checks, **without using the grader's automata code**:

1. the reference agrees with `inLanguage` on every word up to length 8;
2. the counterexample really is misclassified (`inLanguage` vs. an independent simulator: a JavaScript `RegExp`
   translation for regexes, a direct state walk for DFAs/NFAs);
3. every word before the counterexample in shortlex order is classified correctly, which proves it is the shortest
   (and alphabetically first) counterexample.

Limitation: grammar answers are checked with the grader's own bounded generator (length ≤ 8), because an independent
CFG membership test would need a second parser. A mutation check (turning a "wrong" answer into a correct one) makes the
suite fail, so the checks are not vacuous.

## 2. Real submissions vs instructor marks

**Run on public data (December 2026):** 30 attempts at "Contains 'aaa' exactly once" sampled from the
[AutomataTutor dataset](https://github.com/AutomataTutor/automatatutor-data), marked by hand with a pre-registered
rubric before grading. Protocol, marks, results and analysis: [real/automatatutor-aaa/](real/automatatutor-aaa/)
([REPORT.md](real/automatatutor-aaa/REPORT.md)). `npm run eval:sample -- <automatatutor-data> <out dir>` rebuilds
the sample and a grade-free marking sheet; `npm run eval:explore` compares alternative partial-credit measures.

The steps for a study with your own instructor's data:


1. **Permission first.** Get written permission from the instructor, and ethics approval if your institution requires
   it for secondary use of coursework.
2. **Anonymise.** Replace student names/IDs with `A01…A30` before the files leave the instructor. Keep the key with the
   instructor, not in this repository.
3. **Digitise.** JFLAP files (`.jff`) and our JSON format are read directly. Paper answers must be transcribed into the
   editor and exported; have a second person check each transcription.
4. **Fix the rule before looking at marks** (already written into `real/compare.ts`): auto mark = round(score × 100),
   pass = mark ≥ 50, with the exercise's settings (`settings.json`, e.g. `{"partialCreditCap": 0.8}`).
5. Put the files next to a `marks.csv` (`anon_id,instructor_mark,file`) and run the command above. It writes
   `comparison.csv` and `comparison.md` with Pearson r, Spearman ρ, mean absolute difference, pass/fail agreement and
   Cohen's κ.
6. **Explain every disagreement of ≥20 marks** (e.g. the instructor gave method marks for a nearly-right construction,
   or the grader caught a mistake the instructor missed). This analysis is usually the most interesting result.

Keep the real submissions and marks out of version control.

## 3. Usability test (≥10 students from another section)

**Consent.** Each participant signs a short form saying: participation is voluntary, they may stop at any time,
it does not affect their grades, only anonymous task data and questionnaire answers are kept, and screen/voice
recording happens only if they agree.

**Setup.** Create a course "Usability study" and these exercises (alphabet {a, b}):

| Task | What the participant does | Success when |
|---|---|---|
| 1 | Sign in, join the course with the code on the sheet | Course is listed |
| 2 | Draw a DFA for "even number of a's" and submit | Gets "Correct!" |
| 3 | Draw a DFA for "ends in abb"; read the counterexample and hint; fix it | Gets "Correct!" within 10 minutes |
| 4 | Write a regex for "contains aba" | Gets "Correct!" |

**Procedure (≈25 min each).** Read a fixed script, give no help unless the participant is stuck for 2 minutes (that
counts as a failure for the task), and ask them to think aloud. Record success (1/0) and time in seconds per task.
Afterwards they fill in the SUS questionnaire (1 = strongly disagree … 5 = strongly agree):

1. I think that I would like to use this system frequently.
2. I found the system unnecessarily complex.
3. I thought the system was easy to use.
4. I think that I would need the support of a technical person to be able to use this system.
5. I found the various functions in this system were well integrated.
6. I thought there was too much inconsistency in this system.
7. I would imagine that most people would learn to use this system very quickly.
8. I found the system very cumbersome to use.
9. I felt very confident using the system.
10. I needed to learn a lot of things before I could get going with this system.

Enter the results in a copy of `usability/results-template.csv` (one row per participant) and run the command above.
It reports completion rate and median time per task and the mean/median SUS score. Report the think-aloud problems
alongside the numbers. Before the study, turn off email confirmation in Supabase or configure SMTP (see the main README).
