// Evaluation 2: compare auto-grades with an instructor's marks on anonymised real submissions.
// Usage: npm run eval:real -- <marks.csv> <reference.json> [settings.json]
// marks.csv columns: anon_id,instructor_mark,file   (mark 0–100; file is a .json or .jff path relative to the CSV)
// Pre-registered rule (fixed before looking at the marks): auto mark = round(score × 100); pass = mark ≥ 50.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { gradeBatch, readAnswerFile } from "../../src/core/batch";
import { toCsv } from "../../src/core/csv";
import { gradeSettingsSchema } from "../../src/core/grade";
import { compareMarks } from "../stats";

const [marksPath, referencePath, settingsPath] = process.argv.slice(2);
if (!marksPath || !referencePath) {
  process.stderr.write("usage: npm run eval:real -- <marks.csv> <reference.json> [settings.json]\n");
  process.exit(2);
}

const reference: { alphabet: string[] } = JSON.parse(readFileSync(referencePath, "utf8"));
const settings = gradeSettingsSchema.parse(settingsPath ? JSON.parse(readFileSync(settingsPath, "utf8")) : {});
const rows = readFileSync(marksPath, "utf8")
  .split(/\r?\n/)
  .slice(1)
  .filter((l) => l.trim())
  .map((line, i) => {
    const [id, mark, file] = line.split(",").map((s) => s.trim());
    const instructor = Number(mark);
    if (!id || !file || !Number.isFinite(instructor) || instructor < 0 || instructor > 100) {
      throw new Error(`marks.csv line ${i + 2} must be anon_id,instructor_mark(0-100),file`);
    }
    return { id, instructor, item: readAnswerFile(file, readFileSync(join(dirname(marksPath), file), "utf8"), reference.alphabet) };
  });

const graded = gradeBatch(reference, settings, rows.map((r) => ({ ...r.item, name: r.id })));
const auto = graded.map((g) => Math.round(g.score * 100));
const stats = compareMarks(rows.map((r) => r.instructor), auto);

const outDir = dirname(marksPath);
writeFileSync(
  join(outDir, "comparison.csv"),
  toCsv(
    ["anon_id", "instructor_mark", "auto_mark", "difference", "counterexample", "feedback"],
    rows.map((r, i) => [r.id, r.instructor, auto[i], auto[i] - r.instructor, graded[i].counterexample, graded[i].feedback]),
  ),
);
const summary = [
  `# Evaluation 2: auto-grader vs instructor (${stats.n} submissions)`,
  "",
  "Rule fixed before comparing: auto mark = round(score × 100); pass = mark ≥ 50.",
  "",
  `- Pearson r: ${stats.pearson.toFixed(3)}`,
  `- Spearman ρ: ${stats.spearman.toFixed(3)}`,
  `- Mean absolute difference: ${stats.meanAbsoluteError.toFixed(1)} marks`,
  `- Pass/fail agreement: ${(stats.passAgreement * 100).toFixed(1)}%  (Cohen's κ = ${stats.kappa.toFixed(3)})`,
  "",
  "Per-submission details: comparison.csv. Review every row with |difference| ≥ 20 and record why the graders disagree.",
  "",
].join("\n");
writeFileSync(join(outDir, "comparison.md"), summary);
process.stdout.write(summary);
