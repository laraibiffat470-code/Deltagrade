import { explain, grade, gradeSettingsSchema } from "./grade";

export interface CliOutput {
  readonly code: number;
  readonly stdout: string;
}

const USAGE = "usage: npm run grade -- <reference.json> <submission.json> [settings.json]";

/** Exit codes: 0 correct, 1 incorrect or ungradable submission, 2 usage or file error. */
export function runCli(args: readonly string[], readFile: (path: string) => string): CliOutput {
  if (args.length < 2 || args.length > 3) return { code: 2, stdout: USAGE };
  const loaded: unknown[] = [];
  for (const path of args) {
    try {
      loaded.push(JSON.parse(readFile(path)));
    } catch (e) {
      return { code: 2, stdout: `cannot read ${path}: ${e instanceof Error ? e.message : String(e)}` };
    }
  }
  const settings = gradeSettingsSchema.safeParse(loaded[2] ?? {});
  if (!settings.success) {
    return { code: 2, stdout: `invalid settings: ${settings.error.issues.map((i) => i.message).join("; ")}` };
  }
  const result = grade(loaded[0], loaded[1], settings.data);
  return { code: result.correct ? 0 : 1, stdout: JSON.stringify({ ...result, feedback: explain(result) }, null, 2) };
}
