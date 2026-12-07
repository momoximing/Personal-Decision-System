import path from "node:path";
import { execFileSync } from "node:child_process";
import { resetFreshDatabase } from "./db-init-empty.mjs";

const db = resetFreshDatabase();
db.close();

execFileSync(
  process.execPath,
  [path.resolve(process.cwd(), "scripts", "seed-rules.mjs")],
  { stdio: "inherit" }
);

console.log("Initialized SEEDED DB with 69 canonical rules (zero personal cases, chat history, or book texts).");
