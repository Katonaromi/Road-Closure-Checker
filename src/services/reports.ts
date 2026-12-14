import {
  collection,
  doc,
  getDocsFromServer,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import { auth, db, deadline } from "./firebase";
import {
  checkReport,
  type ReportGroup,
  type ReportInput,
} from "../domain/reports";
export type ReportResult = {
  count: number;
  threshold: number;
  forwarded: boolean;
};
/** Anonymous driver report, sent to the trusted submitReport function. */
export async function sendReport(input: ReportInput): Promise<ReportResult> {
  const url = import.meta.env.VITE_REPORTS_URL;
  if (!url) throw new Error("Report service is not configured. See README.");
  const errors = checkReport(input);
  if (Object.keys(errors).length) throw new Error("Correct the report fields.");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8500);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        road: input.road.trim(),
        section: input.section.trim(),
        note: input.note.trim(),
      }),
      signal: controller.signal,
      cache: "no-store",
    });
    const result = await response.json();
    if (
      !response.ok ||
      !Number.isInteger(result.count) ||
      !Number.isInteger(result.threshold)
    )
      throw Error();
    return result;
  } catch {
    throw new Error("Report not sent. Check the connection and retry.");
  } finally {
    clearTimeout(timer);
  }
}
/** Administrator view of report groups, most reported first. */
export async function listReportGroups(): Promise<ReportGroup[]> {
  const s = await deadline(getDocsFromServer(collection(db, "reportGroups")));
  return s.docs
    .map((d) => {
      const x = d.data();
      for (const k of ["firstAt", "lastAt", "reachedAt", "handledAt"])
        x[k] = x[k]?.toMillis?.() ?? null;
      return { ...x, id: d.id } as ReportGroup;
    })
    .sort((a, b) => b.count - a.count || (b.lastAt ?? 0) - (a.lastAt ?? 0));
}
/** Mark an open group as handled (closure created) or dismissed. */
export async function resolveReportGroup(
  id: string,
  status: "Handled" | "Dismissed",
  closureId = "",
) {
  const user = auth.currentUser;
  if (!user) throw new Error("Administrator sign-in required.");
  await deadline(
    updateDoc(doc(db, "reportGroups", id), {
      status,
      handledBy: user.uid,
      handledAt: serverTimestamp(),
      closureId,
    }),
  );
}
