# Private four-chapter original audio

Only `vite build --mode chapter-audio-qa` emits the new chapter audio build.
It contains the real `chapters-qa.html` entry, the existing four-chapter
art, and the eight verified original short clips. It excludes the ordinary
landing page, separate QA pages, all former audio, and the music worker.
The standard build and the already-issued silent preview are not replaced.

The clips come from the independent deterministic oscillator/noise render, with
no source music or samples. Each byte digest is pinned in
`qa/original-feedback/provenance.json`. The new branch adds no track.

- Trusted new/continue/restore/pause resume or volume input can enable the output.
  No live context starts automatically. The chapter-only volume key never edits
  ordinary settings or either chapter save slot. Zero stops active voices;
  late decoding queues nothing. The bank is bounded to eight short samples and
  five concurrent voices. Pause, shop, save, camp and tab visibility clear or stop
  the corresponding transient output, without changing combat.
- Bow comes only from a successful original shot; blade from an actually issued
  warrior swing. A shield-only contact is not an HP-loss sound. Actual resource
  pickup and the real level change emit once per frame bucket. The danger cue is
  only for an established damaging delayed projectile or zone, not a generic
  text warning. Victory/failure are authorized by the newly committed terminal
  record, not just lying down, reloading that record, or clicking a menu.
- Other profession-specific attack sounds and boss-specific warning routes are
  not added. Their state and visuals remain available in the four chapter mode.
- The checkout carries only these private code and data changes. The authored
  asset package's earlier browser audio evidence was a different entry/version.
  A new real browser/Web Audio check must be reported against this build before
  claiming actual user-device sound. The offline test fake is explicitly not that.

```sh
node_modules/.bin/vitest run tests/chapter-feedback-audio.test.ts tests/chapter-campaign.test.ts
node_modules/.bin/vite build --mode chapter-audio-qa --outDir ../d8-dist
python tools/qa-chapter-feedback-assets.py ../d8-dist ../d8-review.json ../d8-audit-mix.wav
```
