# Automata Homework Auto-Grader

A web platform for Theory of Automata homework. Students submit **DFAs, NFAs, regular expressions or context-free
grammars**; the system grades them against the teacher's reference answer and explains every mistake with the
**shortest string the answer gets wrong**. Teachers get a results dashboard with CSV export, batch grading, and
flags for suspiciously identical submissions.

**Live site:** https://toa-automata-grader.netlify.app

---

## Contents

1. [Features](#features)
2. [How grading works](#how-grading-works)
3. [Architecture and project layout](#architecture-and-project-layout)
4. [Quick start (run it locally)](#quick-start-run-it-locally)
5. [Full setup on your own Supabase + Netlify](#full-setup-on-your-own-supabase--netlify)
6. [Using the app (teachers and students)](#using-the-app)
7. [Answer formats](#answer-formats)
8. [Exercise settings](#exercise-settings)
9. [Commands](#commands)
10. [Testing](#testing)
11. [Evaluation](#evaluation)
12. [Security notes](#security-notes)
13. [Troubleshooting](#troubleshooting)
14. [Known issues](#known-issues)

---

## Features

**Students**
- Graphical editor: double-click to add a state, drag to move, "Add transition" mode (tap source, then target; tap
  the same state twice for a loop), mark start/accepting states, rename, delete. A keyboard-friendly table editor shows
  the same automaton. Import/export as JSON.
- Text input for regular expressions and grammars, with ε and ∅ buttons.
- Instant feedback: correct / not quite, the shortest counterexample, a hint naming the wrong DFA state, partial credit.
- Past attempts with scores; any attempt can be loaded back. Work in progress is kept in the browser across reloads.

**Teachers**
- Courses with a join code; exercises with a reference answer drawn or typed in the app (the reference is checked by
  the grader before it is saved).
- Results per exercise: every student's attempts, best and latest score, latest counterexample.
- CSV export, re-grade all latest submissions, batch-grade uploaded files or a whole folder (`.json` or JFLAP `.jff`).
- Similarity flags for identical wrong answers, identical redundant (non-minimal) automata, and copied editor layouts.

**Conversion core** (`src/core/`): regex → NFA (Thompson) → DFA (subset construction), minimization (Moore),
DFA → regex (state elimination), completeness check, product-construction equivalence.

## How grading works

1. Both answers are turned into minimal DFAs (regexes and NFAs are converted first).
2. A breadth-first search over the **product automaton** (both DFAs run side by side) finds the first pair of states
   where one accepts and the other rejects. Because BFS visits shorter strings first and tries symbols in alphabet
   order, that string is the **shortest counterexample**, and among equally short ones the alphabetically first.
3. **Partial credit:** for every length 0…12, the share of strings on which the two answers agree, averaged over the
   lengths (so short strings count as much as long ones), capped at `partialCreditCap` (default 80%).
4. **Hints (DFA answers):** "State q1 should be accepting" is only said when that is provably the fix: every string
   reaching q1 should be accepted. Otherwise the hint says where the counterexample ends.
5. **Grammars:** grammar equivalence cannot be decided in general, so the grader compares all strings of length ≤ n
   (default 8) that both grammars generate, and the feedback says so.
6. **Rules:** an exercise can require a complete DFA or a maximum number of states; breaking a rule blocks full marks.

The evaluation (`eval/`) proves on 105 deliberately wrong answers that every counterexample is genuine and shortest.

## Architecture and project layout

```
Browser — Next.js static site (Netlify)
  ├── Supabase Auth + Postgres with row-level security (RLS): profiles, courses, enrollments,
  │     exercises, exercise_answers (teacher-only), submissions
  └── POST /functions/v1/grade — Supabase Edge Function (runs with the service role)
        └── bundle.js  ← built from src/server/submit.ts + src/core/*
```

Students can never read reference answers or write their own scores: RLS lets only the `grade` function insert
submissions, and `exercise_answers` is readable by the course's teacher only.

```
src/core/          grading engine (pure TypeScript, no framework): schema, regex, nfa, dfa, minimize,
                   toRegex, equivalence, hints, cfg, grade, similarity, batch, csv, jflap, CLI
src/server/        submit.ts — request handling for the grade function (auth, enrollment, rate limit, save)
src/editor/        automaton editor: model.ts (pure, tested) + AutomatonEditor.tsx (Cytoscape canvas)
src/app/           pages: / (courses), /course, /exercise, /exercise-new, /results
src/components/    Shell (sign-in gate + header), SignIn, AnswerInput, Feedback
src/lib/           Supabase client, auth context, API call, answer helpers, DB types
src/integration/   tests against the live Supabase project (*.int.test.ts)
supabase/          migrations/0001_init.sql (schema + RLS), functions/grade/ (edge function), seed-test-accounts.sql
e2e/               Playwright tests (student flow, teacher flow)
eval/              evaluation: 20 exercises × wrong answers, real-data comparison, usability study kit
examples/          sample answer files for the CLI
scripts/           build-edge.mjs (bundles the grader for the edge function)
```

## Quick start (run it locally)

You need **Node.js 22 or newer** and npm.

```bash
git clone https://github.com/mubeen617/toa-automata-grader.git
cd toa-automata-grader
npm install
cp .env.example .env.local        # Windows PowerShell: Copy-Item .env.example .env.local
npm run dev                       # open http://localhost:3000
```

`.env.example` already points at the shared "TOA" Supabase project, so sign-in, courses and grading work straight away.
To use your own backend, follow the next section and change the two values in `.env.local`.

Try the grader without the website:

```bash
npm run grade -- examples/ends-in-abb.reference.json examples/ends-in-abb.wrong-dfa.json
```

## Full setup on your own Supabase + Netlify

### 1. Supabase project

1. Create a project at https://supabase.com (free tier is enough).
2. **Database:** open *SQL Editor*, paste the whole of `supabase/migrations/0001_init.sql`, and run it.
3. **Authentication → Sign In / Providers → Email:** either turn **off** "Confirm email", or set up custom SMTP.
   Supabase's built-in mailer only sends to members of your Supabase team, so students could not confirm their
   accounts otherwise.
4. **Authentication → URL Configuration:** set *Site URL* to your website address (e.g. your Netlify URL).
5. **Project Settings → API:** copy the *Project URL* and the *publishable* (or legacy *anon*) key into `.env.local`.

### 2. Grading function

```bash
npm run build:edge                         # bundles the grader into supabase/functions/grade/bundle.js
npx supabase login                         # opens the browser once
npx supabase functions deploy grade --project-ref <your-project-ref>
```

The project ref is the `xxxx` in `https://xxxx.supabase.co`. If the CLI asks for a config file, run
`npx supabase init` once (answer "no" to the optional prompts) and deploy again. Keep JWT verification **on** (the
default). Rebuild and redeploy the function whenever you change anything in `src/core/` or `src/server/`.

### 3. First teacher account

Sign up on the website, then run in the SQL Editor:

```sql
update public.profiles set role = 'teacher' where email = 'you@example.edu';
```

Students sign up normally and join with the course's join code. Nobody can make themselves a teacher.

### 4. Website on Netlify

**Option A — from your computer:**

```bash
npx next build                                     # writes the static site to out/
npx netlify-cli login
npx netlify-cli sites:create --name <your-site-name>
npx netlify-cli deploy --prod --dir=out --no-build
```

**Option B — connect the GitHub repo** in the Netlify dashboard. `netlify.toml` already sets the build command
(`npm run build`) and publish folder (`out`). Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` under
*Site configuration → Environment variables*, because `.env.local` is not in the repository.

**Important:** `netlify.toml` contains a Content-Security-Policy whose `connect-src` names the TOA Supabase URL.
If you use your own Supabase project, replace `ltyevoheqbjxcpicdazh.supabase.co` there (two places) with yours, or
the browser will block every request to the database.

### 5. Test accounts (only for the automated tests)

```bash
cp .env.test.example .env.test.local      # then choose real passwords in .env.test.local
```

Put the same passwords into `supabase/seed-test-accounts.sql`, run it in the SQL Editor, and the integration and E2E
tests can sign in. The shared TOA project already has these accounts; ask the project owner for the passwords instead
of re-creating them.

## Using the app

**Teacher**
1. *Your courses* → enter a name → **Create course**. The join code is shown next to it; give it to students.
2. Open the course → **+ New exercise**: title, task text, answer type (DFA, NFA, regex, grammar), alphabet
   (single characters, comma-separated), settings, and the reference answer. **Create exercise** refuses an invalid
   reference.
3. **Results** (next to each exercise): class table, **Export CSV**, **Re-grade latest submissions** (after changing
   nothing, it should match), **Grade files…** / **Grade a folder…** for `.json` or JFLAP `.jff` files, similarity flags,
   **Delete exercise**.

**Student**
1. Sign up, enter the join code on the home page.
2. Open an exercise, draw or type the answer, **Submit for grading**, read the feedback, fix, resubmit.
3. *Your attempts* lists every graded attempt; **Load** puts it back in the editor.

Editor tips: double-click empty canvas to add a state; select a state for *Make start / Make accepting / Rename /
Delete*; in *Add transition* mode tap the source then the target and type the symbols (`a, b`; in an NFA `eps` or `ε`
for ε-moves); select a transition to edit or delete it; **Fit** re-centres the drawing.

## Answer formats

All answers are JSON. Alphabet symbols are single characters other than `ε ∅ ( ) * + | - > ,` and spaces.

```json
{ "type": "dfa", "alphabet": ["a", "b"], "states": ["q0", "q1"], "start": "q0", "accept": ["q0"],
  "transitions": [ { "from": "q0", "symbol": "a", "to": "q1" }, { "from": "q1", "symbol": "a", "to": "q0" },
                   { "from": "q0", "symbol": "b", "to": "q0" }, { "from": "q1", "symbol": "b", "to": "q1" } ] }
```

- **DFA:** missing transitions are allowed (they reject) unless the exercise requires a complete DFA. Optional
  `"layout": { "q0": { "x": 100, "y": 100 } }` stores editor positions.
- **NFA:** same shape, `"type": "nfa"`; several targets per symbol allowed; ε-moves use `"symbol": "ε"` (or `""`).
- **Regex:** `{ "type": "regex", "alphabet": ["a","b"], "regex": "(a+b)*abb" }`. Union `+` or `|`, concatenation by
  juxtaposition, star `*`, parentheses, `ε` (empty string), `∅` (empty language). `+` is always union, never
  "one or more".
- **Grammar:** `{ "type": "cfg", "alphabet": ["a","b"], "start": "S", "productions": "S -> aSb | ε" }`. One rule per
  line (or `;`-separated), arrows `->`, `→` or `::=`, alternatives with `|`. Nonterminals are single characters that are
  not in the alphabet and have their own rule.
- **JFLAP:** finite-automaton `.jff` files (JFLAP 7 and 8) can be batch-graded; λ-transitions become ε.

## Exercise settings

| Setting | Default | Meaning |
|---|---|---|
| `partialCreditCap` | 0.8 | Highest score for an answer that is not fully correct |
| `partialCreditLength` | 12 | Strings up to this length are used for partial credit |
| `requireComplete` | false | DFA must have a transition for every state and symbol |
| `maxStates` | none | DFA/NFA may use at most this many states |
| `cfgBound` | 8 | Grammars are compared on all strings up to this length (1–12) |

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Local website on http://localhost:3000 |
| `npm run build` | Static site in `out/` |
| `npm test` | Unit, property and evaluation tests (311) |
| `npm run test:coverage` | Same, with coverage of `src/core` |
| `npm run test:integration` | RLS and grading function against the live Supabase project (needs `.env.test.local`) |
| `npm run test:e2e` | Playwright browser tests; `BASE_URL=https://… npm run test:e2e` tests a deployed site |
| `npm run typecheck` / `npx eslint src e2e eval` | Type check / lint |
| `npm run grade -- <reference.json> <answer.json> [settings.json]` | Grade from the command line (exit 0 correct, 1 wrong, 2 error) |
| `npm run build:edge` | Rebuild `supabase/functions/grade/bundle.js` |
| `npm run eval` | Re-run evaluation 1 and write `eval/report.md` |
| `npm run eval:real -- <marks.csv> <reference.json>` | Evaluation 2 (real submissions vs instructor marks) |
| `npm run eval:sample -- <automatatutor-data> <out dir>` | Evaluation 2 data: seeded sample of AutomataTutor attempts + marking sheet |
| `npm run eval:explore -- <marks.csv> <reference.json>` | Evaluation 2: compare alternative partial-credit measures (exploratory) |
| `npm run eval:usability -- <results.csv>` | Evaluation 3 (usability study summary) |

First time running E2E tests: `npx playwright install chromium`.

## Testing

- **Unit and property tests** (`src/**/*.test.ts`, `eval/*.test.ts`, Vitest + fast-check): the conversions are checked
  against JavaScript's own regex engine and brute-force enumeration; the counterexample is checked to be exactly the
  first disagreeing string on 1,000 random DFA pairs; minimized DFAs are checked to have no two equivalent states.
- **Integration tests** (`src/integration/*.int.test.ts`): sign in as the test teacher and students and check every RLS
  rule and the deployed `grade` function (correct/wrong/grammar answers, 401/403/422). They create and delete their own
  course.
- **E2E tests** (`e2e/`): a student draws a DFA, gets a counterexample, fixes it, gets 100%; a teacher creates an
  exercise, sees a similarity flag, exports CSV and batch-grades files.

## Evaluation

See [eval/README.md](eval/README.md).

| # | Requirement | Status |
|---|---|---|
| 1 | 20 exercises × ≥5 wrong answers, all caught, counterexamples proven shortest | Done — 105/105, see `eval/report.md` |
| 2 | 30 real anonymised submissions vs instructor marks | Done on public AutomataTutor data with a stand-in marker — correctness 30/30, partial credit saturates at 80%; see `eval/real/automatatutor-aaa/REPORT.md` |
| 3 | Usability test with ≥10 students | Protocol, SUS questionnaire and scoring ready; needs participants |

## Security notes

- The publishable key in `.env.example` is public by design (it is inside the website's JavaScript); RLS protects the
  data. Never put the **service role** key in this repo or in any `NEXT_PUBLIC_` variable.
- Real passwords live only in `.env.test.local`, which is git-ignored.
- Answers are validated and size-limited on the server (states ≤ 200, alphabet ≤ 10, regex ≤ 500 characters,
  subset construction ≤ 5,000 states, grammar strings ≤ 100,000); submissions are rate-limited to 20 per minute.
- Netlify serves a strict Content-Security-Policy and the usual security headers (`netlify.toml`).

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| "Account created. Check your email…" and no email arrives | Email confirmation with Supabase's default mailer. Turn off "Confirm email" or add SMTP (setup step 1.3). |
| Page stuck on "Loading…" or every request fails on the deployed site | CSP `connect-src` in `netlify.toml` names a different Supabase project (setup step 4). |
| Build error "NEXT_PUBLIC_SUPABASE_URL … must be set" | Create `.env.local` from `.env.example`, or set the two variables in Netlify. |
| Grading says "grading failed; please try again" | Check *Edge Functions → grade → Logs* in Supabase; redeploy after `npm run build:edge`. |
| "you are not enrolled in this course" | The student has not joined with the join code. |
| A teacher cannot create courses | Their profile role is still `student`; run the SQL in setup step 3. |
| Integration/E2E tests fail to sign in | `.env.test.local` is missing or the accounts were not created (setup step 5). |

## Known issues

Found in a code audit and not fixed yet:

1. The Results page reads at most 1,000 submissions per exercise (Supabase's default row limit). Very busy exercises
   can show too few attempts and a too-low best score. Fix: page through results with `.range()`.
2. Some grammars take seconds to expand (e.g. `S -> AA; A -> aA | bA | cA | ε` over {a,b,c}) and exceed the edge
   function's CPU limit. Fix: count work in `generate` and stop early with the existing "too many strings" error.
3. Similarity flags identify students by display name, so two students with the same name are never flagged.
4. The grade function stores the raw submitted JSON (up to 200 KB) instead of the validated answer, which lets a
   student fill the database with junk. Fix: store the parsed answer and lower the body limit.
5. A drawing that is not valid yet (e.g. its start state was deleted) is not restored after a reload.
6. Importing a JSON file whose alphabet lists the same symbols in a different order is refused.
7. DFA → regex conversion exists in `src/core/toRegex.ts` but is not shown anywhere in the app yet.
8. Moore and Mealy machine exercises (a stretch goal) are not implemented.
