import { closureStore } from "./store";
import { publicProjection, type StoredPublicFields } from "./publicProjection";
import { checkReport, groupId, roadKey, REPORT_THRESHOLD } from "./reports";
import { onRequest } from "firebase-functions/v2/https";
export const publicClosures = onRequest(
  { cors: true, maxInstances: 5, timeoutSeconds: 8 },
  async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (req.method !== "GET") {
      res.status(405).json({ error: "GET required" });
      return;
    }
    try {
      const snapshot = await (
        await closureStore()
      )
        .collection("closures")
        .where("status", "==", "Approved")
        .get();
      const closures = snapshot.docs.flatMap((doc) => {
        const projected = publicProjection(
          doc.id,
          doc.data() as StoredPublicFields,
        );
        return projected ? [projected] : [];
      });
      res.json({ closures, serverTime: Date.now() });
    } catch {
      res.status(503).json({ error: "Closure data unavailable. Retry." });
    }
  },
);
/**
 * Anonymous driver report of a closed road. Reports are grouped by road; when a
 * group reaches REPORT_THRESHOLD it is forwarded to the administrators' list.
 * No location, account or device identifier is stored.
 */
export const submitReport = onRequest(
  { cors: true, maxInstances: 5, timeoutSeconds: 8 },
  async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (req.method !== "POST") {
      res.status(405).json({ error: "POST required" });
      return;
    }
    const checked = checkReport(req.body);
    if ("errors" in checked) {
      res.status(400).json({ errors: checked.errors });
      return;
    }
    const { road, section, note } = checked.report;
    try {
      const db = await closureStore();
      const { FieldValue } = await import("firebase-admin/firestore");
      const group = db.doc(`reportGroups/${groupId(road)}`);
      const count = await db.runTransaction(async (tx) => {
        const old = (await tx.get(group)).data();
        const open = old?.status === "Open";
        const next = open ? (old.count as number) + 1 : 1;
        const sections: string[] = open ? old.sections : [];
        tx.set(group, {
          road: open ? old.road : road,
          roadKey: roadKey(road),
          sections: sections.includes(section)
            ? sections
            : [...sections, section].slice(-5),
          count: next,
          threshold: REPORT_THRESHOLD,
          status: "Open",
          firstAt: open ? old.firstAt : FieldValue.serverTimestamp(),
          lastAt: FieldValue.serverTimestamp(),
          reachedAt:
            open && old.reachedAt
              ? old.reachedAt
              : next >= REPORT_THRESHOLD
                ? FieldValue.serverTimestamp()
                : null,
          handledBy: "",
          handledAt: null,
          closureId: "",
        });
        tx.set(db.collection("reports").doc(), {
          groupId: group.id,
          road,
          section,
          note,
          createdAt: FieldValue.serverTimestamp(),
        });
        return next;
      });
      res.json({
        count,
        threshold: REPORT_THRESHOLD,
        forwarded: count >= REPORT_THRESHOLD,
      });
    } catch {
      res.status(503).json({ error: "Report service unavailable. Retry." });
    }
  },
);
