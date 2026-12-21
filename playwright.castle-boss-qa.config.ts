import {defineConfig} from "@playwright/test";
export default defineConfig({
 testDir:"./tests",testMatch:"castle-four.browser.qa.ts",workers:1,timeout:90000,
 use:{baseURL:"http://127.0.0.1:4182",viewport:{width:720,height:565},headless:true},
 webServer:{command:"npx vite preview --mode castle-boss-qa --outDir dist-castle-boss-qa --host 127.0.0.1 --port 4182 --strictPort",
 url:"http://127.0.0.1:4182/castle-boss-qa.html",reuseExistingServer:false}
});
