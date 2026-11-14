import React, { lazy, Suspense, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { useFeed } from "./services/useFeed";
import { useLocation } from "./services/useLocation";
import { evaluate, saudi, acceptableFix } from "./domain/rules";
import "./style.css";
const MapPanel = lazy(() =>
  import("./components/MapPanel").then((m) => ({ default: m.MapPanel })),
);
const AdminPanel = lazy(() =>
  import("./components/AdminPanel").then((m) => ({ default: m.AdminPanel })),
);
function App() {
  const [foreground, setForeground] = useState(!document.hidden),
    [location, setLocation] = useState(false),
    [alerts, setAlerts] = useState(false),
    [notice, setNotice] = useState<"location" | "alerts" | null>(null),
    [now, setNow] = useState(Date.now()),
    [selected, setSelected] = useState(""),
    [admin, setAdmin] = useState(false),
    [adminOpened, setAdminOpened] = useState(false);
  const seen = useRef(new Set<string>());
  const [notifications, setNotifications] = useState<
    ReturnType<typeof evaluate>
  >([]);
  const feed = useFeed(foreground),
    gps = useLocation(location, foreground);
  const active = feed.data.filter(
    (c) => c.start <= now + feed.offset && now + feed.offset < c.end,
  );
  const fix = acceptableFix(gps.fix, now) ? gps.fix : null;
  useEffect(() => {
    const v = () => {
      setForeground(!document.hidden);
      if (document.hidden) setNotifications([]);
    };
    document.addEventListener("visibilitychange", v);
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", v);
    };
  }, []);
  useEffect(() => {
    const next = evaluate(
      active,
      fix,
      Date.now(),
      performance.now() - feed.received,
      alerts,
      foreground,
      !!feed.error,
      seen.current,
    );
    if (next.length)
      setNotifications((n) => {
        const updated = new Map(n.map((alert) => [alert.closure.id, alert]));
        for (const alert of next) updated.set(alert.closure.id, alert);
        return [...updated.values()];
      });
  }, [now, feed.data, feed.received, fix, alerts, foreground, feed.error]);
  const liveNotifications = notifications.filter((n) =>
    active.some((c) => c.id === n.closure.id),
  );
  return (
    <>
      <header>
        <div className="brand">
          ↗{" "}
          <span>
            Road Closure Checker<small>Know what lies ahead</small>
          </span>
        </div>
        <button
          onClick={() => {
            setAdminOpened(true);
            setAdmin(!admin);
          }}
        >
          {admin ? "Public map" : "Administrator"}
        </button>
      </header>
      <main>
        {import.meta.env.VITE_LOCAL_DEMO === "true" && (
          <aside className="notice" aria-label="Local demo information">
            <strong>Local demo - fictional road closures</strong>
            <p>
              Using Firebase emulators on this computer. No Google Maps key is
              needed for the text view. Data resets when you stop and restart
              the demo.
            </p>
            <p>
              Local administrator: <code>admin@example.test</code> /{" "}
              <code>Local-demo-only-123!</code>
            </p>
          </aside>
        )}
        <div className="intro">
          <span className="badge">Demonstration data</span>
          <h1>A clearer view of road closures.</h1>
          <p>
            Explore checked project records. This dataset is a demonstration and
            does not cover every real closure.
          </p>
        </div>
        <div className="toolbar">
          <button onClick={() => void feed.refresh()} disabled={feed.loading}>
            {feed.loading ? "Loading closures…" : "Refresh closures"}
          </button>
          <button
            onClick={() =>
              location
                ? (setLocation(false), setAlerts(false), setNotifications([]))
                : setNotice("location")
            }
          >
            {location ? "Disable location" : "Use my location"}
          </button>
          <button
            onClick={() =>
              alerts
                ? (setAlerts(false), setNotifications([]))
                : setNotice("alerts")
            }
          >
            {alerts ? "Disable proximity alerts" : "Enable proximity alerts"}
          </button>
        </div>
        {notice && (
          <section
            className="notice"
            role="dialog"
            aria-label="Location explanation"
          >
            <h2>Your location stays on this device</h2>
            <p>
              Location is used for your current marker and local proximity
              checks. Only the latest acceptable fix is held in memory for at
              most 30 seconds. Centering or viewing the external map may reveal
              the viewed area to Google. You can disable location at any time.
              Alerts work only while this page is open and visible.
            </p>
            <button
              onClick={() => {
                setLocation(true);
                if (notice === "alerts") setAlerts(true);
                setNotice(null);
              }}
            >
              Continue and request location
            </button>
            <button onClick={() => setNotice(null)}>Cancel</button>
          </section>
        )}
        <div className="statuses" role="status">
          <span>{gps.status}</span>
          <span>
            Alerts {alerts ? "enabled" : "disabled"}
            {alerts &&
            (!fix || feed.error || performance.now() - feed.received > 120000)
              ? " — suspended until location and fresh data are available"
              : ""}
          </span>
        </div>
        {feed.error && (
          <p className="error" role="alert">
            {feed.error}{" "}
            <button onClick={() => void feed.refresh()}>Retry data</button>
          </p>
        )}
        {location && (
          <button
            onClick={() => {
              setLocation(false);
              setTimeout(() => setLocation(true), 0);
            }}
          >
            Retry location
          </button>
        )}
        {!feed.error && Number.isFinite(feed.received) && (
          <p className="muted">
            Snapshot age:{" "}
            {Math.max(
              0,
              Math.floor((performance.now() - feed.received) / 1000),
            )}{" "}
            seconds
          </p>
        )}
        {liveNotifications.map((n) => (
          <aside className="alert" role="alert" key={n.closure.id}>
            <span className="badge">Demonstration data</span>
            <h2>Nearby: {n.closure.road}</h2>
            <p>
              {n.closure.section} · approximately {Math.round(n.distance)}{" "}
              metres
            </p>
            <p>
              Closure ID: {n.closure.id}. Straight-line distance to the closure
              point; this does not indicate your travel route.
            </p>
            <button
              onClick={() =>
                setNotifications((x) =>
                  x.filter((a) => a.closure.id !== n.closure.id),
                )
              }
            >
              Dismiss
            </button>
          </aside>
        ))}
        <Suspense fallback={<p>Loading map component…</p>}>
          <MapPanel
            closures={active}
            fix={fix}
            onSelect={(id) => {
              setSelected(id);
              document
                .getElementById("closure-" + id)
                ?.scrollIntoView({ behavior: "smooth", block: "center" });
            }}
          />
        </Suspense>
        <section aria-label="Published closures">
          <h2>
            Active closures <span className="count">{active.length}</span>
          </h2>
          {!feed.loading && !feed.error && active.length === 0 && (
            <p>No active closures are available in the displayed dataset.</p>
          )}
          <div className="cards">
            {active.map((c) => (
              <article
                id={"closure-" + c.id}
                className={selected === c.id ? "selected" : ""}
                key={c.id}
              >
                <span className="badge">
                  Demonstration data · Active closure
                </span>
                <h3>{c.road}</h3>
                <p>
                  <strong>{c.section}</strong>
                </p>
                <p>{c.reason}</p>
                <dl>
                  <dt>Starts</dt>
                  <dd>{saudi(c.start)}</dd>
                  <dt>Ends</dt>
                  <dd>{saudi(c.end)}</dd>
                  <dt>Source</dt>
                  <dd>{c.source}</dd>
                  <dt>Last verified</dt>
                  <dd>{saudi(c.verifiedAt)}</dd>
                </dl>
                <small>Closure ID: {c.id}</small>
                <p>
                  <button
                    onClick={() => {
                      setSelected("");
                      document
                        .querySelector(".map")
                        ?.scrollIntoView({ behavior: "smooth" });
                    }}
                  >
                    Return to map
                  </button>
                </p>
              </article>
            ))}
          </div>
        </section>
        {adminOpened && (
          <div hidden={!admin}>
            <Suspense fallback={<p>Loading administrator workspace…</p>}>
              <AdminPanel />
            </Suspense>
          </div>
        )}
        <footer>
          University software engineering prototype · Foreground alerts only ·
          No route guidance
        </footer>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
