# One supported Cave endless encounter in the private campaign

This is a continuation of the existing four-chapter application, not an
isolated per-boss QA page. The default build, public Pages and issued local
preview are not updated. C22/C23 cards, proposed audio, Castle and Garden
cross-context experiments are outside this patch.

A valid private profile still needs an *earned* Cave standard three-star result
to start Cave endless. All five roles retain ordinary finite access and their
existing saves; only the verified Liv Cave endless body can advance from the old
wave-24 fence. A read alone neither advances time nor rewrites a checkpoint.
The original four Cave encounters finish normally; the fixed-seed scheduler
then selects exactly one Forest-or-Cave encounter on wave 25. Native physical
placement/capacity can defer it without rerolling, starting the wrong boss, or
opening the next wave. Fighting continues if the supported boss has not yet
been beaten. When that encounter is defeated and wave 25's authored time is
over, the real result is recorded once at a supported-limit stop: that is not an
unlimited-mode victory and awards no chapter stars. Wave 26+ is not enabled.

The host world, crystals, signed IDs, player cards/abilities, body contacts and
ordinary rewards stay authoritative. Defeat removes only owner-tagged transient
pieces; a paired fight earns one completion. Reopening or replaying an older
backup of the exact already-settled run cannot pay it twice. The two existing
per-map historical stop behaviors (Garden/Castle and other Cave bodies) remain
loadable and bounded.

Source origin: private campaign `ef4fb62` and Cave E3 mechanics `07ef5db`.
Its previously recorded 2/2 Chromium witness was an isolated pre-wave fixture,
not evidence of the unified menu or a complete campaign.

```sh
npm exec tsc -- --noEmit
npm exec vitest -- run tests/chapter-cavern25-world.test.ts tests/endless-encounter-schedule.test.ts tests/chapter-campaign.test.ts tests/chapter-card-integration.test.ts
TSX_DISABLE_CACHE=1 node --import tsx tools/qa-chapter-continuous.ts /new/scratch/stem --cave-wave25 1 4030
```

The short tests explicitly use synthetic near-wave fixtures, including all eight
selectable groups. The continuous command instead starts with no profile or
progress, advances the actual World at 60 Hz and only uses existing player
actions, normal shop, upgrades and save transactions. It halts on an honest
failed standard result or death instead of fabricating qualification. Runtime
has no script fallback, hidden chapters route, or time adjustment.
