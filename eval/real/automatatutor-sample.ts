// Evaluation 2, data step: draw a reproducible sample of real student attempts from the public AutomataTutor dataset.
// Usage: npm run eval:sample -- <automatatutor-data dir> <out dir> [problem] [n] [seed]
//   defaults: problem "Contains 'aaa' exactly once", n 30, seed 20261209
// Writes into <out dir>: reference.json, settings.json, submissions/A01.json…, marks-template.csv,
// marking-sheet.md (what the marker sees: no auto-grades) and manifest.json (source rows and SHA-256 hashes).
// The dataset's usage policy forbids re-hosting it, so the submissions are regenerated here, not committed.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { missingTransitions } from "../../src/core/dfa";
import { toDfa } from "../../src/core/schema";
import { parseAutomataTutor, parseCsv, sample, seededRandom, transitionTable } from "./automatatutor";

const [dataDir, outDir, problem = "Contains 'aaa' exactly once", nArg = "30", seedArg = "20261209"] = process.argv.slice(2);
if (!dataDir || !outDir) {
  process.stderr.write("usage: npm run eval:sample -- <automatatutor-data dir> <out dir> [problem] [n] [seed]\n");
  process.exit(2);
}
const n = Number(nArg);
const seed = Number(seedArg);
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

// 1. Every attempt at the problem, in file order (dfa1.csv, dfa2.csv, …) and row order.
const files = readdirSync(join(dataDir, "dfa"))
  .filter((f) => /^dfa\d+\.csv$/.test(f))
  .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
const rows = files.flatMap((file) =>
  parseCsv(readFileSync(join(dataDir, "dfa", file), "utf8"))
    .map((r, i) => ({ file, row: i + 1, cells: r }))
    .filter(({ cells }) => cells.length === 3 && cells[0].trim() === problem),
);
const references = [...new Set(rows.map((r) => r.cells[1]))];
if (references.length !== 1) throw new Error(`expected one teacher solution for "${problem}", found ${references.length}`);
const ref = parseAutomataTutor(references[0]);
if (!ref.ok) throw new Error(`teacher solution does not parse: ${ref.errors.join("; ")}`);
const reference = { ...ref.value, layout: undefined };

// 2. Sampling frame: distinct attempts (whitespace-insensitive) that parse as automata over the exercise alphabet.
const seen = new Set<string>();
let duplicates = 0;
let unreadable = 0;
const frame: { file: string; row: number; xml: string; answer: ReturnType<typeof parseAutomataTutor> & { ok: true } }[] = [];
for (const r of rows) {
  const key = r.cells[2].replace(/\s+/g, "");
  if (seen.has(key)) {
    duplicates++;
    continue;
  }
  seen.add(key);
  const answer = parseAutomataTutor(r.cells[2], reference.alphabet);
  if (!answer.ok) {
    unreadable++;
    continue;
  }
  frame.push({ file: r.file, row: r.row, xml: r.cells[2], answer });
}

// 3. Seeded simple random sample; anonymous ids in draw order.
const drawn = sample(frame, n, seededRandom(seed));
const id = (i: number) => `A${String(i + 1).padStart(2, "0")}`;
mkdirSync(join(outDir, "submissions"), { recursive: true });
writeFileSync(join(outDir, "reference.json"), JSON.stringify(reference, null, 2) + "\n");
writeFileSync(join(outDir, "settings.json"), JSON.stringify({}, null, 2) + "\n");
drawn.forEach((d, i) => writeFileSync(join(outDir, "submissions", `${id(i)}.json`), JSON.stringify(d.answer.value, null, 2) + "\n"));
writeFileSync(join(outDir, "marks-template.csv"), ["anon_id,instructor_mark,file", ...drawn.map((_, i) => `${id(i)},,submissions/${id(i)}.json`)].join("\n") + "\n");

let datasetCommit = "unknown";
try {
  datasetCommit = execFileSync("git", ["-C", dataDir, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
} catch {
  /* not a git checkout */
}
const incomplete = (m: (typeof frame)[number]["answer"]["value"]) => m.type === "dfa" && missingTransitions(toDfa(m)).length > 0;
const manifest = {
  dataset: "https://github.com/AutomataTutor/automatatutor-data",
  datasetCommit,
  problem,
  seed,
  n: drawn.length,
  frame: { attempts: rows.length, duplicatesRemoved: duplicates, unreadableRemoved: unreadable, distinctReadable: frame.length },
  referenceSha256: sha256(references[0]),
  submissions: drawn.map((d, i) => ({
    anon_id: id(i),
    source: `dfa/${d.file}`,
    csvRow: d.row,
    attemptSha256: sha256(d.xml),
    type: d.answer.value.type,
    states: d.answer.value.states.length,
    incomplete: incomplete(d.answer.value),
  })),
};
writeFileSync(join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");

const sheet = [
  `# Marking sheet: "${problem}" (alphabet {${reference.alphabet.join(", ")}})`,
  "",
  "Mark each submission out of 100 with the rubric in the protocol. → start state, * accepting, – no transition (rejects).",
  "",
  "## Teacher's reference solution",
  "",
  transitionTable(reference),
  "",
  ...drawn.flatMap((d, i) => [`## ${id(i)} (${d.answer.value.states.length} states${incomplete(d.answer.value) ? ", incomplete" : ""})`, "", transitionTable(d.answer.value), "", "Mark: ____  Reason: ________________", ""]),
].join("\n");
writeFileSync(join(outDir, "marking-sheet.md"), sheet);

process.stdout.write(
  `${rows.length} attempts at "${problem}"; ${duplicates} duplicates and ${unreadable} unreadable removed; ` +
    `frame ${frame.length}; drew ${drawn.length} with seed ${seed} → ${outDir}\n` +
    `frame: ${frame.filter((f) => f.answer.value.type === "nfa").length} nondeterministic, ${frame.filter((f) => incomplete(f.answer.value)).length} incomplete DFAs\n`,
);
