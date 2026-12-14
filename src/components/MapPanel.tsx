import { GoogleMap, Marker, useJsApiLoader } from "@react-google-maps/api";
import { useEffect, useRef, useState } from "react";
import type { Fix, PublicClosure } from "../domain/rules";
const center = { lat: 26.4207, lng: 50.0888 };
export function MapPanel({
  closures,
  fix,
  onSelect,
}: {
  closures: PublicClosure[];
  fix: Fix | null;
  onSelect: (id: string) => void;
}) {
  const key = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  return (
    <section aria-label="Interactive map" className="map">
      <span className="map-label">Demonstration data</span>
      {key ? (
        <LoadedMap
          closures={closures}
          fix={fix}
          onSelect={onSelect}
          apiKey={key}
        />
      ) : (
        <div className="map-error">
          <h2>
            {import.meta.env.VITE_LOCAL_DEMO === "true"
              ? "Map optional for this local demo"
              : "Map configuration needed"}
          </h2>
          <p>
            {import.meta.env.VITE_LOCAL_DEMO === "true"
              ? "No Google Maps API key is required. Read the seeded demonstration closures in the text view below."
              : "Add a restricted Google Maps key to .env. Closure details remain available below."}
          </p>
        </div>
      )}
    </section>
  );
}
function LoadedMap({
  closures,
  fix,
  onSelect,
  apiKey,
}: {
  closures: PublicClosure[];
  fix: Fix | null;
  onSelect: (id: string) => void;
  apiKey: string;
}) {
  const [attempt, setAttempt] = useState(0),
    [failure, setFailure] = useState(false),
    [tiles, setTiles] = useState(false);
  const ready = useRef(false);
  const { isLoaded, loadError } = useJsApiLoader({
    googleMapsApiKey: apiKey,
    id: "google-maps",
  });
  useEffect(() => {
    const globals = window as Window & { gm_authFailure?: () => void };
    const old = globals.gm_authFailure;
    globals.gm_authFailure = () => setFailure(true);
    return () => {
      globals.gm_authFailure = old;
    };
  }, []);
  useEffect(() => {
    setFailure(false);
    setTiles(false);
    ready.current = false;
    const timer = setTimeout(() => {
      if (!ready.current) setFailure(true);
    }, 9000);
    return () => clearTimeout(timer);
  }, [attempt]);
  if (loadError || failure)
    return (
      <div className="map-error" role="alert">
        Map unavailable. Textual closures and administration remain available.
        <button
          onClick={() => {
            if (loadError) window.location.reload();
            else setAttempt(attempt + 1);
          }}
        >
          Retry map
        </button>
        {loadError && (
          <small>
            Reloading retries the map script and resets unsaved page state.
          </small>
        )}
      </div>
    );
  if (!isLoaded) return <p>Loading map…</p>;
  return (
    <>
      <GoogleMap
        key={attempt}
        // A created map is not a failure, even if tilesloaded never fires
        // (seen with some restricted keys). Key errors still use gm_authFailure.
        onLoad={() => {
          ready.current = true;
        }}
        onIdle={() => {
          ready.current = true;
          setTiles(true);
        }}
        onTilesLoaded={() => {
          ready.current = true;
          setTiles(true);
        }}
        mapContainerStyle={{ width: "100%", height: "100%" }}
        center={center}
        zoom={12}
        options={{ streetViewControl: false, mapTypeControl: false }}
      >
        {closures.map((c) => (
          <Marker
            key={c.id}
            position={c}
            onClick={() => onSelect(c.id)}
            title={`${c.road} — ${c.section}`}
          />
        ))}
        {fix && <Marker position={fix} label="You" />}
      </GoogleMap>
      {!tiles && (
        <span className="map-loading" role="status">
          Loading map tiles…
        </span>
      )}
    </>
  );
}
