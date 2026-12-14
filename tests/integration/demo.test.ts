import { beforeAll, afterAll, it, expect, vi } from "vitest";
import { signInWithEmailAndPassword, signOut } from "firebase/auth";
import {
  collection,
  getDocs,
  doc,
  getDoc,
  terminate,
} from "firebase/firestore";
const endpoint =
  "http://127.0.0.1:5001/demo-road-closure/us-central1/publicClosures";
const reportsUrl =
  "http://127.0.0.1:5001/demo-road-closure/us-central1/submitReport";
vi.stubEnv("VITE_FIREBASE_API_KEY", "demo-key");
vi.stubEnv("VITE_FIREBASE_PROJECT_ID", "demo-road-closure");
vi.stubEnv("VITE_USE_EMULATORS", "true");
vi.stubEnv("VITE_PUBLIC_CLOSURES_URL", endpoint);
vi.stubEnv("VITE_REPORTS_URL", reportsUrl);
vi.stubGlobal("navigator", { onLine: true });
const { auth, db } = await import("../../src/services/firebase");
const { write, listAdmin } = await import("../../src/services/closures");
const { fetchPublic } = await import("../../src/services/publicFeed");
const { sendReport, listReportGroups, resolveReportGroup } =
  await import("../../src/services/reports");
beforeAll(async () => {
  expect(process.env.GCLOUD_PROJECT).toBe("demo-road-closure");
});
afterAll(async () => {
  await signOut(auth);
  await terminate(db);
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it("real endpoint returns exactly three seeded active closures and strips all protected fields", async () => {
  const data = await fetchPublic();
  expect(data.closures).toHaveLength(3);
  for (const c of data.closures) {
    expect(c.road).toMatch(/^DEMO - /);
    expect(Object.keys(c).sort()).toEqual(
      [
        "id",
        "road",
        "section",
        "reason",
        "source",
        "lat",
        "lng",
        "verifiedAt",
      ].sort(),
    );
  }
  await expect(getDocs(collection(db, "closures"))).rejects.toThrow();
});
it("real administrator transactions create, retry, review, edit, reject stale versions, close and soft-delete", async () => {
  const user = await signInWithEmailAndPassword(
    auth,
    "admin@example.test",
    "Local-demo-only-123!",
  );
  expect((await user.user.getIdTokenResult()).claims.admin).toBe(true);
  expect((await listAdmin()).length).toBe(6);
  const id = crypto.randomUUID(),
    operationId = crypto.randomUUID();
  const input = {
    road: "DEMO - Integration test",
    section: "Test section",
    reason: "Automated test only",
    source: "Integration test fixture",
    lat: 26.4,
    lng: 50.1,
  };
  const create = {
    id: operationId,
    closureId: id,
    version: 0,
    action: "create" as const,
    input,
  };
  await write(create);
  await write(create);
  expect((await getDoc(doc(db, "closures", id))).data()?.version).toBe(1);
  expect((await getDocs(collection(db, "audit"))).size).toBe(7);
  expect((await fetchPublic()).closures.some((c) => c.id === id)).toBe(false);
  const action = async (
    a: "approve" | "edit" | "close" | "delete",
    version: number,
    extra = {},
  ) =>
    write({
      id: crypto.randomUUID(),
      closureId: id,
      version,
      action: a,
      ...extra,
    });
  await action("approve", 1);
  expect((await fetchPublic()).closures.some((c) => c.id === id)).toBe(true);
  await action("edit", 2, {
    input: { ...input, road: "DEMO - Edited integration" },
  });
  expect((await fetchPublic()).closures.some((c) => c.id === id)).toBe(false);
  await expect(action("edit", 2, { input })).rejects.toThrow("Record changed");
  await action("approve", 3);
  await action("close", 4);
  expect((await fetchPublic()).closures.some((c) => c.id === id)).toBe(false);
  await action("delete", 5);
  expect((await getDoc(doc(db, "closures", id))).data()).toMatchObject({
    version: 6,
    deleted: true,
  });
  await signOut(auth);
  await expect(getDoc(doc(db, "closures", id))).rejects.toThrow();
});

it("real report function groups anonymous reports by road and forwards them at the threshold", async () => {
  const road = `DEMO - Report test ${crypto.randomUUID().slice(0, 8)}`;
  const first = await sendReport({ road, section: "North", note: "" });
  expect(first).toEqual({ count: 1, threshold: 3, forwarded: false });
  await sendReport({
    road: ` ${road.toUpperCase()} `,
    section: "South",
    note: "",
  });
  const third = await sendReport({ road, section: "North", note: "Barrier" });
  expect(third).toEqual({ count: 3, threshold: 3, forwarded: true });
  const bad = await fetch(reportsUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ road: "", section: "x", lat: 1 }),
  });
  expect(bad.status).toBe(400);
  expect((await fetch(reportsUrl)).status).toBe(405);
  await expect(getDocs(collection(db, "reports"))).rejects.toThrow();
  await signInWithEmailAndPassword(
    auth,
    "admin@example.test",
    "Local-demo-only-123!",
  );
  const group = (await listReportGroups()).find((g) => g.road === road)!;
  expect(group).toMatchObject({ count: 3, status: "Open" });
  expect(group.sections.sort()).toEqual(["North", "South"]);
  expect(group.reachedAt).toBeTypeOf("number");
  await resolveReportGroup(group.id, "Handled", "closure-from-reports");
  expect(
    (await listReportGroups()).find((g) => g.id === group.id),
  ).toMatchObject({
    status: "Handled",
    closureId: "closure-from-reports",
  });
  // A new report after handling starts a new count for the road.
  expect((await sendReport({ road, section: "North", note: "" })).count).toBe(
    1,
  );
  await signOut(auth);
});
