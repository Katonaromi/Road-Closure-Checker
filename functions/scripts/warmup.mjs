// Warm local module/filesystem caches outside Firebase's discovery/request timers.
// No database read or write is performed and no live project may be targeted.
import { createRequire } from "node:module";
import { assertLocalDemo } from "./demo-seed.mjs";
assertLocalDemo(process.env);
const require = createRequire(import.meta.url);
const began = performance.now();
const { closureStore } = require("../lib/store.js");
const db = await closureStore();
await db.terminate();
console.log(
  `Local Firebase runtime dependencies loaded in ${Math.round(performance.now() - began)}ms; no database request performed.`,
);
