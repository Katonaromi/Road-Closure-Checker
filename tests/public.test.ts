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
  start: t(100),
  end: t(200),
  verifiedAt: t(100),
  status: "Approved",
  deleted: false,
  creator: "secret-admin",
  reviewReason: "secret-note",
  lastOperation: "secret-operation",
};
it("public payload strictly allowlists fields and uses server-time boundaries", () => {
  const result = publicProjection("id", record, 100);
  expect(Object.keys(result!).sort()).toEqual(
    [
      "id",
      "road",
      "section",
      "reason",
      "source",
      "lat",
      "lng",
      "start",
      "end",
      "verifiedAt",
    ].sort(),
  );
  expect(JSON.stringify(result)).not.toContain("secret");
  expect(publicProjection("id", record, 99)).toBeNull();
  expect(publicProjection("id", record, 200)).toBeNull();
  for (const status of ["Pending", "Rejected", "Closed"])
    expect(publicProjection("id", { ...record, status }, 150)).toBeNull();
  expect(publicProjection("id", { ...record, deleted: true }, 150)).toBeNull();
});
