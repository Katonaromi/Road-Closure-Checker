import { it, expect } from "vitest";
import {
  parseSaudiInput,
  saudiInput,
  validTime,
  MIN_TIME,
  MAX_TIME,
} from "../src/domain/time";
it("preserves seconds/milliseconds during Saudi input/edit roundtrip", () => {
  for (const n of [
    Date.UTC(2026, 10, 14, 12, 13, 14, 123),
    Date.UTC(2026, 0, 1),
  ])
    expect(parseSaudiInput(saudiInput(n))).toBe(n);
  expect(parseSaudiInput("2026-11-14T15:13")).toBe(
    Date.UTC(2026, 10, 14, 12, 13),
  );
  expect(parseSaudiInput("2026-11-14T15:13:14.1")).toBe(
    Date.UTC(2026, 10, 14, 12, 13, 14, 100),
  );
});
it("rejects normalized invalid dates and timestamps outside Firestore range", () => {
  for (const value of [
    "2026-02-30T12:00",
    "2026-13-01T12:00",
    "not a date",
    "2026-11-14T25:00",
    "10000-01-01T12:00",
  ])
    expect(Number.isNaN(parseSaudiInput(value))).toBe(true);
  expect(validTime(MIN_TIME)).toBe(true);
  expect(validTime(MAX_TIME - 1)).toBe(true);
  expect(validTime(MAX_TIME)).toBe(false);
  expect(validTime(MIN_TIME - 1)).toBe(false);
  expect(validTime(1e100)).toBe(false);
});
