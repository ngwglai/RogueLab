# Chapter 04: physical rooms and garden paths

Base 8c39d7c (forest topology unchanged). The terrain data owns the explicit centers and radii. Adjacent discs have center stride no more than 1.58 radii and truly overlap. Exact collision discs back visual caps under existing textures. World scale, arena/mouth anchors, Boss sizes and ordinary numbers are unchanged.

- Cavern: two curved ridge partitions, two recessed galleries and open rear loop paths. North ridge breaks 234/244 units before other geometry. Four crossing/return axes and old spawn mouths retain localized clearances from new crystals. Seed/RNG retained.
- Castle: west/east side-room walls and wings, four hall entrances. Upper jamb gaps 252 units before columns; lower gaps 512. Lower mouths remain accessible.
- Garden: four L-shaped hedges around outer beds. At least 234 units geometric span for outer approaches before other props. Existing fountain and tea tables unchanged.
- Ground uses real existing swept movement. Pursuit uses this run's actual static pieces. Ordinary props and Forest are untouched. Both physical projectile owners are blocked by new walls. Existing scripted danger areas, intentional flight mastery, and valid blink landings are not changed.
- 04-only new database names are roguelab-four-chapters-04-rooms-v1[-preview]. No read/migration/deletion from prior runtime profile. Save decoding rejects removal or forgery of authored wall marker.
- Offline checks cover swept movement and bullets, actual pursuit, doorway and room endpoints with radius40, preserved original spawn mouths/arena and cumulative Boss/summon spawns. Still verify desktop/mobile wall legibility and actual same-seed populated frame-time plus selected Boss mechanics before release.

All three dedicated wall strips are texture-only Derivatives of reviewed masters. Runtime draws a strip only between two present real neighboring circles in the same authored chain, leaving real gaps untouched; width is limited to 98% of the union's narrowest bridge, and terminal caps retain existing decor below actors/telegraphs. Tests sample both strip edges against the registered geometry. Missing strip art retains the original connected dark terrain backing and prop sprites.

Backings use one fully opaque neutral material fill without individual inner dark rings, so overlap shows only the outer collision union; do not connect across unoccupied door geometry.
