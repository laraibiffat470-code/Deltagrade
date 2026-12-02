import { readFileSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function loadEnv(file: string): Record<string, string> {
  const env: Record<string, string> = {};
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) env[m[1]] = m[2];
  }
  return env;
}

export const env = { ...loadEnv(".env.local"), ...loadEnv(".env.test.local") };

export const anonClient = (): SupabaseClient =>
  createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

export async function signedIn(who: "TEACHER" | "STUDENT1" | "STUDENT2"): Promise<{ client: SupabaseClient; id: string }> {
  const client = anonClient();
  const { data, error } = await client.auth.signInWithPassword({
    email: env[`TEST_${who}_EMAIL`],
    password: env[`TEST_${who}_PASSWORD`],
  });
  if (error || !data.user) throw new Error(`sign-in failed for ${who}: ${error?.message}`);
  return { client, id: data.user.id };
}
