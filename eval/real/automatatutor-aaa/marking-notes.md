# Marking notes (stand-in marker, written before the auto-grader was run)

Marked by hand from each submission's transition table and the teacher's solution, using the rubric in
`PROTOCOL.md`. No code was run on any submission. State numbers are the student's own labels.

The target language, restated for marking: exactly one maximal run of a's has length ≥ 3, and that run has length
exactly 3 (a run of k ≥ 3 a's holds k − 2 overlapping occurrences of `aaa`). Every submission's first three states
count a run of a's (0 → 1 → 2 → 3 on `a`, back to a run-0 state on `b`); all 30 get that part right, so the notes
are about what happens from the first `aaa` on.

| id | mark | reason |
|---|---|---|
| A01 | 100 | Correct. Run-0/1/2 states after the occurrence, third `a` → trap, `aaaa` → trap. |
| A02 | 40 | After-phase badly broken: the post-occurrence states are not accepting (`aaab` rejected) and their `b` goes back to the "just saw aaa" state, whose `a` is the trap, so `aaabba` is rejected. Two substantial errors. |
| A03 | 50 | Overlap missed (`aaaa`, `aaaaa` accepted) and the after-phase counts *all* a's, not runs (`b` never resets), so `aaababab` is rejected. One conceptual error plus the overlap error. |
| A04 | 65 | Overlap right (`aaaa` → trap), but after `aaab` everything is accepted: a second `aaa` after a `b` is never detected. One substantial error (the rubric's own example). |
| A05 | 60 | Accepting states right, but every `b` in the after-phase returns to the "just saw aaa" state, whose `a` is the trap: `aaabba`, `aaababa` rejected. One substantial error with a broad effect. |
| A06 | 65 | Overlap right, but in the after-phase `b` does not reset the a-count (two self-loops), so scattered a's add up: `aaabababa` rejected. One conceptual error. |
| A07 | 100 | Correct (an extra state after "aa then b" is equivalent to the run-0 state). |
| A08 | 50 | Same language as A03: overlap missed and the after-phase counts total a's. |
| A09 | 80 | All detection right, but no trap state: a second occurrence resets to (a copy of) the start state, so a third occurrence is accepted again (`aaaaaaa`, `aaaabaaa`). Narrow effect, one conceptual slip. |
| A10 | 35 | No real after-phase: an `a` after the occurrence falls back into the pre-occurrence counter, forgetting the occurrence (`aaaba` rejected, `aaaaa` accepted). Detects the first `aaa` only. |
| A11 | 35 | Everything after the first `aaa` goes to the trap: accepts only strings that *end* with their single `aaa`. Different language. |
| A12 | 15 | Any `b` goes to the trap: accepts only the word `aaa`. Little right. |
| A13 | 100 | Correct. |
| A14 | 60 | Same error as A05 (after-phase `b` returns to the "just saw aaa" state); same language as A05. |
| A15 | 35 | Same as A11. |
| A16 | 70 | Structure entirely correct (after-phase run counter and trap), but the three after-phase states are not accepting, so only strings ending with the `aaa` are accepted. One error (accepting set), broad effect; method marks for the construction. |
| A17 | 100 | Correct (an extra run-0 state equivalent to the first). |
| A18 | 30 | After-phase broken: the post-`b` state is not accepting, `aaaa` followed by `b` escapes the trap back into the counter, and one `a` after `b` jumps back to the accepting state. Little beyond the first-occurrence detector is right. |
| A19 | 45 | Any symbol after `aaa` moves to an accepting state (so `aaaa` accepted), and the after-phase counts total a's, allowing only one more: `aaabaa` rejected. Worse than A03. |
| A20 | 75 | Structure correct, but the "one a" and "two a's" after-phase states are not accepting: `aaaba`, `aaabaa` rejected. One error (accepting set), less broad than A16. |
| A21 | 40 | Overlap right, but any `a` after the occurrence goes to the trap: accepts only "first `aaa`, then only b's". Too strict; no after-phase. |
| A22 | 80 | Only error: the first run of a's may be longer than 3 (`aaaa`, `aaaaa` accepted, self-loop on `a`). The after-phase is correct. Rubric: overlap only → 80. |
| A23 | 35 | After `aaab` any symbol goes back to the pre-occurrence "aa" state, forgetting the occurrence (`aaabb`, `aaaba` rejected; later occurrences accepted). |
| A24 | 40 | The after-phase run-0 state is right, but an `a` there jumps back into the pre-occurrence counter (`aaaba` rejected; `aaababaaa` accepted). |
| A25 | 55 | Overlap missed (`aaaa` accepted) and the after-phase run-0 state reached from "one a" is not accepting (`aaabab` rejected). One substantial plus one small error. |
| A26 | 80 | One misdirected transition: in the after-phase, `b` from "one a" stays in "one a" instead of resetting, so `aaababaa` is rejected. Everything else right. |
| A27 | 100 | Correct (a second run-0 start copy and a second trap state). |
| A28 | 25 | `b` after the occurrence restarts the pre-occurrence counter: accepts strings that end in a run of exactly three a's (`aaab` rejected, `aaabaaa` accepted). |
| A29 | 20 | Accepts every string ending in `aaa` (the accepting state loops on `a`, `b` restarts). "Ends with aaa", no occurrence counting. |
| A30 | 40 | Same as A21. |

Marks: 5 × 100; 17 of 30 at or above the pass mark of 50.
