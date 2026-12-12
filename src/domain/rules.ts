import { validTime } from "./time";
export type Input = {
  road: string;
  section: string;
  reason: string;
  source: string;
  lat: number;
  lng: number;
  start: number;
  end: number;
};
export type Closure = Input & {
  id: string;
  status: "Pending" | "Approved" | "Rejected" | "Closed";
  deleted: boolean;
  verifiedAt: number | null;
  version: number;
  creator: string;
  createdAt: number;
  modifiedAt: number;
  reviewer: string;
  reviewReason: string;
  lastOperation: string;
  action: string;
};
export type PublicClosure = Input & { id: string; verifiedAt: number };
export type Fix = { lat: number; lng: number; accuracy: number; time: number };
export function validate(x: Input) {
  const errors: Record<string, string> = {};
  for (const [k, max] of Object.entries({
    road: 100,
    section: 150,
    reason: 500,
    source: 250,
  })) {
    const v = x[k as keyof Input];
    if (typeof v !== "string" || !v.trim() || [...v.trim()].length > max)
      errors[k] = `Required, at most ${max} characters`;
  }
  for (const [k, max] of [
    ["lat", 90],
    ["lng", 180],
  ] as const)
    if (!Number.isFinite(x[k]) || Math.abs(x[k]) > max)
      errors[k] = `Enter a number between -${max} and ${max}`;
  for (const k of ["start", "end"] as const)
    if (!validTime(x[k]))
      errors[k] = "Enter a valid date and time (years 0001–9999)";
  if (x.end <= x.start) errors.end = "End must be later than start";
  return errors;
}
export const active = (
  c: { status: string; deleted: boolean; start: number; end: number },
  now: number,
) => c.status === "Approved" && !c.deleted && c.start <= now && now < c.end;
export function acceptableFix(f: Fix | null, now: number): f is Fix {
  return (
    !!f &&
    Number.isFinite(f.lat) &&
    Math.abs(f.lat) <= 90 &&
    Number.isFinite(f.lng) &&
    Math.abs(f.lng) <= 180 &&
    Number.isFinite(f.accuracy) &&
    f.accuracy >= 0 &&
    f.accuracy <= 100 &&
    Number.isFinite(f.time) &&
    now - f.time >= 0 &&
    now - f.time <= 30000
  );
}
export function distance(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
) {
  const r = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
    Math.cos(a.lat * r) *
      Math.cos(b.lat * r) *
      Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return (
    Math.round(
      6371000 *
        2 *
        Math.atan2(Math.sqrt(Math.min(1, h)), Math.sqrt(Math.max(0, 1 - h))) *
        1e6,
    ) / 1e6
  );
}
export function evaluate(
  closures: PublicClosure[],
  fix: Fix | null,
  now: number,
  age: number,
  enabled: boolean,
  foreground: boolean,
  failed: boolean,
  seen: Set<string>,
) {
  if (
    !enabled ||
    !foreground ||
    failed ||
    age > 120000 ||
    age < 0 ||
    !acceptableFix(fix, now)
  )
    return [];
  return closures.flatMap((c) => {
    const d = distance(fix, c);
    if (d > 600) seen.delete(c.id);
    if (d <= 500 && !seen.has(c.id)) {
      seen.add(c.id);
      return [{ closure: c, distance: d }];
    }
    return [];
  });
}
export const saudi = (n: number) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Riyadh",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(n) + " (Saudi time)";
