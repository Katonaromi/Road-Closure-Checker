import { it, expect, describe } from "vitest";
import {
  checkReport,
  groupId,
  roadKey,
  REPORT_THRESHOLD,
} from "../functions/src/reports";
import {
  checkReport as clientCheck,
  forwarded,
  type ReportGroup,
} from "../src/domain/reports";
describe("driver reports", () => {
  it("accepts a road and section, trims spacing and keeps an optional note", () => {
    expect(
      checkReport({
        road: "  King   Fahd Road ",
        section: " North ",
        note: "",
      }),
    ).toEqual({
      report: { road: "King Fahd Road", section: "North", note: "" },
    });
  });
  it("rejects blank or over-long fields, extra fields and non-objects", () => {
    expect(checkReport({ road: " ", section: "N", note: "" })).toHaveProperty(
      "errors.road",
    );
    expect(
      checkReport({ road: "R", section: "a".repeat(151), note: "" }),
    ).toHaveProperty("errors.section");
    expect(
      checkReport({ road: "R", section: "S", note: "a".repeat(301) }),
    ).toHaveProperty("errors.note");
    expect(
      checkReport({ road: "R", section: "S", note: "", lat: 26.4 }),
    ).toHaveProperty("errors.form");
    expect(checkReport(null)).toHaveProperty("errors.road");
    expect(clientCheck({ road: "", section: "", note: "" })).toHaveProperty(
      "road",
    );
    expect(clientCheck({ road: "R", section: "S", note: "" })).toEqual({});
  });
  it("groups the same road regardless of case and spacing", () => {
    expect(roadKey(" King  FAHD road")).toBe("king fahd road");
    expect(groupId("King Fahd Road")).toBe(groupId("  king fahd   ROAD "));
    expect(groupId("King Fahd Road")).not.toBe(groupId("Corniche Road"));
    expect(groupId("a/b")).toMatch(/^[0-9a-f]{32}$/);
  });
  it("forwards a road to administrators only at the threshold while open", () => {
    expect(REPORT_THRESHOLD).toBe(3);
    const g = { status: "Open", count: 2, threshold: 3 } as ReportGroup;
    expect(forwarded(g)).toBe(false);
    expect(forwarded({ ...g, count: 3 })).toBe(true);
    expect(forwarded({ ...g, count: 5, status: "Handled" })).toBe(false);
    expect(forwarded({ ...g, count: 5, status: "Dismissed" })).toBe(false);
  });
});
