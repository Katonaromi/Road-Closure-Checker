import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { publicProjection, type StoredPublicFields } from "./publicProjection";
import { onRequest } from "firebase-functions/v2/https";
initializeApp();
export const publicClosures = onRequest(
  { cors: true, maxInstances: 5, timeoutSeconds: 8 },
  async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (req.method !== "GET") {
      res.status(405).json({ error: "GET required" });
      return;
    }
    try {
      const snapshot = await getFirestore()
        .collection("closures")
        .where("status", "==", "Approved")
        .get();
      // Calibrate after the read so database latency cannot delay client expiration.
      const now = Date.now();
      const closures = snapshot.docs.flatMap((doc) => {
        const projected = publicProjection(
          doc.id,
          doc.data() as StoredPublicFields,
          now,
        );
        return projected ? [projected] : [];
      });
      res.json({ closures, serverTime: now });
    } catch {
      res.status(503).json({ error: "Closure data unavailable. Retry." });
    }
  },
);
