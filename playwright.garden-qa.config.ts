import {defineConfig} from "@playwright/test";
export default defineConfig({
 testDir:"./tests",testMatch:"garden-four.browser.spec.ts",workers:1,timeout:90000,
 use:{baseURL:"http://127.0.0.1:4181",viewport:{width:720,height:565},headless:true},
 webServer:{command:"npx vite --mode garden-qa --host 127.0.0.1 --port 4181 --strictPort",
 url:"http://127.0.0.1:4181/garden-qa.html",reuseExistingServer:false}
});
