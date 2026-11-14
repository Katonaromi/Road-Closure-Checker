export function startupPolicy(parent = {}) {
  const seconds = Number(parent.ROAD_CLOSURE_DISCOVERY_TIMEOUT_SECONDS ?? 120);
  if (!Number.isInteger(seconds) || seconds < 30 || seconds > 600)
    throw Error(
      "ROAD_CLOSURE_DISCOVERY_TIMEOUT_SECONDS must be an integer between 30 and 600.",
    );
  return {
    discoverySeconds: seconds,
    publicTimeoutMs: Math.max(600000, seconds * 2000 + 120000),
    probeTimeoutMs: 10000,
  };
}
const publicKeys = [
  "id",
  "road",
  "section",
  "reason",
  "source",
  "lat",
  "lng",
  "start",
  "end",
  "verifiedAt",
];
export function validSnapshot(data, expectedIds) {
  if (
    !data ||
    !Number.isFinite(data.serverTime) ||
    !Array.isArray(data.closures)
  )
    return false;
  if (
    !data.closures.every(
      (c) =>
        c &&
        typeof c.id === "string" &&
        c.id.length > 0 &&
        Object.keys(c).every((k) => publicKeys.includes(k)) &&
        ["road", "section", "reason", "source"].every(
          (k) => typeof c[k] === "string" && c[k].trim(),
        ) &&
        Number.isFinite(c.lat) &&
        Math.abs(c.lat) <= 90 &&
        Number.isFinite(c.lng) &&
        Math.abs(c.lng) <= 180 &&
        [c.start, c.end, c.verifiedAt].every(Number.isFinite) &&
        c.start <= data.serverTime &&
        data.serverTime < c.end,
    )
  )
    return false;
  const ids = data.closures.map((c) => c.id);
  return (
    new Set(ids).size === ids.length &&
    (!expectedIds ||
      (ids.length === expectedIds.length &&
        expectedIds.every((id) => ids.includes(id))))
  );
}
export function functionFailureLine(line) {
  const plain = line.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "");
  return /Failed to load function definitions? from source|Cannot determine backend specification|Functions codebase could not be analyzed successfully|Failed to generate manifest from function source/i.test(
    plain,
  )
    ? plain.trim()
    : null;
}
/** CLI can stay alive after discovery fails. Inspect both streams, including split lines. */
export function failureMonitor(onFailure) {
  let partial = "",
    reported = false;
  return {
    push(chunk) {
      if (reported) return;
      partial += chunk;
      const lines = partial.split(/\r?\n/);
      partial = lines.pop() ?? "";
      for (const line of [...lines, partial]) {
        const failed = functionFailureLine(line);
        if (failed) {
          reported = true;
          onFailure(failed);
          return;
        }
      }
      partial = partial.slice(-8192);
    },
  };
}
export async function waitForPublicSnapshot(
  url,
  {
    timeoutMs = 600000,
    probeTimeoutMs = 10000,
    intervalMs = 500,
    expectedIds,
    shouldStop = () => false,
    onProgress = () => {},
  } = {},
) {
  const began = Date.now();
  let last = "No successful response yet";
  let lastReport = began;
  while (Date.now() - began < timeoutMs && !shouldStop()) {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(
          Math.min(
            probeTimeoutMs,
            Math.max(1, timeoutMs - (Date.now() - began)),
          ),
        ),
        cache: "no-store",
      });
      if (response.ok) {
        const data = await response.json();
        if (validSnapshot(data, expectedIds)) return data;
        last = "HTTP 200 with missing/invalid public closure data";
      } else last = `HTTP ${response.status}`;
    } catch (error) {
      last = error.message;
    }
    if (Date.now() - lastReport >= 15000) {
      onProgress(
        `Waiting for publicClosures (${Math.round((Date.now() - began) / 1000)}s): ${last}`,
      );
      lastReport = Date.now();
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw Error(
    `publicClosures did not return ${expectedIds ? "the seeded demo records" : "valid public data"}. Last result: ${last}. Check work/local-demo/firebase-emulators.log; the emulator dashboard alone is not a readiness check.`,
  );
}
