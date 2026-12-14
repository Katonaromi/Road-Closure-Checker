import { assertLocalDemo, demoRecords, demoReports } from "./demo-seed.mjs";
import { createHash } from "node:crypto";
// Trusted operator tool. Never import this into the client.
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, Timestamp, FieldValue } from "firebase-admin/firestore";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
initializeApp({ projectId: process.env.GCLOUD_PROJECT || "demo-road-closure" });
const db = getFirestore();
const [action, arg] = process.argv.slice(2);
const COLLECTIONS = ["closures", "audit", "reportGroups", "reports"];
function encode(value) {
  if (value instanceof Timestamp)
    return { $timestamp: [value.seconds, value.nanoseconds] };
  if (Array.isArray(value)) return value.map(encode);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, encode(v)]),
    );
  return value;
}
function decode(value) {
  if (value && typeof value === "object" && "$timestamp" in value)
    return new Timestamp(...value.$timestamp);
  if (Array.isArray(value)) return value.map(decode);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, decode(v)]),
    );
  return value;
}
if (action === "admin") {
  if (!arg) throw Error("Pass existing Firebase Auth UID");
  const u = await getAuth().getUser(arg);
  await getAuth().setCustomUserClaims(arg, { ...u.customClaims, admin: true });
  console.log("Admin role granted; sign out and sign back in.");
} else if (action === "seed-demo") {
  assertLocalDemo(process.env);
  let user;
  try {
    user = await getAuth().getUserByEmail("admin@example.test");
  } catch (error) {
    if (error.code !== "auth/user-not-found") throw error;
    user = await getAuth().createUser({
      email: "admin@example.test",
      password: "Local-demo-only-123!",
    });
  }
  await getAuth().setCustomUserClaims(user.uid, { admin: true });
  const batch = db.batch();
  for (const { id, ...data } of demoRecords(Date.now(), user.uid)) {
    batch.set(db.doc(`closures/${id}`), {
      ...data,
      createdAt: FieldValue.serverTimestamp(),
      modifiedAt: FieldValue.serverTimestamp(),
      verifiedAt:
        data.status === "Pending" ? null : FieldValue.serverTimestamp(),
    });
    batch.set(db.doc(`audit/${data.lastOperation}`), {
      closureId: id,
      actor: user.uid,
      at: FieldValue.serverTimestamp(),
      version: 1,
      action: "create",
    });
  }
  for (const r of demoReports()) {
    const key = r.road.trim().replace(/\s+/g, " ").toLocaleLowerCase("en-US");
    const id = createHash("sha256").update(key).digest("hex").slice(0, 32);
    batch.set(db.doc(`reportGroups/${id}`), {
      road: r.road,
      roadKey: key,
      sections: [r.section],
      count: r.count,
      threshold: 3,
      status: "Open",
      firstAt: FieldValue.serverTimestamp(),
      lastAt: FieldValue.serverTimestamp(),
      reachedAt: r.count >= 3 ? FieldValue.serverTimestamp() : null,
      handledBy: "",
      handledAt: null,
      closureId: "",
    });
    for (let i = 0; i < r.count; i++)
      batch.set(db.doc(`reports/${id}-demo-${i + 1}`), {
        groupId: id,
        road: r.road,
        section: r.section,
        note: "Fictional driver report for the local demo",
        createdAt: FieldValue.serverTimestamp(),
      });
  }
  await batch.commit();
  console.log(
    "Seeded 6 clearly labeled LOCAL DEMO records (3 active, 1 Pending, 1 Closed, 1 Rejected) and fictional driver reports for 2 roads (1 at the threshold).",
  );
} else if (action === "seed") {
  if (
    !process.env.FIRESTORE_EMULATOR_HOST ||
    !process.env.FIREBASE_AUTH_EMULATOR_HOST
  )
    throw Error("Seed is emulator-only. Set both emulator host variables.");
  let user;
  try {
    user = await getAuth().getUserByEmail("admin@example.test");
  } catch {
    user = await getAuth().createUser({
      email: "admin@example.test",
      password: "Local-demo-only-123!",
    });
  }
  await getAuth().setCustomUserClaims(user.uid, { admin: true });
  const batch = db.batch();
  for (let i = 0; i < 50; i++) {
    const id = `demo-${String(i).padStart(2, "0")}`;
    const status = ["Approved", "Pending", "Rejected", "Closed", "Approved"][
      i % 5
    ];
    const operation = `seed-${id}`;
    batch.set(db.doc(`closures/${id}`), {
      road: `Demonstration road ${i + 1}`,
      section: "Northbound sample section",
      reason: "Demonstration maintenance scenario",
      source: "University demonstration fixture; not official road information",
      lat: 26.4207 + (i % 10) * 0.001,
      lng: 50.0888 + Math.floor(i / 10) * 0.001,
      status,
      deleted: i === 14,
      creator: user.uid,
      createdAt: FieldValue.serverTimestamp(),
      modifiedAt: FieldValue.serverTimestamp(),
      reviewer: status === "Pending" ? "" : user.uid,
      reviewReason: status === "Rejected" ? "Demonstration review reason" : "",
      verifiedAt: status === "Pending" ? null : FieldValue.serverTimestamp(),
      version: 1,
      lastOperation: operation,
      action: "create",
    });
    batch.set(db.doc(`audit/${operation}`), {
      closureId: id,
      actor: user.uid,
      at: FieldValue.serverTimestamp(),
      version: 1,
      action: "create",
    });
  }
  for (let g = 0; g < 5; g++) {
    const id = `demo-group-${g}`;
    batch.set(db.doc(`reportGroups/${id}`), {
      road: `Reported demonstration road ${g + 1}`,
      roadKey: `reported demonstration road ${g + 1}`,
      sections: ["Northbound sample section"],
      count: 2,
      threshold: 3,
      status: "Open",
      firstAt: FieldValue.serverTimestamp(),
      lastAt: FieldValue.serverTimestamp(),
      reachedAt: null,
      handledBy: "",
      handledAt: null,
      closureId: "",
    });
    for (let r = 0; r < 2; r++)
      batch.set(db.doc(`reports/${id}-${r}`), {
        groupId: id,
        road: `Reported demonstration road ${g + 1}`,
        section: "Northbound sample section",
        note: "",
        createdAt: FieldValue.serverTimestamp(),
      });
  }
  await batch.commit();
  console.log(
    "Seeded 50 records and 10 driver reports in 5 groups. Local-only login: admin@example.test / Local-demo-only-123!",
  );
} else if (action === "export") {
  const path =
    arg ||
    `../backups/closures-${new Date().toISOString().replaceAll(":", "-")}.json`;
  const collections = {};
  for (const name of COLLECTIONS) {
    const s = await db.collection(name).get();
    collections[name] = Object.fromEntries(
      s.docs.map((d) => [d.id, encode(d.data())]),
    );
  }
  await mkdir(dirname(path), { recursive: true });
  await writeFile(
    path,
    JSON.stringify(
      { format: 1, exportedAt: new Date().toISOString(), collections },
      null,
      2,
    ),
  );
  console.log(
    `Exported ${Object.keys(collections.closures).length} records and audit metadata to ${path}`,
  );
} else if (action === "restore") {
  if (!arg)
    throw Error(
      "Pass export file. Restore into an isolated test project/emulator first.",
    );
  if (
    !process.env.FIRESTORE_EMULATOR_HOST &&
    process.env.CONFIRM_RESTORE !== process.env.GCLOUD_PROJECT
  )
    throw Error(
      "Production restore requires CONFIRM_RESTORE equal to GCLOUD_PROJECT.",
    );
  const data = JSON.parse(await readFile(arg, "utf8"));
  if (data.format !== 1) throw Error("Unsupported export format");
  const began = Date.now();
  let count = 0;
  for (const name of COLLECTIONS)
    for (const [id, value] of Object.entries(data.collections[name] ?? {})) {
      await db.doc(`${name}/${id}`).set(decode(value));
      count++;
    }
  for (const name of COLLECTIONS)
    for (const [id, value] of Object.entries(data.collections[name] ?? {})) {
      const actual = encode((await db.doc(`${name}/${id}`).get()).data());
      if (JSON.stringify(sort(actual)) !== JSON.stringify(sort(value)))
        throw Error(`Restore verification failed: ${name}/${id}`);
    }
  console.log(
    `Restored and verified ${count} documents, including IDs, states and timestamps, in ${Date.now() - began}ms. Unrelated target documents were not removed.`,
  );
} else
  throw Error(
    "Usage: node scripts/manage.mjs admin UID | seed | seed-demo | export [path] | restore path",
  );
function sort(v) {
  if (Array.isArray(v)) return v.map(sort);
  if (v && typeof v === "object")
    return Object.fromEntries(
      Object.keys(v)
        .sort()
        .map((k) => [k, sort(v[k])]),
    );
  return v;
}
