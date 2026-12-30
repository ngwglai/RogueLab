import { defineConfig } from "@playwright/test";
import base from "./playwright.config";
export default defineConfig({
  ...base,
  testMatch: ["chapters-release.spec.ts", "talent-tree.spec.ts"],
  use: { ...base.use, hasTouch: true, viewport: {width: 844, height: 390}, baseURL: "http://127.0.0.1:4175", launchOptions: {} },
  projects: [
    { name: "webkit", use: { browserName: "webkit", launchOptions: {} } },
  ],
  webServer: {
    command: "npm run preview -- --host 127.0.0.1 --port 4175 --strictPort",
    port: 4175,
    reuseExistingServer: !process.env.CI,
  },
});
