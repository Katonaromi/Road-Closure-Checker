import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { createWriteStream } from "node:fs";
import {
  startupPolicy,
  failureMonitor,
  waitForPublicSnapshot,
} from "./startup-health.mjs";
import { mkdir, readFile, writeFile, access, open } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import {
  projectId,
  endpoint,
  frontendUrl,
  ports,
  demoEnvironment,
  dotenv,
} from "./demo-config.mjs";
const root = fileURLToPath(new URL("../", import.meta.url));
const work = join(root, "work", "local-demo");
const smokeTest = process.argv.includes("--smoke");
const envDir = join(work, "env");
const children = new Set();
let stopping = false;
let interrupted = false;
let rejectServiceExit;
let resolveStopped;
const stopped = new Promise((resolve) => {
  resolveStopped = resolve;
});
const serviceExit = new Promise((_, reject) => {
  rejectServiceExit = reject;
});
// Handled immediately even during install/build; raced with readiness below.
serviceExit.catch(() => {});
let env;
function start(command, args, options = {}) {
  const { service = false, ...extra } = options;
  const child = spawn(command, args, {
    cwd: root,
    env,
    stdio: "inherit",
    ...extra,
  });
  children.add(child);
  child.once("exit", (code, signal) => {
    children.delete(child);
    if (service && !stopping)
      rejectServiceExit(
        Error(
          `Service exited (${signal ?? code}). Check the emulator/frontend logs above.`,
        ),
      );
  });
  return child;
}
async function run(command, args, options = {}) {
  const child = start(command, args, options);
  await new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code, signal) =>
      code === 0
        ? resolve()
        : reject(
            Error(`${command} failed (${signal ?? code}). See output above.`),
          ),
    );
  });
}
async function install(dir, label) {
  const hash = createHash("sha256")
    .update(await readFile(join(dir, "package-lock.json")))
    .digest("hex");
  const stamp = join(work, `${label}-dependencies.sha256`);
  let installed = false;
  try {
    installed = (await readFile(stamp, "utf8")) === hash;
    await access(join(dir, "node_modules", ".package-lock.json"));
    for (const file of label === "frontend"
      ? ["vite/bin/vite.js", "firebase-tools/lib/bin/firebase.js"]
      : ["typescript/bin/tsc", "firebase-admin/lib/app/index.js"])
      await access(join(dir, "node_modules", file));
  } catch {
    installed = false;
  }
  if (installed) return;
  console.log(
    `Installing locked ${label} dependencies (first run or changed lockfile)...`,
  );
  // Static arguments only; Windows needs cmd.exe to execute npm.cmd.
  await run(
    process.platform === "win32" ? "npm.cmd" : "npm",
    ["ci", "--include=dev"],
    {
      cwd: dir,
      shell: process.platform === "win32",
    },
  );
  await writeFile(stamp, hash);
}
async function freePort(port) {
  await new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", () =>
      reject(
        Error(
          `Port ${port} is already in use. Stop the old demo/emulator/Vite process and retry; no existing process was terminated.`,
        ),
      ),
    );
    server.listen(port, "127.0.0.1", () => server.close(resolve));
  });
}
async function waitFor(url, check, label, timeout = 240000) {
  const until = Date.now() + timeout;
  while (Date.now() < until && !stopping) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(3000) });
      if (response.ok && (await check(response))) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw Error(
    `${label} did not become ready. See logs above. First launch needs internet access to download the official Firebase emulators. Retry after correcting the error.`,
  );
}
async function shutdown(code) {
  if (stopping) return;
  stopping = true;
  console.log("\nStopping local demo services...");
  // On Windows kill the complete child trees, including JVM/Functions workers.
  await Promise.all(
    [...children].map(
      (child) =>
        new Promise((resolve) => {
          if (!child.pid) return resolve();
          if (process.platform === "win32") {
            const killer = spawn(
              "taskkill",
              ["/PID", String(child.pid), "/T", "/F"],
              { stdio: "ignore" },
            );
            killer.once("exit", resolve);
            killer.once("error", resolve);
          } else {
            child.kill("SIGINT");
            child.once("exit", resolve);
            const t = setTimeout(() => {
              child.kill("SIGKILL");
              resolve();
            }, 5000);
            t.unref();
          }
        }),
    ),
  );
  process.exitCode = code;
  resolveStopped();
}
process.once("SIGINT", () => {
  interrupted = true;
  void shutdown(0);
});
process.once("SIGTERM", () => {
  interrupted = true;
  void shutdown(0);
});
try {
  if (Number(process.versions.node.split(".")[0]) !== 24)
    throw Error(
      "Use Node.js 24 for this project; Node 24.13.0 is supported and matches the Functions runtime.",
    );
  await mkdir(envDir, { recursive: true });
  env = demoEnvironment(process.env, envDir);
  const policy = startupPolicy(process.env);
  for (const key of Object.keys(env))
    if (key.toUpperCase() === "FUNCTIONS_DISCOVERY_TIMEOUT") delete env[key];
  env.FUNCTIONS_DISCOVERY_TIMEOUT = String(policy.discoverySeconds);
  env.FIREBASE_EMULATORS_PATH =
    process.env.FIREBASE_EMULATORS_PATH || join(work, "emulators");
  env.XDG_CONFIG_HOME =
    process.env.XDG_CONFIG_HOME || join(work, "firebase-config");
  delete env.NPM_CONFIG_CACHE;
  env.npm_config_cache =
    process.env.ROAD_CLOSURE_NPM_CACHE || join(work, "npm-cache");
  env.CI = "true";
  env.NODE_ENV = "development";
  // Each launch owns this lock; a crash can be recovered by removing it after checking ports.
  const lockPath = join(work, "launcher.lock");
  let lock;
  try {
    lock = await open(lockPath, "wx");
  } catch {
    throw Error(
      `Another launcher may be running. Stop it with Ctrl+C. If it crashed, check the demo ports are unused and delete ${lockPath}.`,
    );
  }
  await lock.writeFile(String(process.pid));
  await lock.close();
  const { unlink } = await import("node:fs/promises");
  try {
    for (const port of ports) await freePort(port);
    await run("java", ["-version"]);
    // Generated env lives in work/: never overwrite an existing production .env.
    await writeFile(join(envDir, ".env"), dotenv());
    await install(root, "frontend");
    await install(join(root, "functions"), "functions");
    await run(process.execPath, [
      join(root, "functions", "node_modules", "typescript", "bin", "tsc"),
      "-p",
      join(root, "functions", "tsconfig.json"),
    ]);
    console.log(
      `Warming local Firebase runtime dependencies (up to ${policy.discoverySeconds}s; no database requests)...`,
    );
    await run(
      process.execPath,
      [join(root, "functions", "scripts", "warmup.mjs")],
      { timeout: policy.discoverySeconds * 1000 + 5000 },
    );
    // Run the real SDK's discovery protocol before starting Java services. This
    // warms filesystem imports and reports syntax/dependency errors directly.
    const manifestPath = join(work, "functions-manifest.json");
    await unlink(manifestPath).catch(() => {});
    console.log(
      `Checking function definitions (up to ${policy.discoverySeconds}s for slow first-run imports)...`,
    );
    await run(
      process.execPath,
      [
        join(
          root,
          "functions",
          "node_modules",
          "firebase-functions",
          "lib",
          "bin",
          "firebase-functions.js",
        ),
      ],
      {
        cwd: join(root, "functions"),
        env: { ...env, FUNCTIONS_MANIFEST_OUTPUT_PATH: manifestPath },
        timeout: policy.discoverySeconds * 1000 + 5000,
      },
    );
    const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
    if (!manifest.endpoints?.publicClosures?.httpsTrigger)
      throw Error(
        "Function discovery did not export publicClosures as an HTTPS function.",
      );
    console.log(
      `Function source discovery passed. Firebase CLI discovery budget: ${policy.discoverySeconds}s. Node ${process.versions.node}; Functions runtime Node 24.`,
    );
    console.log(
      "Starting local-only Firebase Auth, Firestore and Functions emulators...",
    );
    const firebase = start(
      process.execPath,
      [
        join(
          root,
          "node_modules",
          "firebase-tools",
          "lib",
          "bin",
          "firebase.js",
        ),
        "emulators:start",
        "--project",
        projectId,
        "--only",
        "auth,firestore,functions",
        "--config",
        join(root, "firebase.json"),
      ],
      { service: true, stdio: ["inherit", "pipe", "pipe"] },
    );
    const log = createWriteStream(join(work, "firebase-emulators.log"), {
      flags: "w",
    });
    log.on("error", (error) => rejectServiceExit(error));
    for (const [stream, destination] of [
      [firebase.stdout, process.stdout],
      [firebase.stderr, process.stderr],
    ]) {
      const monitor = failureMonitor((line) =>
        rejectServiceExit(
          Error(
            `Functions failed to load: ${line}\nDiscovery budget: ${policy.discoverySeconds}s. See work/local-demo/firebase-emulators.log. Correct the reported source/dependency error, or increase ROAD_CLOSURE_DISCOVERY_TIMEOUT_SECONDS (30-600) if initialization is genuinely slow.`,
          ),
        ),
      );
      stream.setEncoding("utf8");
      stream.on("data", (chunk) => {
        destination.write(chunk);
        log.write(chunk);
        monitor.push(chunk);
      });
    }
    firebase.once("close", () => log.end());
    firebase.once("error", rejectServiceExit);
    await Promise.race([
      serviceExit,
      waitForPublicSnapshot(endpoint, {
        timeoutMs: policy.publicTimeoutMs,
        probeTimeoutMs: policy.probeTimeoutMs,
        shouldStop: () => stopping,
        onProgress: console.log,
      }),
    ]);
    await run(process.execPath, [
      join(root, "functions", "scripts", "manage.mjs"),
      "seed-demo",
    ]);
    await Promise.race([
      serviceExit,
      waitForPublicSnapshot(endpoint, {
        timeoutMs: 60000,
        probeTimeoutMs: policy.probeTimeoutMs,
        expectedIds: ["local-demo-1", "local-demo-2", "local-demo-3"],
        shouldStop: () => stopping,
        onProgress: console.log,
      }),
    ]);
    const vite = start(
      process.execPath,
      [
        join(root, "node_modules", "vite", "bin", "vite.js"),
        "--host",
        "127.0.0.1",
        "--port",
        "5173",
        "--strictPort",
        "--mode",
        "demo",
      ],
      { service: true },
    );
    vite.once("error", rejectServiceExit);
    await Promise.race([
      serviceExit,
      waitFor(frontendUrl, async () => true, "Frontend", 60000),
    ]);
    console.log(
      `\nLOCAL DEMO READY: ${frontendUrl}\nPublic JSON: ${endpoint}\nEmulator UI: http://127.0.0.1:4000\n3 active demonstration closures; map key is optional and not configured.\nLocal admin: admin@example.test / Local-demo-only-123!\nKeep this terminal open. Press Ctrl+C to stop all demo services.\nData is temporary and is reseeded on the next launch. No Firebase login is needed.\n`,
    );
    if (smokeTest)
      await Promise.race([
        serviceExit,
        run(process.execPath, [join(root, "scripts", "demo-smoke.mjs")]),
      ]);
    else await Promise.race([serviceExit, stopped]);
  } finally {
    await shutdown(process.exitCode || 0);
    await unlink(lockPath).catch(() => {});
  }
} catch (error) {
  if (!interrupted) {
    console.error(`\nLocal demo failed: ${error.message}`);
    await shutdown(1);
    process.exitCode = 1;
  }
}
