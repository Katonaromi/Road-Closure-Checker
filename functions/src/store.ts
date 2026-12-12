import type { Firestore } from "firebase-admin/firestore";
let store: Promise<Firestore> | undefined;
/** No Admin SDK imports, credentials, database clients or network work at discovery. */
export function closureStore(): Promise<Firestore> {
  if (!store) {
    store = Promise.all([
      import("firebase-admin/app"),
      import("firebase-admin/firestore"),
    ])
      .then(([app, firestore]) =>
        firestore.getFirestore(app.getApps()[0] ?? app.initializeApp()),
      )
      .catch((error) => {
        store = undefined;
        throw error;
      });
  }
  return store;
}
