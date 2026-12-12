import { initializeApp } from "firebase/app";
import { getAuth, connectAuthEmulator } from "firebase/auth";
import { getFirestore, connectFirestoreEmulator } from "firebase/firestore";
const e = import.meta.env;
export const configured =
  !!e.VITE_FIREBASE_API_KEY && !!e.VITE_FIREBASE_PROJECT_ID;
const app = initializeApp({
  apiKey: e.VITE_FIREBASE_API_KEY || "demo-key",
  authDomain:
    e.VITE_FIREBASE_AUTH_DOMAIN || "demo-road-closure.firebaseapp.com",
  projectId: e.VITE_FIREBASE_PROJECT_ID || "demo-road-closure",
  appId: e.VITE_FIREBASE_APP_ID || "demo",
});
export const auth = getAuth(app);
export const db = getFirestore(app);
if (e.VITE_USE_EMULATORS === "true") {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
}
export function deadline<T>(p: Promise<T>, ms = 9000): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(
      () =>
        reject(
          new Error(
            "Request timed out; outcome may be uncertain. Retry the same operation.",
          ),
        ),
      ms,
    );
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}
