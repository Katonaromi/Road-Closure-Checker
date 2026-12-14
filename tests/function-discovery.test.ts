import { beforeAll, it, expect } from "vitest";
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { resolve, join } from "node:path";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { demoEnvironment } from "../scripts/demo-config.mjs";
import { startupPolicy } from "../scripts/startup-health.mjs";
const root = resolve("."),
  functions = join(root, "functions"),
  entry = join(functions, "lib", "index.js");
const require = createRequire(import.meta.url);
beforeAll(() => {
  const build = spawnSync(
    process.execPath,
    [
      join(functions, "node_modules", "typescript", "bin", "tsc"),
      "-p",
      join(functions, "tsconfig.json"),
    ],
    { cwd: root, encoding: "utf8", timeout: 90000 },
  );
  expect(build.status, build.stderr + build.stdout).toBe(0);
}, 100000);
it("discovering the exported handler does not initialize an Admin app or load Firestore", () => {
  const script = `require(${JSON.stringify(entry)});const assert=require('node:assert/strict');assert.equal(require(${JSON.stringify(join(functions, "node_modules", "firebase-admin", "lib", "app", "index.js"))}).getApps().length,0);assert(!Object.keys(require.cache).some(p=>p.includes('@google-cloud'+require('node:path').sep+'firestore')));`;
  const result = spawnSync(process.execPath, ["-e", script], {
    cwd: root,
    env: {
      ...demoEnvironment(process.env, "unused"),
      GOOGLE_APPLICATION_CREDENTIALS: join(root, "does-not-exist.json"),
    },
    encoding: "utf8",
    timeout: 30000,
  });
  expect(result.status, result.stderr).toBe(0);
}, 35000);
it("reproduces the 10s discovery failure and passes a real SDK manifest discovery taking longer than 10s with the launcher budget", async () => {
  await mkdir(join(root, "work"), { recursive: true });
  const dir = await mkdtemp(join(root, "work", "discovery-regression-"));
  const {
    detectFromOutputPath,
    getFunctionDiscoveryTimeout,
  } = require("firebase-tools/lib/deploy/functions/runtimes/discovery/index.js");
  const previous = process.env.FUNCTIONS_DISCOVERY_TIMEOUT;
  async function discover(name: string) {
    const manifest = join(dir, name + ".json");
    const preload = join(
      root,
      "tests",
      "fixtures",
      "slow-discovery.cjs",
    ).replaceAll("\\", "/");
    const child = spawn(
      process.execPath,
      [
        join(
          functions,
          "node_modules",
          "firebase-functions",
          "lib",
          "bin",
          "firebase-functions.js",
        ),
      ],
      {
        cwd: functions,
        env: {
          ...demoEnvironment(process.env, "unused"),
          FUNCTIONS_MANIFEST_OUTPUT_PATH: manifest,
          ROAD_CLOSURE_DELAY_TARGET: entry,
          ROAD_CLOSURE_TEST_DELAY_MS: "12000",
          NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --require="${preload}"`,
        },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    child.stdout.resume();
    try {
      return await detectFromOutputPath(
        child,
        manifest,
        "demo-road-closure",
        "nodejs24",
      );
    } finally {
      if (child.exitCode === null) child.kill();
    }
  }
  try {
    delete process.env.FUNCTIONS_DISCOVERY_TIMEOUT;
    await expect(discover("default")).rejects.toThrow(/Timeout after 10000/);
    process.env.FUNCTIONS_DISCOVERY_TIMEOUT = String(
      startupPolicy({}).discoverySeconds,
    );
    expect(getFunctionDiscoveryTimeout()).toBe(120000);
    const build = await discover("extended");
    expect(build.endpoints.publicClosures.entryPoint).toBe("publicClosures");
    expect(build.endpoints.submitReport.entryPoint).toBe("submitReport");
  } finally {
    if (previous === undefined) delete process.env.FUNCTIONS_DISCOVERY_TIMEOUT;
    else process.env.FUNCTIONS_DISCOVERY_TIMEOUT = previous;
    await rm(dir, { recursive: true, force: true });
  }
}, 90000);
