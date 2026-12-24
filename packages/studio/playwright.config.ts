import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "test",
  workers: 1,
  timeout: 20000,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3411",
    viewport: { width: 1480, height: 920 },
    channel: process.env.PW_CHANNEL ?? "chrome",
  },
  webServer: [
    {
      command: "node ../../examples/north-atlantic/dist/server.js",
      env: { PORT: "8011" },
      port: 8011,
    },
    {
      command:
        "vite preview --outDir dist-demo --host 127.0.0.1 --port 3411 --strictPort",
      env: { ALDENTE_RUNNER: "http://127.0.0.1:8011" },
      url: "http://127.0.0.1:3411",
    },
  ],
});
