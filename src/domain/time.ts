/** Firestore timestamp range (0001 through 9999), represented as UTC millis. */
export const MIN_TIME = -62135596800000,
  MAX_TIME = 253402300800000;
export const validTime = (n: number) =>
  Number.isFinite(n) && n >= MIN_TIME && n < MAX_TIME;
export function saudiInput(n: number) {
  return new Date(n + 3 * 3600000).toISOString().slice(0, -1);
}
export function parseSaudiInput(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?$/.test(value))
    return NaN;
  const n = Date.parse(value + "+03:00");
  if (!validTime(n)) return NaN;
  // Date.parse normalizes dates such as February 30; reject those explicitly.
  const normalized =
    value.length === 16
      ? value + ":00.000"
      : value.includes(".")
        ? value.padEnd(23, "0")
        : value + ".000";
  return saudiInput(n) === normalized ? n : NaN;
}
