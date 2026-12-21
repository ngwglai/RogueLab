# Garden wave 25 in the same private four-chapter campaign

This branch starts at the verified Cave release candidate `bc71c39`. It adapts
the exact isolated Garden E4 `bc72cae6` path via patch SHA
`0bf89da968a7287bab15e45847a476f07b8483c0965716f9e455c0f0283a59f4`. The
older E4 Chromium result tested Queen seed 5 and Warden seed 25 in a separate
diagnostic page from a near-wave state. It does not prove this shared web page.

The real private profile must earn three Garden standard stars before the
existing menu authorizes an endless run. Only Liv can proceed from the previous
Garden wave-24 fence to 25; other actors and Castle retain the older limit,
and merely reading any previous checkpoint doesn't advance it. The selector
chooses from twelve encounters (the mirror twins are a single encounter), never
from Castle. If there is no physically safe placement or capacity, it waits
for an ordinary player move or free slot; the draw, combat RNG and claimed
actor IDs aren't rerolled. Native Queen and twins use the original Garden
walls and walkouts. Core Garden ground, candy, boxes, summons and damage retain
their own rules. At true defeat, only the claimed boss's temporary pieces are
removed. Existing Garden authored reward settlement still owns its income.
The recorded wave-25 stop is once per run, awards no additional stars and
doesn't pretend that wave 26 onward is implemented.

- Tests with wave-24 fixtures are explicitly narrow ecology/codec tests: all
  12 picks, attack geometry and ownership, rejected placement, conflicting
  slots, immutable prior saves, and single terminal settlement.
- The separate continuous command begins at an empty profile and plays three
  standard runs plus one unlimited Garden run at fixed 60Hz with legal
  player movement, skills and spends; it stops rather than forging unlocks.
- The ordinary fixed-frame and earlier published-private Cave checkpoint
  comparisons are separate regression checks, not claims about render or FPS.
- No public branch, live deployment, originally issued preview, new cards
  or D8 sound are included. Any real-browser verification of this build is
  documented by its own pinned asset hashes.

```sh
npm exec tsc -- --noEmit
npm exec vitest -- run tests/chapter-garden25-schedule.test.ts tests/chapter-garden25-world.test.ts tests/chapter-cavern25-world.test.ts tests/endless-encounter-schedule.test.ts tests/chapter-campaign.test.ts tests/chapter-card-integration.test.ts tests/garden-world.test.ts tests/cavern-world.test.ts
TSX_DISABLE_CACHE=1 node --import tsx tools/qa-chapter-continuous.ts /new/scratch/stem --garden-wave25 5 4030
```
