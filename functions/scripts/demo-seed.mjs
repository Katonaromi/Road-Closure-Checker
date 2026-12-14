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
    ],
    [
      "DEMO - Prince Mohammed Road",
      "Eastbound demonstration intersection",
      "Approved",
    ],
    [
      "DEMO - Corniche Road",
      "Southbound sample maintenance section",
      "Approved",
    ],
    [
      "DEMO - Review example",
      "Unpublished record awaiting source review",
      "Pending",
    ],
    ["DEMO - Closed example", "Reopened road; no longer active", "Closed"],
    ["DEMO - Rejected example", "Source could not be confirmed", "Rejected"],
  ];
  return descriptions.map(([road, section, status], i) => ({
    id: `local-demo-${i + 1}`,
    road,
    section,
    reason:
      "Fictional road maintenance for the local university demo. Not real road information.",
    source:
      "LOCAL DEMONSTRATION FIXTURE - invented scenario, not an official closure feed",
    lat: 26.4207 + i * 0.002,
    lng: 50.0888 + i * 0.001,
    status,
    deleted: false,
    creator: uid,
    reviewer: status === "Pending" ? "" : uid,
    reviewReason: status === "Rejected" ? "Demonstration review reason" : "",
    version: 1,
    lastOperation: `local-demo-seed-${i + 1}`,
    action: "create",
  }));
}

/** Fictional driver reports: one road reached the threshold, one has not. */
export function demoReports() {
  return [
    {
      road: "DEMO - Abu Bakr Al-Siddiq Road",
      section: "Southbound near the sample exit",
      count: 3,
    },
    {
      road: "DEMO - Dhahran Street",
      section: "Westbound demonstration lane",
      count: 1,
    },
  ];
}
