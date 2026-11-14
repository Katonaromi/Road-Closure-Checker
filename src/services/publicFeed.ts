import { validate, type PublicClosure } from "../domain/rules";
export async function fetchPublic(): Promise<{
  closures: PublicClosure[];
  serverTime: number;
}> {
  const url = import.meta.env.VITE_PUBLIC_CLOSURES_URL;
  if (!url)
    throw new Error("Public data service is not configured. See README.");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8500);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      cache: "no-store",
    });
    if (!response.ok) throw Error();
    const result = await response.json();
    if (
      !Number.isFinite(result.serverTime) ||
      !Array.isArray(result.closures) ||
      result.closures.some(
        (c: PublicClosure) =>
          !c ||
          typeof c.id !== "string" ||
          !c.id ||
          !Number.isFinite(c.verifiedAt) ||
          Object.keys(validate(c)).length > 0,
      )
    )
      throw Error();
    return result;
  } catch {
    throw new Error(
      "Closure data unavailable. Check the connection and service configuration, then retry.",
    );
  } finally {
    clearTimeout(timer);
  }
}
