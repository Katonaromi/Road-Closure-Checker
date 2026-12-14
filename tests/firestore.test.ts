import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it, expect } from "vitest";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  doc,
  setDoc,
  getDoc,
  getDocs,
  collection,
  writeBatch,
  Timestamp,
  serverTimestamp,
  deleteDoc,
  updateDoc,
  type Firestore,
} from "firebase/firestore";
let env: RulesTestEnvironment;
let admin: Firestore;
const now = Date.now();
const base = {
  road: "Demo road",
  section: "North",
  reason: "Work",
  source: "Scenario",
  lat: 26,
  lng: 50,
  status: "Pending",
  deleted: false,
  creator: "admin",
  createdAt: serverTimestamp(),
  modifiedAt: serverTimestamp(),
  reviewer: "",
  reviewReason: "",
  verifiedAt: null,
  version: 1,
  lastOperation: "create-op",
  action: "create",
};
beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-road-closure",
    firestore: {
      rules: readFileSync("firestore.rules", "utf8"),
      host: "127.0.0.1",
      port: 8080,
    },
  });
  admin = env.authenticatedContext("admin", { admin: true }).firestore();
});
beforeEach(async () => {
  await env.clearFirestore();
});
afterAll(async () => {
  await env.cleanup();
});
async function create(
  db = admin,
  changes: Record<string, unknown> = {},
  id = "one",
  op = "create-op",
) {
  const batch = writeBatch(db);
  const data = { ...base, ...changes, lastOperation: op };
  batch.set(doc(db, "closures", id), data);
  batch.set(doc(db, "audit", op), {
    closureId: id,
    action: data.action,
    actor: "admin",
    at: serverTimestamp(),
    version: data.version,
  });
  return batch.commit();
}
async function change(
  action: string,
  changes: Record<string, unknown> = {},
  op = crypto.randomUUID(),
  db = admin,
) {
  const batch = writeBatch(db);
  const snap = await getDoc(doc(admin, "closures", "one"));
  const old = snap.data()!;
  const next = {
    ...old,
    modifiedAt: serverTimestamp(),
    version: old.version + 1,
    lastOperation: op,
    action,
    ...changes,
  };
  batch.set(doc(db, "closures", "one"), next);
  batch.set(doc(db, "audit", op), {
    closureId: "one",
    action,
    actor: "admin",
    at: serverTimestamp(),
    version: next.version,
  });
  return batch.commit();
}
describe("SEC-01 authorization at database boundary", () => {
  it("allows admin create/list/private metadata and denies anonymous/non-admin reads/writes", async () => {
    await assertSucceeds(create());
    await assertSucceeds(getDocs(collection(admin, "closures")));
    for (const db of [
      env.unauthenticatedContext().firestore(),
      env.authenticatedContext("ordinary").firestore(),
    ]) {
      await assertFails(getDoc(doc(db, "closures", "one")));
      await assertFails(getDocs(collection(db, "closures")));
      await assertFails(getDoc(doc(db, "audit", "create-op")));
      await assertFails(create(db, {}, "other"));
      await assertFails(
        updateDoc(doc(db, "closures", "one"), { status: "Approved" }),
      );
      await assertFails(deleteDoc(doc(db, "closures", "one")));
    }
  });
  it.each(["approve", "reject", "edit", "close", "delete"])(
    "denies bypassed %s for anonymous and non-admin",
    async (action) => {
      await create();
      for (const db of [
        env.unauthenticatedContext().firestore(),
        env.authenticatedContext("user").firestore(),
      ])
        await assertFails(change(action, {}, crypto.randomUUID(), db));
    },
  );
  it("requires atomic immutable audit and forbids hard delete", async () => {
    await assertFails(setDoc(doc(admin, "closures", "one"), base));
    await create();
    await assertFails(
      updateDoc(doc(admin, "audit", "create-op"), { action: "delete" }),
    );
    await assertFails(deleteDoc(doc(admin, "audit", "create-op")));
    await assertFails(deleteDoc(doc(admin, "closures", "one")));
    await assertFails(
      change(
        "approve",
        {
          status: "Approved",
          reviewer: "admin",
          verifiedAt: serverTimestamp(),
        },
        "create-op",
      ),
    );
  });
});
describe("FR-13 to FR-20 transitions/validation", () => {
  it("create is Pending and rejects invalid fields/extra fields", async () => {
    for (const changes of [
      { status: "Approved" },
      { road: "" },
      { road: "x".repeat(101) },
      { section: "x".repeat(151) },
      { reason: "x".repeat(501) },
      { source: "x".repeat(251) },
      { lat: 91 },
      { lng: -181 },
      { start: Timestamp.fromMillis(now) },
      { end: Timestamp.fromMillis(now + 3600000) },
      { creator: "someone" },
      { gps: { lat: 1 } },
      { road: "   " },
    ])
      await assertFails(create(admin, changes));
    await assertSucceeds(create());
  });
  it("approve, edit withdraw, reject, edit and close/delete", async () => {
    await create();
    await assertSucceeds(
      change("approve", {
        status: "Approved",
        reviewer: "admin",
        verifiedAt: serverTimestamp(),
      }),
    );
    await assertSucceeds(
      change("edit", {
        road: "Changed",
        status: "Pending",
        reviewer: "",
        reviewReason: "",
        verifiedAt: null,
      }),
    );
    await assertSucceeds(
      change("reject", {
        status: "Rejected",
        reviewReason: "Source needs checking",
        reviewer: "admin",
        verifiedAt: serverTimestamp(),
      }),
    );
    await assertSucceeds(
      change("edit", {
        status: "Pending",
        reviewer: "",
        reviewReason: "",
        verifiedAt: null,
      }),
    );
    await assertSucceeds(
      change("approve", {
        status: "Approved",
        reviewer: "admin",
        verifiedAt: serverTimestamp(),
      }),
    );
    await assertSucceeds(change("close", { status: "Closed" }));
    await assertFails(change("edit", { status: "Pending" }));
    await assertSucceeds(change("delete", { deleted: true }));
    await assertFails(change("edit", { status: "Pending" }));
    expect((await getDoc(doc(admin, "closures", "one"))).data()?.deleted).toBe(
      true,
    );
  });
  it("rejects blank review, stale versions, changed creator and review field smuggling", async () => {
    await create();
    await assertFails(
      change("reject", {
        status: "Rejected",
        reviewReason: " ",
        reviewer: "admin",
        verifiedAt: serverTimestamp(),
      }),
    );
    await assertFails(change("edit", { version: 1 }));
    await assertFails(change("edit", { creator: "other" }));
    await assertFails(
      change("approve", {
        status: "Approved",
        road: "Smuggled",
        reviewer: "admin",
        verifiedAt: serverTimestamp(),
      }),
    );
    await assertFails(change("close", { status: "Closed" }));
  });
  it("approves without any time window but never approves twice", async () => {
    await create();
    const approve = {
      status: "Approved",
      reviewer: "admin",
      verifiedAt: serverTimestamp(),
    };
    await assertSucceeds(change("approve", approve));
    await assertFails(change("approve", approve));
  });
  it("accepts exact trimmed field limits", async () => {
    await assertSucceeds(
      create(admin, {
        road: "r".repeat(100),
        section: "s".repeat(150),
        reason: "r".repeat(500),
        source: "s".repeat(250),
        lat: -90,
        lng: 180,
      }),
    );
  });
});
describe("driver reports", () => {
  const group = {
    road: "Demo road",
    roadKey: "demo road",
    sections: ["North"],
    count: 3,
    threshold: 3,
    status: "Open",
    firstAt: Timestamp.fromMillis(now),
    lastAt: Timestamp.fromMillis(now),
    reachedAt: Timestamp.fromMillis(now),
    handledBy: "",
    handledAt: null,
    closureId: "",
  };
  async function seed(status = "Open") {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, "reportGroups", "g1"), { ...group, status });
      await setDoc(doc(db, "reports", "r1"), {
        groupId: "g1",
        road: "Demo road",
        section: "North",
        note: "",
        createdAt: Timestamp.fromMillis(now),
      });
    });
  }
  const resolve = (changes: Record<string, unknown> = {}, db = admin) =>
    updateDoc(doc(db, "reportGroups", "g1"), {
      status: "Handled",
      handledBy: "admin",
      handledAt: serverTimestamp(),
      closureId: "closure-1",
      ...changes,
    });
  it("lets only administrators read reports; nobody writes them from a client", async () => {
    await seed();
    await assertSucceeds(getDocs(collection(admin, "reportGroups")));
    await assertSucceeds(getDocs(collection(admin, "reports")));
    await assertFails(setDoc(doc(admin, "reports", "forged"), { road: "x" }));
    await assertFails(setDoc(doc(admin, "reportGroups", "forged"), group));
    await assertFails(deleteDoc(doc(admin, "reportGroups", "g1")));
    for (const db of [
      env.unauthenticatedContext().firestore(),
      env.authenticatedContext("ordinary").firestore(),
    ]) {
      await assertFails(getDocs(collection(db, "reports")));
      await assertFails(getDoc(doc(db, "reportGroups", "g1")));
      await assertFails(setDoc(doc(db, "reports", "spam"), { road: "x" }));
      await assertFails(resolve({}, db));
    }
  });
  it("an administrator resolves an open group once, as Handled with a closure or Dismissed", async () => {
    await seed();
    await assertFails(resolve({ closureId: "" }));
    await assertFails(resolve({ handledBy: "someone" }));
    await assertFails(resolve({ count: 99 }));
    await assertFails(resolve({ status: "Open" }));
    await assertSucceeds(resolve());
    await assertFails(resolve({ status: "Dismissed", closureId: "" }));
    await seed();
    await assertSucceeds(resolve({ status: "Dismissed", closureId: "" }));
  });
});
