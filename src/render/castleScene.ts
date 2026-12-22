import type Phaser from "phaser";
import { CASTLE_ARENA } from "../data/castleMap";
import { CASTLE_BELL_TEXT } from "../data/castleBells";
import { castleBellView, type CastleBellView } from "../core/castleBells";
import { ENEMIES } from "../data/content";
import type { Enemy, Rock, Run } from "../core/types";
type Graphics = Phaser.GameObjects.Graphics;
export interface CastleViewport { x: number; y: number; w: number; h: number }
interface Rect { x: number; y: number; w: number; h: number }
interface Point { x: number; y: number }
const CENTER_X = CASTLE_ARENA.hallCenter.x;
function rgbScale(color: number, scale: number): number {
  return (Math.round((color >> 16 & 255) * scale) << 16) |
    (Math.round((color >> 8 & 255) * scale) << 8) | Math.round((color & 255) * scale);
}
export function castleVisualState(s: Run) {
  const bell = castleBellView(s);
  const active = bell?.stage === "active" ||
    (bell?.stage === "resting" && bell.at <= (s.environment?.castleBell?.elapsed ?? -1));
  const kind = active ? bell?.kind : undefined;
  return {
    bell,
    blackout: kind === "blackout",
    stasis: kind === "timeStasis",
    lunarColor: kind === "bloodMoon" ? 0xb95771 : 0x874c63,
    floorLight: kind === "blackout" ? 0.75 : 1,
    lampStrength: kind === "blackout" ? 0.13 : 1,
    // Only the background palette is modified; upper layer has no wash.
    foregroundGain: 1,
  };
}

function boxIn(view: CastleViewport, x: number, y: number, w: number, h: number) {
  return x < view.x + view.w && y < view.y + view.h && x + w > view.x && y + h > view.y;
}
function polygon(g: Graphics, points: readonly Point[]) {
  g.beginPath();
  points.forEach(({ x, y }, i) => { if (i) g.lineTo(x, y); else g.moveTo(x, y); });
  g.closePath();
}
const chandeliers = [
  { x: 936, y: 830 }, { x: 2664, y: 830 }, { x: 924, y: 1330 }, { x: 2676, y: 1330 },
  { x: 927, y: 1830 }, { x: 2673, y: 1830 }, { x: 921, y: 2220 }, { x: 2679, y: 2220 },
  { x: 894, y: 2695 }, { x: 2706, y: 2695 }, { x: 1362, y: 3085 }, { x: 2238, y: 3085 },
  { x: 811, y: 493 }, { x: 2789, y: 493 },
] as const;
const windows = [620, 887, 1170, 1450, 2147, 2426, 2705, 2978] as const;
const FLOOR = 122;

/** Château ambience has no screen-covering overlay: it all lives under world drawings. */
export function paintCastleBackdrop(
  g: Graphics, s: Run, view: CastleViewport, low: boolean, textured = false, hasArt?:(p:{x:number;y:number})=>boolean,
) {
  const { blackout, floorLight, lampStrength, lunarColor, bell } = castleVisualState(s);
  const clock = s.environment!.castleBell!.elapsed;
  const x = (v: number) => v - view.x, y = (v: number) => v - view.y;
  const tone = (v: number) => rgbScale(v, floorLight);
  const rect = (r: Rect, color: number, alpha = 1) => {
    if (boxIn(view, r.x, r.y, r.w, r.h))
      g.fillStyle(tone(color), alpha).fillRect(x(r.x), y(r.y), r.w, r.h);
  };
  const outline = (r: Rect, width: number, color: number, alpha = 1) => {
    if (boxIn(view, r.x, r.y, r.w, r.h))
      g.lineStyle(width, tone(color), alpha).strokeRect(x(r.x), y(r.y), r.w, r.h);
  };
  const { hall, court, galleryLeft, galleryRight, carpet } = CASTLE_ARENA;
  if (!textured) g.fillStyle(tone(0x252034)).fillRect(0, 0, view.w, view.h);
  const floorAreas = [hall, court, galleryLeft, galleryRight];
  const ix0 = Math.max(0, Math.floor(view.x / FLOOR));
  const iy0 = Math.max(0, Math.floor(view.y / FLOOR));
  for (let ix = ix0; ix * FLOOR < Math.min(CASTLE_ARENA.world, view.x + view.w + FLOOR); ix++) {
    for (let iy = iy0; iy * FLOOR < Math.min(CASTLE_ARENA.world, view.y + view.h + FLOOR); iy++) {
      const a = ix * FLOOR, b = iy * FLOOR;
      const zone = floorAreas.findIndex((r) =>
        a + FLOOR / 2 >= r.x && a + FLOOR / 2 < r.x + r.w &&
        b + FLOOR / 2 >= r.y && b + FLOOR / 2 < r.y + r.h);
      const shade = (ix * 11 + iy * 7) % 6;
      const color = zone < 0 ? 0x2d273b : zone === 1 ? (shade > 2 ? 0x434052 : 0x352e43)
        : ((ix + iy) % 2 === 0 ? 0x4e455c : 0x332b42);
      rect({ x: a + 1, y: b + 1, w: FLOOR - 2, h: FLOOR - 2 }, color, textured ? 0.23 : 0.98);
      if (!textured && !low && zone !== 1 && shade === 2)
        g.lineStyle(1, tone(0x756a84), 0.27)
          .lineBetween(x(a + 20), y(b + 49), x(a + 105), y(b + 15));
    }
  }
  for (const area of floorAreas) {
    outline(area, 3, 0x6d5569, 0.8);
    outline({ x: area.x + 11, y: area.y + 11, w: area.w - 22, h: area.h - 22 }, 1, 0xa58169, 0.45);
  }
  rect(carpet, 0x602b4a);
  outline(carpet, 4, 0xb17773, 0.76);
  outline({ x: carpet.x + 12, y: carpet.y + 4, w: carpet.w - 24, h: carpet.h - 8 }, 2, 0x91616a, 0.72);
  if (boxIn(view, 1560, 680, 480, 1530)) {
    for (let at = Math.max(730, Math.floor(view.y / 116) * 116 + 34); at < Math.min(2190, view.y + view.h + 116); at += 116) {
      for (const edge of [carpet.x + 31, carpet.x + carpet.w - 31]) {
        g.lineStyle(1, tone(0xc88e79), 0.6);
        polygon(g, [{ x: x(edge), y: y(at - 9) }, { x: x(edge + 8), y: y(at) },
          { x: x(edge), y: y(at + 9) }, { x: x(edge - 8), y: y(at) }]);
        g.strokePath();
      }
    }
    const cy = CASTLE_ARENA.hallCenter.y;
    if (boxIn(view, CENTER_X - 300, cy - 250, 600, 500)) {
      g.lineStyle(2, tone(0xaa777b), 0.50).strokeEllipse(x(CENTER_X), y(cy), 368, 372);
      g.lineStyle(1, tone(0xc28c7c), 0.46).strokeEllipse(x(CENTER_X), y(cy), 344, 348);
      for (let i = 0; i < 12; i++) {
        const angle = i * Math.PI / 6;
        g.fillStyle(tone(0xc08b7b), 0.44).fillCircle(x(CENTER_X) + Math.cos(angle) * 172, y(cy) + Math.sin(angle) * 174, 3);
      }
    }
  }
  // The stone perimeter is floor engraving confined to the existing arena bounds.
  if(!s.chapterTerrain04){
    g.lineStyle(8, tone(0x59506a), .85).strokeRect(x(4), y(4), 3592, 3592);
    g.lineStyle(2, tone(0xa57978), .55).strokeRect(x(18), y(18), 3564, 3564);
  }

  const wall = { x: 278, y: 240, w: 3044, h: 385 };
  if (boxIn(view, wall.x, wall.y - 240, wall.w, wall.h + 240)) {
    rect(wall, 0x20192c);
    g.fillStyle(lunarColor, blackout ? 0.30 : 0.73).fillCircle(x(CENTER_X + 166), y(241), 118);
    g.fillStyle(tone(0x1f1930), 0.98).fillCircle(x(CENTER_X + 138), y(218), 104);
    for (const wx of windows) {
      if (!boxIn(view, wx - 72, 300, 144, 425)) continue;
      const a = x(wx), b = y(376);
      g.fillStyle(tone(0x352a43), 1);
      polygon(g, [{ x: a - 60, y: b + 133 }, { x: a - 60, y: b + 18 },
        { x: a, y: b - 48 }, { x: a + 60, y: b + 18 }, { x: a + 60, y: b + 133 }]);
      g.fillPath();
      g.lineStyle(4, tone(0x7f5c71), .85).strokePath();
      for (let i = -1; i <= 1; i++) {
        const q = i * 31;
        g.fillStyle(tone(i ? 0x68374d : 0xa54d65), blackout ? 0.56 : 0.84);
        polygon(g, [{ x: a + q - 13, y: b + 115 }, { x: a + q - 13, y: b + 26 },
          { x: a + q, y: b + (i ? -1 : -29) }, { x: a + q + 13, y: b + 26 },
          { x: a + q + 13, y: b + 115 }]);
        g.fillPath();
      }
      g.fillStyle(lunarColor, blackout ? 0.03 : 0.075);
      polygon(g, [{ x: a - 37, y: b + 113 }, { x: a + 37, y: b + 113 },
        { x: a + 124, y: b + 315 }, { x: a - 29, y: b + 315 }]);
      g.fillPath();
    }
    for (const edge of [558, 580, 606]) {
      g.lineStyle(edge === 580 ? 8 : 3, tone(0x624762), 0.9)
        .lineBetween(x(278), y(edge), x(3322), y(edge));
    }
  }

  for (const r of s.rocks) {
    if(!r.cavernObstacle){if(!hasArt?.(r))paintCastlePillar(g,r,view,floorLight);}
    else if(r.cavernObstacle.kind!=="orbit"){
      const tint=r.cavernObstacle.kind==="white"?0xddf7ff:r.cavernObstacle.kind==="violet"?0x9b65f0:0x709abc;
      g.fillStyle(tint,.72).fillCircle(x(r.x),y(r.y),r.r);
      g.lineStyle(2,tint,.95).strokeCircle(x(r.x),y(r.y),r.r);
    }
  }

  for (const { x: lx, y: ly } of chandeliers) {
    if (!boxIn(view, lx - 75, ly - 74, 150, 145)) continue;
    const a = x(lx), b = y(ly);
    g.fillStyle(tone(0x1d192e), 0.82).fillEllipse(a, b + 14, 58, 17);
    g.lineStyle(5, tone(0x98745a), .96).lineBetween(a, b + 13, a, b - 29);
    g.lineStyle(3, tone(0x98745a), .92).lineBetween(a - 20, b - 12, a + 20, b - 12);
    for (const d of [-17, 0, 17]) {
      const h = d ? 26 : 36;
      g.fillStyle(tone(0xa08a7d), .97).fillRoundedRect(a + d - 3, b - h, 6, 16, 1.5);
      if (blackout && d) continue;
      const glow = lampStrength * (0.92 + Math.sin(clock * 3.5 + d + ly) * 0.08);
      if (!low) g.fillStyle(0xefad73, .11 * glow).fillEllipse(a + d, b - h + 3, 58, 67);
      g.fillStyle(0xf7c78b, .88 * glow).fillEllipse(a + d, b - h - 6, 6, 12);
    }
  }
  paintRelics(g, view, floorLight);
  if (!low) {
    for (let i = 0; i < 17; i++) {
      const px = i % 2 ? 1250 + (i * 39 % 180) : 2160 + (i * 53 % 196);
      const py = 735 + (i * 257 % 2430);
      if (boxIn(view, px - 5, py - 2, 10, 6))
        g.fillStyle(tone(0x925472), 0.5).fillEllipse(x(px), y(py), 7, 4);
    }
  }
  paintBell(g, view, bell, clock, floorLight);
}

function paintCastlePillar(g: Graphics, r: Rock, view: CastleViewport, light: number) {
  if (!boxIn(view, r.x - r.r - 10, r.y - r.r - 22, 2 * r.r + 20, 2 * r.r + 34)) return;
  const x = r.x - view.x, y = r.y - view.y, l = (c: number) => rgbScale(c, light);
  g.fillStyle(l(0x151324), .92).fillCircle(x, y, r.r);
  g.lineStyle(2, l(0x9b7981), 0.82).strokeCircle(x, y, r.r);
  g.fillStyle(l(0x58475f), .95).fillEllipse(x, y - 9, r.r * 1.52, r.r * 1.42);
  g.lineStyle(3, l(0x896c80), .8).strokeEllipse(x, y - 9, r.r * 1.52, r.r * 1.42);
  g.fillStyle(l(0x746378), .93).fillEllipse(x, y - 19, r.r * .95, r.r * .69);
  g.lineStyle(1, l(0xb18b83), .93).strokeEllipse(x, y - 19, r.r * .95, r.r * .69);
}
function paintRelics(g: Graphics, view: CastleViewport, light: number) {
  const l = (c: number) => rgbScale(c, light);
  const x = (v: number) => v - view.x, y = (v: number) => v - view.y;
  // Edge vignettes, intentionally decorative; not placed after any enemy draw.
  if (boxIn(view, 622, 832, 170, 165)) {
    const a = x(654), b = y(843);
    g.lineStyle(5, l(0x806978), 0.90).lineBetween(a + 9, b + 93, a - 6, b + 144)
      .lineBetween(a + 90, b + 93, a + 104, b + 145);
    g.fillStyle(l(0x432b44)).fillRoundedRect(a, b, 96, 100, 7);
    g.lineStyle(6, l(0xab7865)).strokeRoundedRect(a, b, 96, 100, 6);
    g.fillStyle(l(0x98808e), .85).fillEllipse(a + 48, b + 51, 41, 55);
    g.lineStyle(3, l(0xc3a6a2), .84).lineBetween(a + 37, b + 26, a + 59, b + 54);
    g.fillStyle(l(0x65475c)).fillRect(a + 12, b + 65, 71, 21);
  }
  if (boxIn(view, 2794, 873, 148, 141)) {
    const a = x(2822), b = y(903);
    g.fillStyle(l(0x2a2138)).fillRoundedRect(a, b, 113, 73, 13);
    g.lineStyle(4, l(0xa17c78), .9).strokeRoundedRect(a, b, 113, 73, 13);
    for (let i = 0; i < 11; i++) g.fillStyle(l(i % 3 ? 0xa29a9e : 0x474254)).fillRect(a + 13 + i * 8, b + 47, 5, 17);
  }
  if (boxIn(view, 2991, 1334, 149, 160)) {
    const a = x(3063), b = y(1418);
    g.fillStyle(l(0x615471)).fillEllipse(a, b, 96, 136);
    g.lineStyle(6, l(0xa48082), .94).strokeEllipse(a, b, 96, 136);
    g.lineStyle(2, l(0xaf9aae), .63).lineBetween(a - 27, b + 24, a + 31, b - 28);
    g.fillStyle(l(0x36283c)).fillEllipse(a, b + 78, 117, 22);
  }
}
function paintBell(g: Graphics, view: CastleViewport, bell: CastleBellView, clock: number, light: number) {
  const { x, y } = CASTLE_ARENA.mobileBell;
  if (!boxIn(view, x - 137, y - 105, 274, 229)) return;
  const t = bell?.stage === "active" ? Math.max(0, clock - bell.at) : 99;
  const sway = Math.sin(t * 9) * Math.max(0, 1 - t / 1.3) * 12;
  const a = x - view.x, b = y - view.y;
  const color = (c: number) => rgbScale(c, light);
  g.fillStyle(color(0x231b30), .98).fillRoundedRect(a - 102, b - 88, 204, 190, 19);
  g.lineStyle(5, color(0x9b7774), .75).strokeRoundedRect(a - 102, b - 88, 204, 190, 19);
  g.fillStyle(color(0xaa7562), .98).fillRoundedRect(a - 41 + sway, b - 34, 82, 83, 29);
  g.fillStyle(color(0xdaa37e), .95).fillEllipse(a + sway, b + 36, 112, 28);
  g.fillStyle(color(0x51354a), .92).fillEllipse(a + sway, b + 41, 92, 17);
  g.fillStyle(color(0xe7ab7e), .95).fillCircle(a - sway, b + 54, 12);
  if (bell) {
    const hue = CASTLE_BELL_TEXT[bell.kind].color;
    g.fillStyle(hue, .85).fillCircle(a, b - 57, 3.5);
    if (t < 1.2) g.lineStyle(2, hue, .55 * (1 - t / 1.2)).strokeCircle(a, b + 10, 62 + t * 45);
  }
}
/** Background grade cannot touch these actor-side rings, attack data or danger layers. */
export function paintCastleEnemyOutline(
  g: Graphics, e: Enemy, x: number, y: number,
  style: ReturnType<typeof castleVisualState>,
) {
  const wraith = e.castleBellOrdinal !== undefined;
  const still = style.stasis && !e.elite && !ENEMIES[e.kind].boss;
  if (!wraith && !still && !style.blackout) return;
  const color = still ? 0xc7eeff : wraith ? 0xe1c7ff : 0xc7bbdd;
  g.lineStyle(4, 0x211a2f, .98).strokeCircle(x, y, e.r + 3);
  g.lineStyle(1.8, color, .9).strokeCircle(x, y, e.r + 3);
  if (still) g.lineStyle(1.5, color, .82).lineBetween(x - 4, y + e.r + 7, x - 4, y + e.r + 14)
    .lineBetween(x + 4, y + e.r + 7, x + 4, y + e.r + 14);
}
