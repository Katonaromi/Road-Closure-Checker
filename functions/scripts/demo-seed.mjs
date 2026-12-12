export function assertLocalDemo(env) {
  if (
    env.GCLOUD_PROJECT !== "demo-road-closure" ||
    env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:8080" ||
    env.FIREBASE_AUTH_EMULATOR_HOST !== "127.0.0.1:9099"
  )
    throw Error(
      "Demo seed requires demo-road-closure and loopback Auth/Firestore emulators. Refusing to seed another target.",
    );
}
export function demoRecords(now, uid) {
  const descriptions = [
    [
      "DEMO - King Fahd Road",
      "Northbound near the sample campus entrance",
      "Approved",
      -1,
      48,
    ],
    [
      "DEMO - Prince Mohammed Road",
      "Eastbound demonstration intersection",
      "Approved",
      -1,
      48,
    ],
    [
      "DEMO - Corniche Road",
      "Southbound sample maintenance section",
      "Approved",
      -1,
      48,
    ],
    [
      "DEMO - Review example",
      "Unpublished record awaiting source review",
      "Pending",
      -1,
      48,
    ],
    [
      "DEMO - Future example",
      "Scheduled demonstration; not active yet",
      "Approved",
      24,
      48,
    ],
    [
      "DEMO - Expired example",
      "Finished demonstration; not active",
      "Approved",
      -48,
      -24,
    ],
  ];
  return descriptions.map(([road, section, status, start, end], i) => ({
    id: `local-demo-${i + 1}`,
    road,
    section,
    reason:
      "Fictional road maintenance for the local university demo. Not real road information.",
    source:
      "LOCAL DEMONSTRATION FIXTURE - invented scenario, not an official closure feed",
    lat: 26.4207 + i * 0.002,
    lng: 50.0888 + i * 0.001,
    start: now + start * 3600000,
    end: now + end * 3600000,
    status,
    deleted: false,
    creator: uid,
    reviewer: status === "Pending" ? "" : uid,
    reviewReason: "",
    version: 1,
    lastOperation: `local-demo-seed-${i + 1}`,
    action: "create",
  }));
}
