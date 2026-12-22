import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "test",
  testMatch: "**/*.spec.ts",
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3412",
    channel: process.env.PW_CHANNEL ?? "chrome",
  },
  webServer: {
    command: "vite --host 127.0.0.1 --port 3412 --strictPort",
    url: "http://127.0.0.1:3412/test/fixture.html",
  },
});
