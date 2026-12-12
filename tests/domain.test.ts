import { describe, it, expect } from "vitest";
import {
  active,
  acceptableFix,
  distance,
  evaluate,
  validate,
  type Input,
  type PublicClosure,
  type Fix,
} from "../src/domain/rules";
const now = 1700000000000;
const input: Input = {
  road: "A",
  section: "North",
  reason: "Work",
  source: "Demo",
  lat: 0,
  lng: 0,
  start: now - 1000,
  end: now + 1000,
};
const c: PublicClosure = { ...input, id: "one", verifiedAt: now };
const fix: Fix = { lat: 0, lng: 0, time: now, accuracy: 100 };
describe("publication FR-02/04", () => {
  it("includes only approved, non-deleted, start inclusive/end exclusive", () => {
    for (const status of ["Pending", "Rejected", "Closed"])
      expect(active({ ...input, status, deleted: false }, now)).toBe(false);
    expect(active({ ...input, status: "Approved", deleted: true }, now)).toBe(
      false,
    );
    expect(
      active({ ...input, status: "Approved", deleted: false, start: now }, now),
    ).toBe(true);
    expect(
      active({ ...input, status: "Approved", deleted: false, end: now }, now),
    ).toBe(false);
    expect(
      active(
        { ...input, status: "Approved", deleted: false, start: now + 1 },
        now,
      ),
    ).toBe(false);
  });
});
describe("validation FR-14", () => {
  it("accepts valid input and exact character limits after trim", () => {
    expect(validate(input)).toEqual({});
    for (const [key, max] of Object.entries({
      road: 100,
      section: 150,
      reason: 500,
      source: 250,
    })) {
      expect(
        validate({ ...input, [key]: " " + "a".repeat(max) + " " }),
      ).toEqual({});
      expect(validate({ ...input, [key]: "a".repeat(max + 1) })).toHaveProperty(
        key,
      );
      expect(validate({ ...input, [key]: " " })).toHaveProperty(key);
    }
  });
  it("rejects missing/invalid numbers and reversed dates", () => {
    for (const x of [NaN, Infinity, 91, -91])
      expect(validate({ ...input, lat: x })).toHaveProperty("lat");
    expect(validate({ ...input, lng: 181 })).toHaveProperty("lng");
    expect(validate({ ...input, start: NaN })).toHaveProperty("start");
    expect(validate({ ...input, end: input.start })).toHaveProperty("end");
  });
});
describe("location FR-06", () => {
  it.each([0, 100])("accepts accuracy %s", (accuracy) =>
    expect(acceptableFix({ ...fix, accuracy }, now)).toBe(true),
  );
  it.each([0, 30000])("accepts age %s", (age) =>
    expect(acceptableFix({ ...fix, time: now - age }, now)).toBe(true),
  );
  it.each([-1, 101, NaN, undefined])("rejects bad accuracy %s", (accuracy) =>
    expect(acceptableFix({ ...fix, accuracy: accuracy as number }, now)).toBe(
      false,
    ),
  );
  it.each([-1, 30001, NaN])("rejects age %s", (age) =>
    expect(acceptableFix({ ...fix, time: now - age }, now)).toBe(false),
  );
  it("checks inclusive coordinate ranges and missing time", () => {
    expect(acceptableFix({ ...fix, lat: 90, lng: 180 }, now)).toBe(true);
    expect(acceptableFix({ ...fix, lat: -90, lng: -180 }, now)).toBe(true);
    expect(acceptableFix({ ...fix, lat: 90.1 }, now)).toBe(false);
    expect(acceptableFix({ ...fix, lng: 180.1 }, now)).toBe(false);
    expect(
      acceptableFix({ ...fix, time: undefined as unknown as number }, now),
    ).toBe(false);
  });
});
describe("alerts FR-08/10/11", () => {
  function at(m: number) {
    return { ...fix, lat: ((m / 6371000) * 180) / Math.PI };
  }
  it.each([499, 500, 501, 600, 601])("distance boundary %s", (m) => {
    const pos = at(m);
    expect(distance(pos, c)).toBeCloseTo(m, 7);
    expect(
      evaluate([c], pos, now, 0, true, true, false, new Set()).length,
    ).toBe(m <= 500 ? 1 : 0);
  });
  it("suppresses by ID across dismiss/disable and rearms only beyond 600", () => {
    const seen = new Set<string>();
    expect(
      evaluate([c], at(499), now, 0, true, true, false, seen),
    ).toHaveLength(1);
    expect(
      evaluate([c], at(499), now, 0, true, true, false, seen),
    ).toHaveLength(0);
    evaluate([c], at(600), now, 0, true, true, false, seen);
    expect(seen.has(c.id)).toBe(true);
    evaluate([c], at(601), now, 0, true, true, false, seen);
    expect(
      evaluate([c], at(500), now, 0, true, true, false, seen),
    ).toHaveLength(1);
  });
  it("suspends on stale snapshot, failure, background, disabled, invalid fix", () => {
    for (const [age, enabled, fg, failed] of [
      [120001, true, true, false],
      [0, false, true, false],
      [0, true, false, false],
      [0, true, true, true],
    ] as const)
      expect(
        evaluate([c], fix, now, age, enabled, fg, failed, new Set()),
      ).toHaveLength(0);
    expect(
      evaluate([c], null, now, 0, true, true, false, new Set()),
    ).toHaveLength(0);
    expect(
      evaluate([c], fix, now, 120000, true, true, false, new Set()),
    ).toHaveLength(1);
  });
  it("identifies simultaneous closures", () =>
    expect(
      evaluate(
        [c, { ...c, id: "two" }],
        fix,
        now,
        0,
        true,
        true,
        false,
        new Set(),
      ).map((a) => a.closure.id),
    ).toEqual(["one", "two"]));
});
