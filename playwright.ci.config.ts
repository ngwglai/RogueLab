import { defineConfig } from "@playwright/test";
import release from "./playwright.config";
import cavern from "./playwright.cavern-qa.config";
import garden from "./playwright.garden-qa.config";

// These two scene fixtures need their own Vite modes. Never add QA pages to dist.
export default defineConfig({
  ...release,
  testIgnore: [],
  webServer: [release.webServer!, cavern.webServer!, garden.webServer!].flat(),
  projects: [
    { name: "release", testIgnore: release.testIgnore },
    ...[cavern, garden].map((suite, index) => ({
      name: index === 0 ? "cavern" : "garden",
      testMatch: suite.testMatch,
      use: suite.use,
    })),
  ],
});
