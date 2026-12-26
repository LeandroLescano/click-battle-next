import {defineConfig} from "@playwright/test";

import base from "./playwright.config";

const engines = ["firefox", "webkit"] as const;
export default defineConfig({
  ...base,
  timeout: 75000,
  retries: 0,
  projects: engines.flatMap((browserName) => {
    const setup = browserName + "-setup";
    const use = {browserName};
    return [
      {name: setup, testMatch: /auth\.setup\.ts$/, use},
      {name: browserName, dependencies: [setup], use}
    ];
  })
});
