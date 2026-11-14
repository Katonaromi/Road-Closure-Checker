export interface StoredPublicFields {
  road: string;
  section: string;
  reason: string;
  source: string;
  lat: number;
  lng: number;
  start: { toMillis(): number };
  end: { toMillis(): number };
  verifiedAt: { toMillis(): number } | null;
  status: string;
  deleted: boolean;
}
export function publicProjection(
  id: string,
  d: StoredPublicFields,
  now: number,
) {
  if (
    d.status !== "Approved" ||
    d.deleted ||
    d.start.toMillis() > now ||
    d.end.toMillis() <= now ||
    !d.verifiedAt
  )
    return null;
  return {
    id,
    road: d.road,
    section: d.section,
    reason: d.reason,
    source: d.source,
    lat: d.lat,
    lng: d.lng,
    start: d.start.toMillis(),
    end: d.end.toMillis(),
    verifiedAt: d.verifiedAt.toMillis(),
  };
}
