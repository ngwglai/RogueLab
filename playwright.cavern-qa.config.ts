import {defineConfig} from "@playwright/test";
export default defineConfig({
 testDir:"./tests",testMatch:"cavern-four.browser.spec.ts",workers:1,timeout:90000,
 use:{baseURL:"http://127.0.0.1:4178",viewport:{width:862,height:690},headless:true},
 webServer:{command:"npx vite --mode cavern-qa --host 127.0.0.1 --port 4178 --strictPort",
  url:"http://127.0.0.1:4178/cavern-qa.html",reuseExistingServer:false}
});
