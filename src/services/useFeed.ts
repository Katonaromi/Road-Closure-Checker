import { useCallback, useEffect, useRef, useState } from "react";
import { fetchPublic } from "./publicFeed";
import type { PublicClosure } from "../domain/rules";
export function useFeed(foreground: boolean) {
  const [data, setData] = useState<PublicClosure[]>([]),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false),
    [received, setReceived] = useState(-Infinity),
    [offset, setOffset] = useState(0);
  const generation = useRef(0);
  const refresh = useCallback(async () => {
    const g = ++generation.current;
    setLoading(true);
    try {
      const result = await fetchPublic();
      if (g !== generation.current) return;
      setData(result.closures);
      setOffset(result.serverTime - Date.now());
      setReceived(performance.now());
      setError("");
    } catch (e) {
      if (g !== generation.current) return;
      setData([]);
      setReceived(-Infinity);
      setError(e instanceof Error ? e.message : "Closure data unavailable");
    } finally {
      if (g === generation.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    if (!foreground) {
      generation.current++;
      setReceived(-Infinity);
      setLoading(false);
      return;
    }
    void refresh();
    const t = setInterval(() => {
      if (navigator.onLine) void refresh();
    }, 60000);
    const recover = () => void refresh();
    const offline = () => {
      generation.current++;
      setData([]);
      setReceived(-Infinity);
      setLoading(false);
      setError("Offline — closure data unavailable. Retry when connected.");
    };
    window.addEventListener("online", recover);
    window.addEventListener("offline", offline);
    return () => {
      clearInterval(t);
      window.removeEventListener("online", recover);
      window.removeEventListener("offline", offline);
      generation.current++;
    };
  }, [foreground, refresh]);
  return { data, error, loading, received, offset, refresh };
}
