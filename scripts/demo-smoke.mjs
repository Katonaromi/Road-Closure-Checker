// Invoked only after the real local emulators and Vite report ready.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
async function check(args) {
  const child = spawn(process.execPath, args, {
    cwd: root,
    env: process.env,
    stdio: "inherit",
  });
  await new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code) =>
      code === 0 ? resolve() : reject(Error(`Smoke check failed (${code}).`)),
    );
  });
}
try {
  await check([
    "node_modules/vitest/vitest.mjs",
    "run",
    "--config",
    "vitest.integration.config.ts",
  ]);
  await check([
    "node_modules/@playwright/test/cli.js",
    "test",
    "--config",
    "playwright.live.config.ts",
  ]);
  await check(["functions/scripts/restore-drill.mjs"]);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
