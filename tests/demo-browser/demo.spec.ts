import { test, expect } from "@playwright/test";
import { demoRecords } from "../../functions/scripts/demo-seed.mjs";
import { publicProjection } from "../../functions/src/publicProjection";
import { endpoint } from "../../scripts/demo-config.mjs";
test("local demo renders the seeded public text view without a Google Maps key", async ({
  page,
}, info) => {
  const now = Date.now();
  const closures = demoRecords(now, "demo-admin").flatMap((c) => {
    const dto = publicProjection(
      c.id,
      {
        ...c,
        start: { toMillis: () => c.start },
        end: { toMillis: () => c.end },
        verifiedAt: { toMillis: () => now },
      },
      now,
    );
    return dto ? [dto] : [];
  });
  const mapsRequests: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("maps.googleapis.com")) mapsRequests.push(r.url());
  });
  await page.route(endpoint, (r) =>
    r.fulfill({ json: { closures, serverTime: Date.now() } }),
  );
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Map optional for this local demo" }),
  ).toBeVisible();
  await expect(
    page.getByRole("complementary", { name: "Local demo information" }),
  ).toBeVisible();
  for (const name of [
    "DEMO - King Fahd Road",
    "DEMO - Prince Mohammed Road",
    "DEMO - Corniche Road",
  ])
    await expect(
      page.getByRole("heading", { name, exact: true }),
    ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: /DEMO - (Review|Future|Expired) example/,
    }),
  ).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Retry data" })).toHaveCount(0);
  expect(mapsRequests).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: `work/demo-${info.project.name}.png`,
    fullPage: true,
  });
});
