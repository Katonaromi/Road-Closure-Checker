import { test, expect } from "@playwright/test";
test("real demo UI signs in, validates, publishes, withdraws edits, closes and removes", async ({
  page,
}) => {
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
  await expect(admin.locator('[aria-invalid="true"]')).toHaveCount(8);
  const road = `DEMO - Browser ${crypto.randomUUID().slice(0, 8)}`;
  const fields = {
    "Road name": road,
    "Affected section / direction": "Northbound test section",
    Reason: "Fictional browser test works",
    "Source description": "Automated local browser fixture",
    Latitude: "26.4207",
    Longitude: "50.0888",
    "Start (Saudi time)": "2026-01-01T12:00",
    "End (Saudi time)": "2099-01-01T12:00",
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
  await admin.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(
    admin.getByRole("button", { name: "Sign in", exact: true }),
  ).toBeVisible();
});
