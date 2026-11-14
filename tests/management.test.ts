import { it, expect } from "vitest";
import { actionError, cleanInput } from "../src/domain/management";
const c = { status: "Pending" as const, deleted: false, end: 200 };
it("blocks expired approval, invalid transitions and deleted record changes", () => {
  expect(actionError(c, "approve", undefined, 199)).toBeNull();
  expect(actionError(c, "approve", undefined, 200)).toContain("expired");
  expect(actionError(c, "reject", " ", 100)).toContain("reason");
  expect(actionError(c, "reject", "Checked source", 100)).toBeNull();
  expect(
    actionError({ ...c, status: "Approved" }, "edit", undefined, 100),
  ).toBeNull();
  expect(
    actionError({ ...c, status: "Rejected" }, "edit", undefined, 100),
  ).toBeNull();
  expect(
    actionError({ ...c, status: "Closed" }, "edit", undefined, 100),
  ).toContain("cannot");
  expect(actionError(c, "close", undefined, 100)).toContain("Only");
  expect(
    actionError({ ...c, status: "Approved" }, "close", undefined, 100),
  ).toBeNull();
  expect(
    actionError({ ...c, status: "Approved" }, "approve", undefined, 100),
  ).toContain("Only");
  for (const action of [
    "edit",
    "approve",
    "reject",
    "close",
    "delete",
  ] as const)
    expect(
      actionError({ ...c, deleted: true }, action, "Reason", 100),
    ).toContain("removed");
});
it("editing copies input fields only and trims text, preserving protected metadata boundary", () => {
  const form = {
    road: " Road ",
    section: " Section ",
    reason: " Work ",
    source: " Demo ",
    lat: 0,
    lng: 0,
    start: 1,
    end: 2,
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
    start: 1,
    end: 2,
  });
  expect(input).not.toHaveProperty("creator");
});
