import { afterEach, it, expect } from "vitest";
import { createServer, type Server } from "node:http";
import {
  startupPolicy,
  failureMonitor,
  validSnapshot,
  waitForPublicSnapshot,
} from "../scripts/startup-health.mjs";
const record = {
  id: "local-demo-1",
  road: "DEMO - Road",
  section: "North",
  reason: "Work",
  source: "Fictional",
  lat: 0,
  lng: 0,
  verifiedAt: 500,
};
const data = { serverTime: 1000, closures: [record] };
let server: Server | undefined;
afterEach(async () => {
  server?.closeAllConnections();
  await new Promise<void>((resolve) =>
    server ? server.close(() => resolve()) : resolve(),
  );
  server = undefined;
});
it("gives cold discovery 120 seconds and startup ten minutes, independently of HTTP execution limits", () => {
  expect(startupPolicy({})).toMatchObject({
    discoverySeconds: 120,
    publicTimeoutMs: 600000,
  });
  expect(
    startupPolicy({ ROAD_CLOSURE_DISCOVERY_TIMEOUT_SECONDS: "180" })
      .discoverySeconds,
  ).toBe(180);
  for (const value of ["0", "10", "601", "NaN"])
    expect(() =>
      startupPolicy({ ROAD_CLOSURE_DISCOVERY_TIMEOUT_SECONDS: value }),
    ).toThrow("30 and 600");
});
it("detects the screenshot failure even when CLI stays alive and ANSI/log lines are split", () => {
  const errors: string[] = [];
  const monitor = failureMonitor((line) => errors.push(line));
  monitor.push(
    "All emulators ready!\n\x1b[31mfunctions: Failed to load function defi",
  );
  expect(errors).toHaveLength(0);
  monitor.push(
    "nition from source: FirebaseError: Cannot determine backend specification. Timeout after 10000\x1b[0m\n",
  );
  expect(errors).toHaveLength(1);
  expect(errors[0]).toContain("Failed to load function definition");
  monitor.push("Cannot determine backend specification.\n");
  expect(errors).toHaveLength(1);
});
it("requires valid active public payloads and the exact seeded IDs, never an emulator dashboard or arbitrary array", () => {
  expect(validSnapshot(data, ["local-demo-1"])).toBe(true);
  for (const bad of [
    {},
    { closures: [] },
    { serverTime: 1000, closures: [{}, {}, {}] },
    { ...data, closures: [{ ...record, end: 2000 }] },
    { ...data, closures: [{ ...record, verifiedAt: null }] },
    { ...data, closures: [{ ...record, creator: "private" }] },
  ])
    expect(validSnapshot(bad, ["local-demo-1"])).toBe(false);
  expect(validSnapshot(data, ["missing"])).toBe(false);
});
it("waits through 404, 503 and missing seed data until actual HTTP success with expected records", async () => {
  let calls = 0;
  server = createServer((_, response) => {
    calls++;
    response.setHeader("Content-Type", "application/json");
    if (calls === 1) {
      response.writeHead(404).end("{}");
      return;
    }
    if (calls === 2) {
      response.writeHead(503).end("{}");
      return;
    }
    response.end(
      JSON.stringify(calls === 3 ? { serverTime: 1000, closures: [] } : data),
    );
  });
  await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as any).port;
  await expect(
    waitForPublicSnapshot(`http://127.0.0.1:${port}`, {
      expectedIds: ["local-demo-1"],
      timeoutMs: 2000,
      intervalMs: 1,
    }),
  ).resolves.toEqual(data);
  expect(calls).toBe(4);
});
it("never accepts a dashboard HTTP 200 as publicClosures readiness and returns a clear timeout", async () => {
  server = createServer((_, response) =>
    response.end("<html>All emulators ready</html>"),
  );
  await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as any).port;
  await expect(
    waitForPublicSnapshot(`http://127.0.0.1:${port}`, {
      timeoutMs: 60,
      intervalMs: 1,
    }),
  ).rejects.toThrow("publicClosures did not return valid public data");
});
