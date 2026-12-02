// Evaluation 3: summarise the usability study.
// Usage: npm run eval:usability -- <results.csv>   (columns as in results-template.csv)
import { readFileSync } from "node:fs";
import { mean, median, standardDeviation, susScore } from "../stats";

const path = process.argv[2];
if (!path) {
  process.stderr.write("usage: npm run eval:usability -- <results.csv>\n");
  process.exit(2);
}

const [header, ...lines] = readFileSync(path, "utf8").split(/\r?\n/).filter((l) => l.trim());
const cols = header.split(",").map((c) => c.trim());
const rows = lines.map((l) => Object.fromEntries(l.split(",").map((v, i) => [cols[i], v.trim()])));
const tasks = cols.filter((c) => /^task\d+_success$/.test(c)).map((c) => c.replace("_success", ""));

const out = [`# Evaluation 3: usability study (${rows.length} participants)`, ""];
for (const t of tasks) {
  const done = rows.filter((r) => r[`${t}_success`] === "1");
  const times = done.map((r) => Number(r[`${t}_seconds`])).filter(Number.isFinite);
  out.push(`- ${t}: ${done.length}/${rows.length} completed; median time ${times.length ? median(times) : "—"} s`);
}
const sus = rows.map((r) => susScore(Array.from({ length: 10 }, (_, i) => Number(r[`sus${i + 1}`]))));
out.push(
  "",
  `- SUS: mean ${mean(sus).toFixed(1)} (sd ${sus.length > 1 ? standardDeviation(sus).toFixed(1) : "—"}), median ${median(sus)}; 68 is the usual "average usability" benchmark.`,
  "",
);
process.stdout.write(out.join("\n"));
