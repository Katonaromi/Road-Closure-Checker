import { useEffect, useState } from "react";
import { acceptableFix, type Fix } from "../domain/rules";
export function useLocation(enabled: boolean, foreground: boolean) {
  const [fix, setFix] = useState<Fix | null>(null),
    [status, setStatus] = useState("Location disabled");
  useEffect(() => {
    setFix(null);
    if (!enabled || !foreground) {
      setStatus(enabled ? "Location suspended" : "Location disabled");
      return;
    }
    if (!navigator.geolocation) {
      setStatus("Location unavailable on this device");
      return;
    }
    let stopped = false;
    let watch: number | undefined;
    let permission: PermissionStatus | undefined;
    let expiry: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      stopped = true;
      if (watch !== undefined) navigator.geolocation.clearWatch(watch);
      setFix(null);
      setStatus("Location unavailable — permission removed");
    };
    setStatus("Location unavailable — waiting for an acceptable fix");
    watch = navigator.geolocation.watchPosition(
      (p) => {
        if (stopped) return;
        const f = {
          lat: p.coords.latitude,
          lng: p.coords.longitude,
          accuracy: p.coords.accuracy,
          time: p.timestamp,
        };
        if (expiry) clearTimeout(expiry);
        setFix(acceptableFix(f, Date.now()) ? f : null);
        if (acceptableFix(f, Date.now()))
          expiry = setTimeout(
            () => {
              setFix(null);
              setStatus("Location unavailable — stale fix");
            },
            Math.max(0, 30000 - (Date.now() - f.time)),
          );
        setStatus(
          acceptableFix(f, Date.now())
            ? "Location available"
            : "Location unavailable — poor or stale fix",
        );
      },
      (e) => {
        if (e.code === 1) stop();
        setFix(null);
        setStatus("Location unavailable — check permission and retry");
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 8000 },
    );
    navigator.permissions
      ?.query({ name: "geolocation" })
      .then((p) => {
        if (stopped) return;
        permission = p;
        p.onchange = () => {
          if (p.state === "denied") stop();
        };
      })
      .catch(() => {});
    const timer = setInterval(
      () =>
        setFix((f) => {
          if (f && !acceptableFix(f, Date.now())) {
            setStatus("Location unavailable — stale fix");
            return null;
          }
          return f;
        }),
      250,
    );
    return () => {
      stopped = true;
      if (watch !== undefined) navigator.geolocation.clearWatch(watch);
      clearInterval(timer);
      if (expiry) clearTimeout(expiry);
      if (permission) permission.onchange = null;
      setFix(null);
    };
  }, [enabled, foreground]);
  return { fix, status };
}
