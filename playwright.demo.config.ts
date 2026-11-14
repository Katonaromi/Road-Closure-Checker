import { defineConfig } from "@playwright/test";
import { resolve } from "node:path";
import { mkdirSync } from "node:fs";
import { demoEnvironment } from "./scripts/demo-config.mjs";
const envDir = resolve("work/demo-browser-env");
mkdirSync(envDir, { recursive: true });
export default defineConfig({
  testDir: "tests/demo-browser",
  use: {
    baseURL: "http://127.0.0.1:5174",
    headless: true,
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
  },
  webServer: {
    command:
      "node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5174 --strictPort --mode demo",
    env: demoEnvironment(process.env, envDir),
    url: "http://127.0.0.1:5174",
    reuseExistingServer: false,
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 1000 } } },
    {
      name: "iphone-layout",
      use: {
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
});
