export type ReportInput = { road: string; section: string; note: string };
export type ReportGroup = {
  id: string;
  road: string;
  sections: string[];
  count: number;
  threshold: number;
  status: "Open" | "Handled" | "Dismissed";
  firstAt: number | null;
  lastAt: number | null;
  reachedAt: number | null;
  handledBy: string;
  handledAt: number | null;
  closureId: string;
};
const limits = { road: 100, section: 150, note: 300 } as const;
export function checkReport(x: ReportInput) {
  const errors: Record<string, string> = {};
  for (const k of ["road", "section"] as const) {
    const v = x[k].trim();
    if (!v || [...v].length > limits[k])
      errors[k] = `Required, at most ${limits[k]} characters`;
  }
  if ([...x.note.trim()].length > limits.note)
    errors.note = `At most ${limits.note} characters`;
  return errors;
}
/** Groups that reached the threshold and still wait for an administrator. */
export const forwarded = (g: ReportGroup) =>
  g.status === "Open" && g.count >= g.threshold;
