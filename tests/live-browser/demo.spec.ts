import { test, expect } from "@playwright/test";
import { reportEndpoint } from "../../scripts/demo-config.mjs";
test("real demo UI signs in, validates, publishes, withdraws edits, closes and removes", async ({
  page,
}) => {
  // Three anonymous drivers report the same road, so it reaches the threshold.
  const reported = `DEMO - Reported road ${crypto.randomUUID().slice(0, 8)}`;
  for (const section of ["North", "North", "South"]) {
    const r = await page.request.post(reportEndpoint, {
      data: { road: reported, section, note: "" },
    });
    expect(r.ok()).toBe(true);
  }
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "DEMO - King Fahd Road", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Administrator", exact: true })
    .click();
  const admin = page.locator("section.admin");
  await admin.getByLabel("Email", { exact: true }).fill("admin@example.test");
  await admin
    .getByLabel("Password", { exact: true })
    .fill("Local-demo-only-123!");
  await admin.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    admin.getByRole("button", { name: "Submit as Pending" }),
  ).toBeVisible();
  await admin.getByRole("button", { name: "Submit as Pending" }).click();
  await expect(admin.locator('[aria-invalid="true"]')).toHaveCount(6);
  const road = `DEMO - Browser ${crypto.randomUUID().slice(0, 8)}`;
  const fields = {
    "Road name": road,
    "Affected section / direction": "Northbound test section",
    Reason: "Fictional browser test works",
    "Source description": "Automated local browser fixture",
    Latitude: "26.4207",
    Longitude: "50.0888",
  };
  for (const [label, value] of Object.entries(fields))
    await admin.getByLabel(label, { exact: true }).fill(value);
  // Switching public/admin views must retain this draft and uncertain-write state.
  await page.getByRole("button", { name: "Public map", exact: true }).click();
  await page
    .getByRole("button", { name: "Administrator", exact: true })
    .click();
  await expect(admin.getByLabel("Road name", { exact: true })).toHaveValue(
    road,
  );
  await admin.getByRole("button", { name: "Submit as Pending" }).click();
  const record = admin
    .locator("article")
    .filter({ has: page.getByRole("heading", { name: new RegExp(road) }) });
  await expect(record.getByRole("heading")).toContainText("Pending");
  await record.getByRole("button", { name: "Approve checked source" }).click();
  await expect(record.getByRole("heading")).toContainText("Approved");
  await page
    .getByRole("button", { name: "Refresh closures", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: road, exact: true }),
  ).toBeVisible();
  await record.getByRole("button", { name: "Edit", exact: true }).click();
  await admin
    .getByLabel("Affected section / direction", { exact: true })
    .fill("Revised fictional section");
  await admin.getByRole("button", { name: "Save as Pending" }).click();
  await expect(record.getByRole("heading")).toContainText("Pending");
  await page
    .getByRole("button", { name: "Refresh closures", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: road, exact: true }),
  ).toHaveCount(0);
  await record.getByRole("button", { name: "Approve checked source" }).click();
  await expect(record.getByRole("heading")).toContainText("Approved");
  page.once("dialog", (d) => d.dismiss());
  await record.getByRole("button", { name: "Close", exact: true }).click();
  await expect(record.getByRole("heading")).toContainText("Approved");
  page.once("dialog", (d) => d.accept());
  await record.getByRole("button", { name: "Close", exact: true }).click();
  await expect(record.getByRole("heading")).toContainText("Closed");
  page.once("dialog", (d) => d.accept());
  await record.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(record.getByRole("heading")).toContainText("Deleted");
  // Driver reports: a road at the threshold becomes a Pending closure.
  const reports = admin.getByRole("region", { name: "Driver reports" });
  const group = reports.locator("article").filter({ hasText: reported });
  await expect(group).toContainText("3 reports");
  await expect(reports).toContainText("DEMO - Dhahran Street (1 of 3)");
  await group
    .getByRole("button", { name: "Create closure from reports" })
    .click();
  await expect(admin.getByLabel("Road name", { exact: true })).toHaveValue(
    reported,
  );
  await expect(admin.getByLabel("Reason", { exact: true })).toHaveValue(
    "Road reported closed by 3 drivers",
  );
  await admin.getByLabel("Latitude", { exact: true }).fill("26.4300");
  await admin.getByLabel("Longitude", { exact: true }).fill("50.1000");
  await admin.getByRole("button", { name: "Submit as Pending" }).click();
  await expect(group).toHaveCount(0);
  await expect(
    admin.locator("article").filter({
      has: page.getByRole("heading", {
        name: `${reported} · Pending`,
      }),
    }),
  ).toHaveCount(1);
  await admin.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(
    admin.getByRole("button", { name: "Sign in", exact: true }),
  ).toBeVisible();
});

test("a driver reports a closed road anonymously and sees the count toward the threshold", async ({
  page,
}) => {
  await page.goto("/");
  const form = page.getByRole("region", { name: "Report a closed road" });
  await form.getByRole("button", { name: "Report a closed road" }).click();
  await form.getByRole("button", { name: "Send report" }).click();
  await expect(form.locator('[aria-invalid="true"]')).toHaveCount(2);
  const road = `DEMO - Reported ${crypto.randomUUID().slice(0, 8)}`;
  await form.getByLabel("Road name").fill(road);
  await form.getByLabel("Section / direction").fill("Northbound");
  await form.getByRole("button", { name: "Send report" }).click();
  await expect(form.getByRole("status")).toContainText("1 of 3 reports");
});
