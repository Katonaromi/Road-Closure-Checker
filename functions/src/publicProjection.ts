export interface StoredPublicFields {
  road: string;
  section: string;
  reason: string;
  source: string;
  lat: number;
  lng: number;
  verifiedAt: { toMillis(): number } | null;
  status: string;
  deleted: boolean;
}
/** Approved, not removed and reviewed: active until an administrator closes or removes it. */
export function publicProjection(id: string, d: StoredPublicFields) {
  if (d.status !== "Approved" || d.deleted || !d.verifiedAt) return null;
  return {
    id,
    road: d.road,
    section: d.section,
    reason: d.reason,
    source: d.source,
    lat: d.lat,
    lng: d.lng,
    verifiedAt: d.verifiedAt.toMillis(),
  };
}
