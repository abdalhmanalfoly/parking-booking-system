import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// Frontend :5173, backend :4000. Proxy avoids CORS issues in dev.
// Backend proxy target is configurable: VITE_API_PROXY_TARGET (shell env or .env in this folder).
// Default "http://localhost:4000" preserves the original behavior.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  const apiTarget = env.VITE_API_PROXY_TARGET || "http://localhost:4000";
  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: {
        "/api": apiTarget,
        "/socket.io": { target: apiTarget, ws: true },
      },
    },
    test: {
      environment: "jsdom",
      globals: false,
      setupFiles: ["./src/test/setup.ts"],
      css: false,
      restoreMocks: true,
      clearMocks: true,
      unstubGlobals: true,
      include: ["src/**/*.{test,spec}.{ts,tsx}"],
      passWithNoTests: true,
    },
  };
});
