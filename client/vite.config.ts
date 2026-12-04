import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// Frontend :5173, backend :4000. Proxy avoids CORS issues in dev.
// Backend proxy target is configurable: VITE_API_PROXY_TARGET (shell env or .env in this folder).
// Default 127.0.0.1 (not "localhost") because the backend binds IPv4 0.0.0.0; this avoids
// an IPv6 ::1 preference trying to reach a v4-only listener. LAN devices use the Vite proxy,
// so they never need the host's LAN IP hardcoded here.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  const apiTarget = env.VITE_API_PROXY_TARGET || "http://127.0.0.1:4000";
  return {
    plugins: [react()],
    server: {
      // Listen on every interface so phones/other PCs on the same Wi-Fi can open the app.
      host: "0.0.0.0",
      port: 5173,
      // Fail loudly instead of silently moving to 5174: the LAN URL printed by the
      // startup script must match the port that is actually serving.
      strictPort: true,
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
