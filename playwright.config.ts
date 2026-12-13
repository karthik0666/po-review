import { defineConfig } from "@playwright/test";

// Set BASE_URL to run the same checks against a deployment.
const baseURL = process.env.BASE_URL ?? "http://127.0.0.1:3100";

export default defineConfig({
  testDir: "tests",
  reporter: "list",
  use: { baseURL, channel: "chrome" },
  webServer: process.env.BASE_URL
    ? undefined
    : {
        // An empty key overrides .env.local, so tests never call the provider.
        command: "npm run build && npm start -- -p 3100 -H 127.0.0.1",
        env: { GEMINI_API_KEY: "" },
        url: baseURL,
        timeout: 120_000,
      },
});
