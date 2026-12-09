// Adds the 20 evaluation exercises (eval/exercises.ts) to one course in your Supabase project.
// Run from the project folder (PowerShell):
//   $env:SEED_EMAIL="your-teacher-email"; $env:SEED_PASSWORD="your-password"
//   npx tsx scripts/seed-eval-exercises.ts <course-id>
// The course id is the value after ?id= in the course page address. Safe to run twice: titles that
// already exist in the course are skipped. Credentials are read from the environment, never saved.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { grade } from "../src/core/grade";
import { EXERCISES } from "../eval/exercises";

function loadEnv(file: string): Record<string, string> {
  const env: Record<string, string> = {};
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) env[m[1]] = m[2].trim();
  }
  return env;
}

const courseId = process.argv[2];
const email = process.env.SEED_EMAIL;
const password = process.env.SEED_PASSWORD;
if (!courseId || !email || !password) {
  console.error('Usage: set SEED_EMAIL and SEED_PASSWORD, then: npx tsx scripts/seed-eval-exercises.ts <course-id>');
  process.exit(2);
}

const env = loadEnv(".env.local");
const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

type AnswerType = "dfa" | "nfa" | "regex" | "cfg";

const TASK: Record<AnswerType, string> = {
  dfa: "Draw a DFA",
  nfa: "Draw an NFA (a DFA is also accepted)",
  regex: "Write a regular expression",
  cfg: "Write a context-free grammar with start symbol S",
};

async function main() {
  const signedIn = await supabase.auth.signInWithPassword({ email: email!, password: password! });
  if (signedIn.error) throw new Error(`Sign-in failed: ${signedIn.error.message}`);

  const existing = await supabase.from("exercises").select("title").eq("course_id", courseId);
  if (existing.error) throw new Error(`Could not read the course: ${existing.error.message}`);
  const have = new Set((existing.data ?? []).map((e) => e.title));

  let added = 0;
  let skipped = 0;
  for (const ex of EXERCISES) {
    const reference = ex.reference as { type: AnswerType };
    const type = reference.type;
    const title = `${ex.id} · ${ex.title}`;
    if (have.has(title)) {
      skipped++;
      continue;
    }

    const settings = { partialCreditCap: 0.8, ...(type === "cfg" ? { cfgBound: 8 } : {}) };
    const prompt = `${TASK[type]} for this language: ${ex.title}. Alphabet: {${ex.alphabet.join(", ")}}.`;

    // Same safety check the New exercise page does: the reference must pass the exercise's own rules.
    const self = grade(ex.reference, ex.reference, { ...settings, answerType: type });
    if (self.errors.length || !self.correct) {
      console.error(`Skipping ${title}: the reference answer does not pass its own checks.`);
      continue;
    }

    const inserted = await supabase
      .from("exercises")
      .insert({ course_id: courseId, title, prompt, answer_type: type, alphabet: [...ex.alphabet], settings })
      .select("id")
      .single();
    if (inserted.error) throw new Error(`${title}: ${inserted.error.message}`);

    const answer = await supabase
      .from("exercise_answers")
      .insert({ exercise_id: inserted.data.id, reference: ex.reference as never });
    if (answer.error) {
      await supabase.from("exercises").delete().eq("id", inserted.data.id);
      throw new Error(`${title}: could not save the reference answer: ${answer.error.message}`);
    }
    added++;
    console.log(`Added ${title} (${type})`);
  }
  console.log(`Done. Added ${added}, skipped ${skipped} that already existed.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
