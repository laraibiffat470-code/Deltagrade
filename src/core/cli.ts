import { readFileSync } from "node:fs";
import { runCli } from "./grade-cli";

const { code, stdout } = runCli(process.argv.slice(2), (path) => readFileSync(path, "utf8"));
process.stdout.write(`${stdout}\n`);
process.exit(code);
