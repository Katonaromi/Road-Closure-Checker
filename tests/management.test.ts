import { it, expect } from "vitest";
import { actionError, cleanInput } from "../src/domain/management";
const c = { status: "Pending" as const, deleted: false };
it("blocks invalid transitions and deleted record changes", () => {
  expect(actionError(c, "approve", undefined)).toBeNull();
  expect(actionError(c, "reject", " ")).toContain("reason");
  expect(actionError(c, "reject", "Checked source")).toBeNull();
  expect(
    actionError({ ...c, status: "Approved" }, "edit", undefined),
  ).toBeNull();
  expect(
    actionError({ ...c, status: "Rejected" }, "edit", undefined),
  ).toBeNull();
  expect(actionError({ ...c, status: "Closed" }, "edit", undefined)).toContain(
    "cannot",
  );
  expect(actionError(c, "close", undefined)).toContain("Only");
  expect(
    actionError({ ...c, status: "Approved" }, "close", undefined),
  ).toBeNull();
  expect(
    actionError({ ...c, status: "Approved" }, "approve", undefined),
  ).toContain("Only");
  for (const action of [
    "edit",
    "approve",
    "reject",
    "close",
    "delete",
  ] as const)
    expect(actionError({ ...c, deleted: true }, action, "Reason")).toContain(
      "removed",
    );
});
it("editing copies input fields only and trims text, preserving protected metadata boundary", () => {
  const form = {
    road: " Road ",
    section: " Section ",
    reason: " Work ",
    source: " Demo ",
    lat: 0,
    lng: 0,
    creator: "forged",
    status: "Approved",
    createdAt: 123,
  };
  const input = cleanInput(form);
  expect(input).toEqual({
    road: "Road",
    section: "Section",
    reason: "Work",
    source: "Demo",
    lat: 0,
    lng: 0,
  });
  expect(input).not.toHaveProperty("creator");
});
