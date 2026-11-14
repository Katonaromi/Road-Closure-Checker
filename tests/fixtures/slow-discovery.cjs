// Test-only Node preload: inject a deterministic cold filesystem/module delay.
// Not referenced by the application or the normal launcher environment.
const Module = require("node:module");
const path = require("node:path");
const original = Module._load;
let delayed = false;
Module._load = function (request, parent, isMain) {
  let resolved;
  try {
    resolved = Module._resolveFilename(request, parent);
  } catch {}
  const target = process.env.ROAD_CLOSURE_DELAY_TARGET;
  if (
    !delayed &&
    target &&
    typeof resolved === "string" &&
    path.resolve(resolved).toLowerCase() === path.resolve(target).toLowerCase()
  ) {
    delayed = true;
    const ms = Number(process.env.ROAD_CLOSURE_TEST_DELAY_MS || 12000);
    process.stderr.write(`Test-only cold discovery delay: ${ms}ms\n`);
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  }
  return original.apply(this, arguments);
};
