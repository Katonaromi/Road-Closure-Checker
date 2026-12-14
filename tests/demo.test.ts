import { it, expect } from "vitest";
import {
  demoVariables,
  demoEnvironment,
  dotenv,
  endpoint,
  reportEndpoint,
} from "../scripts/demo-config.mjs";
import {
  assertLocalDemo,
  demoRecords,
  demoReports,
} from "../functions/scripts/demo-seed.mjs";
import { REPORT_THRESHOLD } from "../functions/src/reports";
import { active, validate } from "../src/domain/rules";
it("isolates configuration from production credentials and points all data at loopback emulators", () => {
  const env = demoEnvironment(
    {
      VITE_FIREBASE_PROJECT_ID: "production",
      VITE_GOOGLE_MAPS_API_KEY: "real-key",
      VITE_UNKNOWN: "old",
      vite_lowercase: "old",
      google_application_credentials: "private2.json",
      GOOGLE_APPLICATION_CREDENTIALS: "private.json",
      FIREBASE_TOKEN: "token",
      PATH: "keep",
    },
    "demo-env",
  );
  expect(env.PATH).toBe("keep");
  expect(env.METADATA_SERVER_DETECTION).toBe("none");
  expect(env.GOOGLE_APPLICATION_CREDENTIALS).toBeUndefined();
  expect(env.FIREBASE_TOKEN).toBeUndefined();
  expect(env.VITE_UNKNOWN).toBeUndefined();
  expect(env.vite_lowercase).toBeUndefined();
  expect(env.google_application_credentials).toBeUndefined();
  expect(env.VITE_FIREBASE_PROJECT_ID).toBe("demo-road-closure");
  expect(env.VITE_PUBLIC_CLOSURES_URL).toBe(endpoint);
  expect(env.VITE_REPORTS_URL).toBe(reportEndpoint);
  expect(reportEndpoint).toMatch(/^http:\/\/127\.0\.0\.1:5001\//);
  expect(env.VITE_GOOGLE_MAPS_API_KEY).toBe("");
  expect(dotenv()).toContain("VITE_LOCAL_DEMO=true");
  expect(Object.entries(demoVariables()).every(([k, v]) => env[k] === v)).toBe(
    true,
  );
});
it("refuses to seed a production or remote emulator target", () => {
  const env = demoEnvironment({}, "env");
  expect(() => assertLocalDemo(env)).not.toThrow();
  for (const change of [
    { GCLOUD_PROJECT: "real-project" },
    { FIRESTORE_EMULATOR_HOST: "remote:8080" },
    { FIREBASE_AUTH_EMULATOR_HOST: "" },
  ])
    expect(() => assertLocalDemo({ ...env, ...change })).toThrow("Refusing");
});
it("seeds six valid and clearly fictional records with exactly three active and stable IDs", () => {
  const now = Date.now();
  const records = demoRecords(now, "admin");
  expect(records).toHaveLength(6);
  expect(new Set(records.map((c) => c.id)).size).toBe(6);
  expect(records.filter((c) => active(c))).toHaveLength(3);
  expect(records.map((c) => c.status).sort()).toEqual([
    "Approved",
    "Approved",
    "Approved",
    "Closed",
    "Pending",
    "Rejected",
  ]);
  for (const record of records) {
    expect(validate(record)).toEqual({});
    expect(record.road).toMatch(/^DEMO - /);
    expect(record.source).toContain("not an official");
  }
  expect(demoRecords(now + 1000, "admin").map((c) => c.id)).toEqual(
    records.map((c) => c.id),
  );
});
it("seeds fictional driver reports with exactly one road at the threshold", () => {
  const reports = demoReports();
  expect(reports.filter((r) => r.count >= REPORT_THRESHOLD)).toHaveLength(1);
  expect(reports.filter((r) => r.count < REPORT_THRESHOLD)).toHaveLength(1);
  for (const r of reports) expect(r.road).toMatch(/^DEMO - /);
});
