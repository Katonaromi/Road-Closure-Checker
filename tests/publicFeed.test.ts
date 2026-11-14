import { afterEach, it, expect, vi } from "vitest";
import { fetchPublic } from "../src/services/publicFeed";
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it("sends a coordinate-free GET and requests uncached data", async () => {
  vi.stubEnv("VITE_PUBLIC_CLOSURES_URL", "https://example.test/closures");
  const fetch = vi
    .fn()
    .mockResolvedValue({
      ok: true,
      json: async () => ({ closures: [], serverTime: 1000 }),
    });
  vi.stubGlobal("fetch", fetch);
  expect(await fetchPublic()).toEqual({ closures: [], serverTime: 1000 });
  const [url, options] = fetch.mock.calls[0];
  expect(url).toBe("https://example.test/closures");
  expect(options.cache).toBe("no-store");
  expect(options.body).toBeUndefined();
});
it("rejects malformed snapshots and non-success responses with an actionable error", async () => {
  vi.stubEnv("VITE_PUBLIC_CLOSURES_URL", "https://example.test/closures");
  for (const result of [
    { ok: false },
    {
      ok: true,
      json: async () => ({ closures: [{ id: "broken" }], serverTime: 1000 }),
    },
    { ok: true, json: async () => ({ closures: [] }) },
  ]) {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(result));
    await expect(fetchPublic()).rejects.toThrow(
      "Check the connection and service configuration, then retry",
    );
  }
});
it("does not issue a request when unconfigured", async () => {
  vi.stubEnv("VITE_PUBLIC_CLOSURES_URL", "");
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  await expect(fetchPublic()).rejects.toThrow("not configured");
  expect(fetch).not.toHaveBeenCalled();
});
