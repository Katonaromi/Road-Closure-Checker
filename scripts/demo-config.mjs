// Shared launcher configuration, kept separate for dependency-free tests.
export const projectId = "demo-road-closure";
export const endpoint = `http://127.0.0.1:5001/${projectId}/us-central1/publicClosures`;
export const reportEndpoint = `http://127.0.0.1:5001/${projectId}/us-central1/submitReport`;
export const frontendUrl = "http://127.0.0.1:5173";
export const ports = [4000, 4400, 4500, 5001, 5173, 8080, 9099, 9150];
export function demoVariables() {
  return {
    VITE_FIREBASE_API_KEY: "demo-key",
    VITE_FIREBASE_AUTH_DOMAIN: `${projectId}.firebaseapp.com`,
    VITE_FIREBASE_PROJECT_ID: projectId,
    VITE_FIREBASE_APP_ID: "demo",
    VITE_GOOGLE_MAPS_API_KEY: "",
    VITE_PUBLIC_CLOSURES_URL: endpoint,
    VITE_REPORTS_URL: reportEndpoint,
    VITE_USE_EMULATORS: "true",
    VITE_LOCAL_DEMO: "true",
  };
}
export function demoEnvironment(parent, envDir) {
  const env = { ...parent };
  for (const key of Object.keys(env)) {
    if (
      key.toUpperCase().startsWith("VITE_") ||
      [
        "GOOGLE_APPLICATION_CREDENTIALS",
        "FIREBASE_CONFIG",
        "FIREBASE_TOKEN",
        "GOOGLE_CLOUD_PROJECT",
        "GCLOUD_PROJECT",
        "FIRESTORE_EMULATOR_HOST",
        "FIREBASE_AUTH_EMULATOR_HOST",
        "METADATA_SERVER_DETECTION",
      ].includes(key.toUpperCase())
    )
      delete env[key];
  }
  return {
    ...env,
    ...demoVariables(),
    GCLOUD_PROJECT: projectId,
    GOOGLE_CLOUD_PROJECT: projectId,
    FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
    FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
    ROAD_CLOSURE_ENV_DIR: envDir,
    METADATA_SERVER_DETECTION: "none",
  };
}
export function dotenv() {
  return (
    Object.entries(demoVariables())
      .map(([k, v]) => `${k}=${v}`)
      .join("\n") + "\n"
  );
}
