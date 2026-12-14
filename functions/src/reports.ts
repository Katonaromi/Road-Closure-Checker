import { createHash } from "node:crypto";
/** Number of driver reports for one road that forwards it to the administrators. */
export const REPORT_THRESHOLD = 3;
export type ReportInput = { road: string; section: string; note: string };
const limits = { road: 100, section: 150, note: 300 } as const;
const clean = (v: unknown) =>
  typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
/** Returns the cleaned report, or a map of field errors. */
export function checkReport(
  body: unknown,
): { report: ReportInput } | { errors: Record<string, string> } {
  const b = (body && typeof body === "object" ? body : {}) as Record<
    string,
    unknown
  >;
  const report = {
    road: clean(b.road),
    section: clean(b.section),
    note: clean(b.note),
  };
  const errors: Record<string, string> = {};
  for (const k of ["road", "section"] as const)
    if (!report[k] || [...report[k]].length > limits[k])
      errors[k] = `Required, at most ${limits[k]} characters`;
  if ([...report.note].length > limits.note)
    errors.note = `At most ${limits.note} characters`;
  const extra = Object.keys(b).filter(
    (k) => !["road", "section", "note"].includes(k),
  );
  if (extra.length) errors.form = "Unexpected fields: " + extra.join(", ");
  return Object.keys(errors).length ? { errors } : { report };
}
/** Reports for the same road (ignoring case and spacing) are grouped together. */
export const roadKey = (road: string) => clean(road).toLocaleLowerCase("en-US");
export const groupId = (road: string) =>
  createHash("sha256").update(roadKey(road)).digest("hex").slice(0, 32);
