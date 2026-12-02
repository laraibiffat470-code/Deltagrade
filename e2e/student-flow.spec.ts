import { expect, test, type Page } from "@playwright/test";
import { env, signedIn } from "../src/integration/clients";

let courseId = "";
let teacherClient: Awaited<ReturnType<typeof signedIn>>["client"];
const COURSE = `E2E course ${Date.now()}`;

test.beforeAll(async () => {
  const teacher = await signedIn("TEACHER");
  const student = await signedIn("STUDENT1");
  teacherClient = teacher.client;
  const course = await teacher.client.from("courses").insert({ name: COURSE }).select().single();
  if (course.error) throw course.error;
  courseId = course.data.id;
  const ex = await teacher.client
    .from("exercises")
    .insert({ course_id: courseId, title: "Even number of a's", prompt: "Accept words with an even number of a's.", answer_type: "dfa", alphabet: ["a", "b"] })
    .select()
    .single();
  if (ex.error) throw ex.error;
  const ans = await teacher.client.from("exercise_answers").insert({ exercise_id: ex.data.id, reference: { type: "regex", alphabet: ["a", "b"], regex: "b*(ab*ab*)*" } });
  if (ans.error) throw ans.error;
  const joined = await student.client.rpc("join_course", { code: course.data.join_code });
  if (joined.error) throw joined.error;
});

test.afterAll(async () => {
  if (courseId) await teacherClient.from("courses").delete().eq("id", courseId);
});

async function addTransition(page: Page, from: string, symbols: string, to: string) {
  const form = page.locator("form.row");
  // A label wrapping a <select> includes the selected option in its accessible name ("To q0").
  await form.getByRole("combobox", { name: /^From/ }).selectOption(from);
  await form.getByLabel("Symbols").fill(symbols);
  await form.getByRole("combobox", { name: /^To/ }).selectOption(to);
  await form.getByRole("button", { name: "Add transition" }).click();
}

test("a student draws a DFA, sees the shortest counterexample, fixes it and gets full marks", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Email").fill(env.TEST_STUDENT1_EMAIL);
  await page.getByLabel("Password").fill(env.TEST_STUDENT1_PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();

  await page.getByRole("link", { name: COURSE }).click();
  await page.getByRole("link", { name: "Even number of a's" }).click();
  await expect(page.getByRole("heading", { name: "Even number of a's" })).toBeVisible();
  await expect(page.locator(".canvas canvas").first()).toBeAttached();

  await page.getByRole("button", { name: "+ State" }).click();
  await page.getByRole("button", { name: "+ State" }).click();
  await page.getByText("States and transitions as tables").click();
  await page.getByLabel("q0 is accepting").check();
  await addTransition(page, "q0", "a", "q1");
  await addTransition(page, "q1", "a", "q0");

  await page.getByRole("button", { name: "Submit for grading" }).click();
  await expect(page.getByRole("heading", { name: "Not quite" })).toBeVisible();
  await expect(page.getByText('Your answer rejects "b", but it should accept it.')).toBeVisible();

  await addTransition(page, "q0", "b", "q0");
  await addTransition(page, "q1", "b", "q1");
  await page.getByRole("button", { name: "Submit for grading" }).click();
  await expect(page.getByRole("heading", { name: "Correct!" })).toBeVisible();
  await expect(page.locator(".history li")).toHaveCount(2);
  await page.getByRole("button", { name: "Fit" }).click();
  await page.screenshot({ path: "test-results/exercise-page.png", fullPage: true });

  // The draft survives a reload.
  await page.reload();
  await page.getByText("States and transitions as tables").click();
  await expect(page.getByLabel("q0 is accepting")).toBeChecked();
});
