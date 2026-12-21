# RogueLab local storage and explicit recovery, private candidate
The two GitHub Pages projects share their browser origin, not its path namespace. The previously published RogueLab Pages workflow already changed the game database name to "roguelab-starfall" during build. This branch preserves that exact name, IDB schema version and slot names in source; it does not probe, move or remove anything from the historical GPT game database. The released GPT and RogueLab AI Labs did share a localStorage history key; the candidate AI Lab alone uses a new namespace and explicitly leaves that ambiguous key intact. Path-scoped resource/music caches and private-role/cavern save boundaries are unchanged. This prevents accidental sharing; it is not an origin-level browser security boundary against scripts from the same origin.

A player can export a tagged UTF-8 JSON file containing the five current-project game/profile slots, or inspect and explicitly restore it into an empty copy of those slots. No raw or foreign-origin file, settings, user art, AI history or private test slot is included/accepted. Restoring refuses all writes if any owned game/profile slot exists at commit time. An unlabelled historical file is left where it is; use the original site for the original site's records and a separate browser profile if both copies need to coexist. Do not clear all data for the shared GitHub Pages origin.

Type/codec and normal artifact gates:
    npm ci
    npm test
    npm run build
    node tools/verify-pages-storage.mjs dist

Actual synthetic-save browser gate (requires Playwright Chromium, an independently built pinned GPT control under /GPT/RogueSurvivor/ and a Pages-recipe RogueLab control at /RogueLab/). The second build is served only by a local test router, then swapped for this candidate at the same host and path:
    QA_GPT_BUILD=/absolute/gpt/dist QA_RELEASE_BUILD=/absolute/published-roguelab/dist node validation/storage-origin/browser.mjs

No production launch/deployment or existing browser profile is part of these checks. A local loopback same-origin test cannot substitute for a future authorized deployed-preview verification.
