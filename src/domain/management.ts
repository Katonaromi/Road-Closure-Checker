import type { Closure, Input } from "./rules";
export type Action =
  "create" | "edit" | "approve" | "reject" | "close" | "delete";
/** Copy only approved input fields; management metadata never comes from a form. */
export function cleanInput(x: Input): Input {
  return {
    road: x.road.trim(),
    section: x.section.trim(),
    reason: x.reason.trim(),
    source: x.source.trim(),
    lat: x.lat,
    lng: x.lng,
    start: x.start,
    end: x.end,
  };
}
export function actionError(
  record: Pick<Closure, "status" | "deleted" | "end">,
  action: Action,
  reason: string | undefined,
  now: number,
): string | null {
  if (record.deleted) return "This record was removed. Reload records.";
  if (
    action === "edit" &&
    !["Pending", "Rejected", "Approved"].includes(record.status)
  )
    return "Closed records cannot be edited.";
  if (
    (action === "approve" || action === "reject") &&
    record.status !== "Pending"
  )
    return "Only Pending records can be reviewed. Reload records.";
  if (action === "approve" && record.end <= now)
    return "An expired record cannot be approved. Edit its time window first.";
  if (
    action === "reject" &&
    (!reason?.trim() || [...reason.trim()].length > 500)
  )
    return "Enter a rejection reason of 1–500 characters.";
  if (action === "close" && record.status !== "Approved")
    return "Only Approved records can be closed.";
  return null;
}
