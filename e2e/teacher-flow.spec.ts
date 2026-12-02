import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { env, signedIn } from "../src/integration/clients";

const COURSE = `Teacher E2E ${Date.now()}`;
let teacherClient: SupabaseClient;

async function submitAs(client: SupabaseClient, exerciseId: string, payload: unknown) {
  const token = (await client.auth.getSession()).data.session?.access_token;
  const res = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/grade`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` },
    body: JSON.stringify({ exerciseId, payload }),
  });
  expect(res.status).toBe(200);
}

test.afterAll(async () => {
  if (teacherClient) await teacherClient.from("courses").delete().eq("name", COURSE);
});

test("a teacher creates an exercise, sees flagged copies, exports CSV and batch-grades files", async ({ page }) => {
  const teacher = await signedIn("TEACHER");
  teacherClient = teacher.client;

  await page.goto("/");
  await page.getByLabel("Email").fill(env.TEST_TEACHER_EMAIL);
  await page.getByLabel("Password").fill(env.TEST_TEACHER_PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();

  await page.getByLabel("New course name").fill(COURSE);
  await page.getByRole("button", { name: "Create course" }).click();
  await page.getByRole("link", { name: COURSE }).click();
  await page.getByRole("link", { name: "+ New exercise" }).click();

  await page.getByLabel("Title").fill("Ends in abb");
  await page.getByLabel("Task for students").fill("Write a regex for strings over {a,b} ending in abb.");
  await page.getByLabel("Answer type").selectOption("regex");
  // An invalid reference is caught before saving.
  await page.getByLabel(/^Regular expression/).fill("(a+b*abb");
  await page.getByRole("button", { name: "Create exercise" }).click();
  await expect(page.locator("ul.feedback[role=alert]")).toContainText("missing ')'");
  await page.getByLabel(/^Regular expression/).fill("(a+b)*abb");
  await page.getByRole("button", { name: "Create exercise" }).click();
  await expect(page.getByRole("link", { name: "Ends in abb" })).toBeVisible();

  // Two students join and hand in the same wrong answer.
  const course = await teacher.client.from("courses").select("id, join_code").eq("name", COURSE).single();
  const exercise = await teacher.client.from("exercises").select("id").eq("course_id", course.data!.id).single();
  for (const who of ["STUDENT1", "STUDENT2"] as const) {
    const s = await signedIn(who);
    await s.client.rpc("join_course", { code: course.data!.join_code });
    await submitAs(s.client, exercise.data!.id, { type: "regex", alphabet: ["a", "b"], regex: "(a+b)*ab" });
  }

  await page.getByRole("link", { name: "Results" }).click();
  await expect(page.getByRole("heading", { name: "Class (2 students)" })).toBeVisible();
  await expect(page.locator(".flag")).toContainText("identical wrong answer");

  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export CSV" }).click()]);
  const csv = readFileSync(await download.path(), "utf8");
  expect(csv.split("\r\n")[0]).toBe("student,email,attempts,best score,latest score,latest correct,latest counterexample,last submitted");
  expect(csv).toContain(env.TEST_STUDENT1_EMAIL);
  expect(csv).toContain(env.TEST_STUDENT2_EMAIL);

  await page.locator('input[type=file][accept=".json,.jff"]').setInputFiles([
    { name: "ann.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ type: "regex", alphabet: ["a", "b"], regex: "(a|b)*abb" })) },
    { name: "bob.json", mimeType: "application/json", buffer: Buffer.from("{broken") },
  ]);
  await expect(page.getByRole("heading", { name: "2 uploaded file(s)" })).toBeVisible();
  const rows = page.locator("section.stack table tbody tr");
  await expect(rows.nth(0)).toContainText("100%");
  await expect(rows.nth(1)).toContainText("not valid JSON");
});
