# Private card composition, above the four-chapter candidate

Base: `093bb6ed9996867f63b3a1cf02f1544f0eb03544`. This is an isolated
integration, not a change to the released game or to the previously issued
download. The four-chapter progression rules, slot format and normal card
catalogue did not change.

- A: `41fa78c → 32a2717 → 2cb5d2a`: five cooldown cards, blood hunt, actual
  HP-loss recovery and two revival cards.
- B: `6eac58a → 10fc088 → ead7b99 → 3edb5b3 → 1fcfa0b → c2adec27`:
  the two dash actions and two reserve/refund cards, twice-completed ultimate,
  temporary statuses, focus, third ordinary hit and barrage. Includes the prior
  Midas numeric fix; no later shield/overflow changes.
- The verified original two characters can draw Soul Return and Taboo Chant.
  The other three character timelines keep their original charge and R context;
  these two rewards remain unavailable to them pending verified cancellation
  and replay rules for their own timeline. Natural other-class attacks and the
  shared effects use the existing confirmed action, damage and input boundaries.
- The castle's real cooldown multiplier is applied once, then Extreme Focus
  works only for the E/R overlap. A single mirror encounter receives only one
  terminal reward; the actual final attack/skill death enables Hunter, card
  damage does not. Death source is runtime-only and cannot be supplied by a
  living actor in an archive. None of the new ledgers admit unrelated slot types.
- An outward dash does not grant contacts outside a painted cage. Trap/special
  movement still uses the existing physics. Garden timer damage and ambient
  hazards cannot refund an evasive charge. Only authored ordinary temporary
  enemy statuses use the shorter duration; puzzles, inertia and timed objects
  remain independent. Mia and Alice's real shields count as a direct collision
  when they absorb positive damage; neutral props are not focus targets.
- Marked attack clocks use actual frame overlap, including the original three
  experimental professions and the dedicated universal-weapon clocks.
  Luna's charged shot counts as ordinary damage when it really fires, not twice
  at both button press and release; active cooldown/casting presentation stays
  separate.

Commands (installed lockfile dependencies assumed):

```sh
node_modules/.bin/tsc --noEmit
node_modules/.bin/vitest run
node --import tsx tools/qa-chapter-legacy-check.ts PATH_TO_093BB6E
node --import tsx tools/qa-forest-card-natural.ts > natural-card.json
node_modules/.bin/vite build --mode private-qa --outDir ../private-dist
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/path/to/chromium \
  node tools/qa-forest-card-browser.mjs ../private-dist natural-card.json browser-receipt.json
```

The natural card browser runner uses the real application route. Its seed
means only an ordinary fixed seed supplied to the normal launch button; the
runner does not place a reward or inject a run. Timing variations in delivery of
keys can select a different legitimate draw; the earlier natural route at seed
134 demonstrated this, and is not a ready-control claim. The simulator and
native stage tests are not a new full four-chapter human playthrough or a
new public deployment. The balance of all builds is still not established.
