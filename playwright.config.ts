import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: 30000,
  use: {
    baseURL: "http://127.0.0.1:3100",
    channel:
      process.env.CI || process.platform !== "win32" ? undefined : "msedge",
    launchOptions: {
      args: [
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
      ],
    },
  },
  webServer: [
    {
      command: "node --import tsx e2e/api.ts",
      env: {
        API_PORT: "4199",
        NODE_ENV: "test",
        GEMINI_API_KEY: "isolated-test",
        STAFF_PASSWORD: "test-only",
        DATA_DIR: "memory://",
        DATABASE_URL: "",
      },
      url: "http://127.0.0.1:4199/health",
    },
    {
      command:
        "node node_modules/next/dist/bin/next start -p 3100 -H 127.0.0.1",
      env: { API_PORT: "4199", LOCAL_DEMO: "true" },
      url: "http://127.0.0.1:3100",
    },
  ],
});
