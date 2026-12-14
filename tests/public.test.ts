import { it, expect } from "vitest";
import { publicProjection } from "../functions/src/publicProjection";
const t = (n: number) => ({ toMillis: () => n });
const record = {
  road: "Road",
  section: "Section",
  reason: "Work",
  source: "Demo",
  lat: 0,
  lng: 0,
  verifiedAt: t(100),
  status: "Approved",
  deleted: false,
  creator: "secret-admin",
  reviewReason: "secret-note",
  lastOperation: "secret-operation",
};
it("public payload strictly allowlists fields of approved, reviewed records", () => {
  const result = publicProjection("id", record);
  expect(Object.keys(result!).sort()).toEqual(
    [
      "id",
      "road",
      "section",
      "reason",
      "source",
      "lat",
      "lng",
      "verifiedAt",
    ].sort(),
  );
  expect(JSON.stringify(result)).not.toContain("secret");
  for (const status of ["Pending", "Rejected", "Closed"])
    expect(publicProjection("id", { ...record, status })).toBeNull();
  expect(publicProjection("id", { ...record, deleted: true })).toBeNull();
  expect(publicProjection("id", { ...record, verifiedAt: null })).toBeNull();
});
