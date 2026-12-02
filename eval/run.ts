// Writes eval/report.md: npm run eval
import { writeFileSync } from "node:fs";
import { evaluateExercise, markdownReport } from "./evaluate";
import { EXERCISES } from "./exercises";

const report = markdownReport(EXERCISES.map(evaluateExercise));
writeFileSync("eval/report.md", report);
process.stdout.write(report.split("\n").slice(0, 8).join("\n") + "\n");
