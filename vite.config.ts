import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  envDir: process.env.ROAD_CLOSURE_ENV_DIR,
});
