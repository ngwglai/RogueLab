import type Phaser from "phaser";
import manifest from "./common.json";
import { localResourceUrl } from "../../services/resourceUrl";
import { decodeImage } from "../../services/assets";
import type { Preparation } from "../../services/preload";

// Row-major. Transparent padding prevents sampling the neighbouring cell.
export const frames = {
  candy: 0,
  roll: 1,
  caramel: 2,
  cream: 3,
  blue: 4,
  yellow: 5,
  gear: 6,
  butterfly: 7,
  violin: 8,
  piano: 9,
  drum: 10,
  harp: 11,
  flute: 12,
  note: 13,
  crystal: 14,
  claw: 15,
  ice: 16,
  rock: 17,
  spear: 18,
  arrow: 19,
  wind: 20,
  hammer: 21,
  comet: 22,
  wing: 23,
  flame: 24,
  lava: 25,
  star: 26,
  moon: 27,
  blossom: 28,
  bat: 29,
  bolt: 30,
  drop: 31,
} as const;
export const atlasKey = "fx.charms";
export const cell = 128;
export const commonKey = "fx.common";
const index: Readonly<Record<string, { start: number; count: number }>> =
  manifest.frames;
export function commonFrame(id: string, frame = 0) {
  if (!Object.hasOwn(index, id)) return;
  const row = index[id];
  return Number.isInteger(frame) && frame >= 0 && frame < row.count
    ? row.start + frame
    : undefined;
}
export function atlasTasks(
  textures: Phaser.Textures.TextureManager,
): Preparation[] {
  return [commonKey, atlasKey].map((key) => {
    const common = key === commonKey;
    const path = "assets/fx/" + (common ? "common" : "charms") + ".webp";
    const size = common ? manifest.cell : cell,
      margin = common ? manifest.padding : 0;
    const count = common
      ? Object.values(index).reduce((n, r) => n + r.count, 0)
      : Object.keys(frames).length;
    const columns = common ? manifest.columns : 4,
      stride = size + 2 * margin;
    return {
      name: path,
      group: "战斗特效",
      // Keep geometry and warning boundaries available if the image fails twice.
      fallback() {
        /* Scene brushes and text substitute for missing sprites. */
      },
      async prepare(attempt) {
        if (textures.exists(key)) return;
        const url = await localResourceUrl(path, attempt);
        try {
          const img = await decodeImage(url, 120000);
          if (
            img.width !== stride * columns ||
            img.height !== stride * Math.ceil(count / columns)
          )
            throw Error("特效图集尺寸不匹配");
          const tex = textures.addSpriteSheet(key, img, {
            frameWidth: size,
            frameHeight: size,
            margin,
            spacing: 2 * margin,
            endFrame: count - 1,
          });
          if (!tex || !tex.has(String(count - 1))) {
            if (tex) textures.remove(key);
            throw Error("特效图集不完整");
          }
        } finally {
          URL.revokeObjectURL(url.split("#")[0]);
        }
      },
    };
  });
}
export type Charm = (
  name: keyof typeof frames,
  x: number,
  y: number,
  size: number,
  rotation?: number,
  alpha?: number,
  depth?: number,
) => boolean;
