// Destructive ONLY inside the fixed local test emulator, after automated smoke tests.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { assertLocalDemo } from "./demo-seed.mjs";
assertLocalDemo(process.env);
const root = fileURLToPath(new URL("../../", import.meta.url));
const backup = join(root, "work", "local-demo", "restore-drill.json");
initializeApp({ projectId: "demo-road-closure" });
const db = getFirestore();
async function clear() {
  const r = await fetch(
    "http://127.0.0.1:8080/emulator/v1/projects/demo-road-closure/databases/(default)/documents",
    { method: "DELETE", signal: AbortSignal.timeout(10000) },
  );
  if (!r.ok) throw Error("Could not reset test emulator");
}
function manage(...args) {
  const child = spawnSync(
    process.execPath,
    [join(root, "functions", "scripts", "manage.mjs"), ...args],
    { cwd: root, env: process.env, stdio: "inherit" },
  );
  if (child.error) throw child.error;
  if (child.status !== 0)
    throw Error(`Backup drill command failed: ${args[0]}`);
}
await clear();
manage("seed");
if ((await db.collection("closures").get()).size !== 50)
  throw Error("Expected 50 fixture records");
manage("export", backup);
await clear();
const began = performance.now();
manage("restore", backup);
const [closures, audit, groups, reports] = await Promise.all([
  db.collection("closures").get(),
  db.collection("audit").get(),
  db.collection("reportGroups").get(),
  db.collection("reports").get(),
]);
if (
  closures.size !== 50 ||
  audit.size !== 50 ||
  groups.size !== 5 ||
  reports.size !== 10
)
  throw Error("Restore count mismatch");
if (performance.now() - began >= 3600000)
  throw Error("Restore exceeded one hour");
console.log(
  `REL-03: restored exactly 50 records, 50 audit receipts, 5 report groups and 10 driver reports into an empty emulator; IDs, states, fields and nanosecond timestamps verified by restore. Duration ${Math.round(performance.now() - began)}ms.`,
);
await db.terminate();
