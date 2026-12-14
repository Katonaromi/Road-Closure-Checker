import { test, expect } from "@playwright/test";
test("configuration failures are explicit, manual browsing and admin remain accessible", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "A clearer view of road closures." }),
  ).toBeVisible();
  await expect(page.getByText("Map configuration needed")).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry data" })).toBeVisible();
  await expect(
    page.getByText("Alerts disabled", { exact: false }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page
    .getByRole("button", { name: "Use my location", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Location explanation" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page
    .getByRole("button", { name: "Administrator", exact: true })
    .click();
  await expect(page.getByLabel("Email", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Sign in", exact: true }),
  ).toBeVisible();
});
test("textual active data, local alerts, suppression and backend privacy", async ({
  page,
  context,
}) => {
  const now = Date.now();
  const item = {
    id: "fixture-one",
    road: "Test road",
    section: "Northbound",
    reason: "Works",
    source: "Demo fixture",
    lat: 26.4207,
    lng: 50.0888,
    verifiedAt: now,
  };
  const requests: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/test-closures"))
      requests.push(r.url() + (r.postData() || ""));
  });
  await page.route("**/api/test-closures", (r) =>
    r.fulfill({ json: { closures: [item], serverTime: Date.now() } }),
  );
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({
    latitude: 26.4207,
    longitude: 50.0888,
    accuracy: 20,
  });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Test road", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Demo fixture", { exact: true })).toBeVisible();
  await expect(page.getByText(/Saudi time/).first()).toBeVisible();
  await page
    .getByRole("button", { name: "Enable proximity alerts", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page
    .getByRole("button", { name: "Continue and request location" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Nearby: Test road" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Dismiss", exact: true }).click();
  await context.setGeolocation({
    latitude: 26.42071,
    longitude: 50.0888,
    accuracy: 20,
  });
  await expect(
    page.getByRole("heading", { name: "Nearby: Test road" }),
  ).toHaveCount(0);
  expect(requests.length).toBeGreaterThan(0);
  expect(
    requests.every((r) => r === "http://127.0.0.1:5173/api/test-closures"),
  ).toBe(true);
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage).filter((k) => /location|position|gps/i.test(k)),
    ),
  ).toEqual([]);
  await page
    .getByRole("button", { name: "Disable location", exact: true })
    .click();
  await expect(
    page.getByText("Location disabled", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Alerts disabled", { exact: false }),
  ).toBeVisible();
});
test("database read failure clears textual records and retries successfully", async ({
  page,
}) => {
  let failed = false;
  const now = Date.now();
  await page.route("**/api/test-closures", (r) =>
    failed
      ? r.fulfill({ status: 503, json: { error: "Unavailable" } })
      : r.fulfill({
          json: {
            serverTime: Date.now(),
            closures: [
              {
                id: "fixture",
                road: "Recovery road",
                section: "East",
                reason: "Work",
                source: "Demo",
                lat: 0,
                lng: 0,
                verifiedAt: now,
              },
            ],
          },
        }),
  );
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Recovery road", exact: true }),
  ).toBeVisible();
  failed = true;
  await page
    .getByRole("button", { name: "Refresh closures", exact: true })
    .click();
  await expect(page.getByRole("button", { name: "Retry data" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Recovery road", exact: true }),
  ).toHaveCount(0);
  failed = false;
  await page.getByRole("button", { name: "Retry data" }).click();
  await expect(
    page.getByRole("heading", { name: "Recovery road", exact: true }),
  ).toBeVisible();
});

test("administrator draft survives public view navigation", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Administrator", exact: true })
    .click();
  await page.getByLabel("Email", { exact: true }).fill("draft@example.test");
  await page.getByRole("button", { name: "Public map", exact: true }).click();
  await expect(page.getByLabel("Email", { exact: true })).not.toBeVisible();
  await page
    .getByRole("button", { name: "Administrator", exact: true })
    .click();
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue(
    "draft@example.test",
  );
});

test("leaving and reentering proximity replaces an undismissed alert instead of duplicating it", async ({
  page,
  context,
}) => {
  const now = Date.now();
  await page.route("**/api/test-closures", (r) =>
    r.fulfill({
      json: {
        serverTime: Date.now(),
        closures: [
          {
            id: "rearm",
            road: "Rearm road",
            section: "North",
            reason: "Work",
            source: "Demo",
            lat: 26.4207,
            lng: 50.0888,
            verifiedAt: now,
          },
        ],
      },
    }),
  );
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({
    latitude: 26.4207,
    longitude: 50.0888,
    accuracy: 20,
  });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Enable proximity alerts", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Continue and request location" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Nearby: Rearm road" }),
  ).toHaveCount(1);
  await context.setGeolocation({
    latitude: 26.4407,
    longitude: 50.0888,
    accuracy: 20,
  });
  // Wait for the watch callback; marker/status can remain valid outside the radius.
  await page.waitForTimeout(400);
  await context.setGeolocation({
    latitude: 26.4207,
    longitude: 50.0888,
    accuracy: 20,
  });
  await page.waitForTimeout(400);
  await expect(
    page.getByRole("heading", { name: "Nearby: Rearm road" }),
  ).toHaveCount(1);
});

test("closures have no end date and stay listed until removed", async ({
  page,
}) => {
  const now = Date.now();
  let requests = 0;
  await page.clock.install({ time: new Date(now) });
  await page.route("**/api/test-closures", (r) => {
    requests++;
    return r.fulfill({
      json: {
        serverTime: now,
        closures: [
          {
            id: "stay",
            road: "Long road",
            section: "East",
            reason: "Work",
            source: "Demo",
            lat: 0,
            lng: 0,
            verifiedAt: now,
          },
        ],
      },
    });
  });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Long road", exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/Starts|Ends/)).toHaveCount(0);
  const fetched = requests;
  await page.clock.fastForward(30000);
  await expect(
    page.getByRole("heading", { name: "Long road", exact: true }),
  ).toBeVisible();
  expect(requests).toBeGreaterThanOrEqual(fetched);
});

test("drivers report a closed road and see the threshold progress", async ({
  page,
}) => {
  const bodies: unknown[] = [];
  await page.route("**/api/test-closures", (r) =>
    r.fulfill({ json: { serverTime: Date.now(), closures: [] } }),
  );
  await page.route("**/api/test-reports", (r) => {
    bodies.push(r.request().postDataJSON());
    const count = bodies.length;
    return r.fulfill({ json: { count, threshold: 3, forwarded: count >= 3 } });
  });
  await page.goto("/");
  const box = page.getByRole("region", { name: "Report a closed road" });
  await box.getByRole("button", { name: "Report a closed road" }).click();
  for (let i = 1; i <= 3; i++) {
    await box.getByLabel("Road name").fill("Test Road");
    await box.getByLabel("Section / direction").fill("North");
    await box.getByRole("button", { name: "Send report" }).click();
    if (i < 3) await expect(box.getByText(`${i} of 3 reports`)).toBeVisible();
  }
  await expect(
    box.getByText(/sent to the administrators for review/),
  ).toBeVisible();
  expect(bodies[0]).toEqual({ road: "Test Road", section: "North", note: "" });
});

test("location expires and foreground exit stops the watch; return requests fresh data and a new fix", async ({
  page,
}) => {
  await page.clock.install();
  let requests = 0;
  await page.route("**/api/test-closures", (r) => {
    requests++;
    return r.fulfill({ json: { serverTime: Date.now(), closures: [] } });
  });
  await page.addInitScript(() => {
    const state = {
      starts: 0,
      stops: 0,
      success: null as null | ((p: unknown) => void),
    };
    Object.defineProperty(window, "locationFixture", { value: state });
    Object.defineProperty(navigator, "geolocation", {
      value: {
        watchPosition(success: (p: unknown) => void) {
          state.starts++;
          state.success = success;
          return state.starts;
        },
        clearWatch() {
          state.stops++;
          state.success = null;
        },
      },
    });
  });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Use my location", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Continue and request location" })
    .click();
  await page.evaluate(() => {
    const f = (window as any).locationFixture;
    f.success({
      coords: { latitude: 0, longitude: 0, accuracy: 20 },
      timestamp: Date.now(),
    });
  });
  await expect(
    page.getByText("Location available", { exact: true }),
  ).toBeVisible();
  await page.clock.fastForward(31000);
  await expect(
    page.getByText("Location unavailable — stale fix", { exact: true }),
  ).toBeVisible();
  const before = await page.evaluate(
    () => (window as any).locationFixture.starts,
  );
  const fetched = requests;
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      value: true,
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(
    page.getByText("Location suspended", { exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => (window as any).locationFixture.stops),
  ).toBeGreaterThan(0);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      value: false,
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect
    .poll(() => page.evaluate(() => (window as any).locationFixture.starts))
    .toBeGreaterThan(before);
  await expect.poll(() => requests).toBeGreaterThan(fetched);
  await expect(
    page.getByText("Location unavailable — waiting for an acceptable fix", {
      exact: true,
    }),
  ).toBeVisible();
});
