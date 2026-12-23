import {atlasTasks,commonFrame} from "./fx/atlas";
import {completeChapterEdition} from "../core/chapterEdition";
import {sheets05,terrain05,sheetFrames05} from "../data/art05";
import {V04_GAIT_VISUALS,v04RangerWalkEnabled,rangerWalkSheet04} from "./v04RangerGait";
import {V04_TERRAIN_VISUALS,v04TerrainArtEnabled} from "./v04TerrainSprites";
import {V04_BOSS_VISUALS,v04BossArtEnabled} from "./v04BossArt";
import { V04_PLAYER_VISUALS, v04PlayerArtEnabled,v04PlayerSheet } from "./v04PlayerArt";
import { V04_TWIN_ART_IDS, V04_TWIN_SHEETS } from "./v04TwinPose";
const twinSheet=(id:string)=>id===V04_TWIN_ART_IDS[0]||id===V04_TWIN_ART_IDS[1]?V04_TWIN_SHEETS[id]:undefined;
import type Phaser from "phaser";
import { CHARACTER_SHEETS, FRAME_SIZE } from "../data/characterAnimations";
import { EFFECT_SHEETS } from "../data/effects";
import { FOREST_MOTION_SHEETS } from "../data/characterAnimations";
import { CASTLE_QA_VISUALS, CAVERN_QA_VISUALS, EXPERIMENTAL_VISUALS, GARDEN_QA_VISUALS, preparedArt, VISUALS } from "../data/visuals";
import { ASSET_IDS, decodeImage } from "../services/assets";
import type { Preparation } from "../services/preload";
import { localResourceUrl } from "../services/resourceUrl";
import { defaultArt } from "./art";

const categories: Record<string, string> = {
  animation: "角色动作",
  avatar: "角色头像",
  portrait: "角色立绘",
  map: "地图",
  vfx: "战斗特效",
  effect: "战斗特效",
  card: "卡牌",
  ui: "界面",
};

export function artTasks(
  textures: Phaser.Textures.TextureManager,
  includeCavernQa = false,
  includeGardenQa = false,
  includeCastleBossQa = false,
  selectedChapterKeys?:ReadonlySet<string>,
): Preparation[] {
  const packedFx = import.meta.env.MODE === "chapter-complete";
  const files = new Map<string, string[]>();
  const visuals = { ...(selectedChapterKeys?sheets05:{}), ...VISUALS, ...(includeCavernQa||selectedChapterKeys ? CAVERN_QA_VISUALS : {}),
    ...(includeGardenQa||selectedChapterKeys ? GARDEN_QA_VISUALS : {}),
    ...(includeCastleBossQa||selectedChapterKeys ? CASTLE_QA_VISUALS : {}),
    ...(selectedChapterKeys&&v04PlayerArtEnabled()?V04_PLAYER_VISUALS:{}),
    ...(selectedChapterKeys&&v04RangerWalkEnabled()?V04_GAIT_VISUALS:{}),
    ...(selectedChapterKeys&&v04BossArtEnabled()?V04_BOSS_VISUALS:{}),
    ...(selectedChapterKeys&&v04TerrainArtEnabled()?{...V04_TERRAIN_VISUALS,...(completeChapterEdition()?terrain05:{})}:{}) };
  for (const [id, path] of Object.entries(visuals)) {
    if(packedFx&&commonFrame(id)!==undefined)continue;
    if(selectedChapterKeys&&(!selectedChapterKeys.has(id)||textures.exists("builtin:"+id)))continue;
    if (!files.has(path)) files.set(path, []);
    files.get(path)!.push(id);
  }
  const tasks: Preparation[] = !selectedChapterKeys&&packedFx?atlasTasks(textures):[];
  for (const [path, ids] of files) {
    tasks.push({
      group: Object.hasOwn(sheets05,ids[0])?"星夜角色与首领":
        (ids[0].startsWith("cavern.") ? "洞窟验收素材" : ids[0].startsWith("garden.") ? "庭院验收素材" : ids[0].startsWith("castle.enemy.") ? "城堡首领验收素材" : (Object.hasOwn(V04_PLAYER_VISUALS,ids[0])||Object.hasOwn(V04_GAIT_VISUALS,ids[0])) ? "04角色样稿" : Object.hasOwn(V04_BOSS_VISUALS,ids[0]) ? "04首领样稿" : categories[ids[0].split(".")[0]]) ??
        ASSET_IDS.find((a) => a.id === ids[0])!.group,
      name: path,
      async prepare(attempt) {
        const url = await localResourceUrl("assets/" + path, attempt);
        const added: string[] = [];
        try {
          const img = await decodeImage(url, 120000);
          for (const id of ids) {
            const key = "builtin:" + id;
            const sheet = Object.hasOwn(sheets05,id)?{frameWidth:384,frameHeight:256,frames:sheetFrames05(id)}:twinSheet(id) ?? v04PlayerSheet(id) ?? rangerWalkSheet04(id) ?? FOREST_MOTION_SHEETS[id] ?? (CHARACTER_SHEETS[id]
              ? { frameWidth: FRAME_SIZE, frameHeight: FRAME_SIZE, frames: 8 }
              : EFFECT_SHEETS[id]);
            if (
              sheet &&
              Math.floor(img.width / sheet.frameWidth) *
                Math.floor(img.height / sheet.frameHeight) <
                sheet.frames
            )
              throw new Error("精灵图帧数不足");
            const existed = textures.exists(key);
            const texture = existed
              ? textures.get(key)
              : sheet
                ? textures.addSpriteSheet(key, img, {
                    ...sheet,
                    endFrame: sheet.frames - 1,
                  })
                : textures.addImage(key, img);
            if (!existed && texture) added.push(key);
            if (!texture || (sheet && !texture.has(String(sheet.frames - 1))))
              throw new Error("纹理初始化失败");
          }
          for (const id of ids) preparedArt.set(id, url);
        } catch (error) {
          for (const key of added) textures.remove(key);
          URL.revokeObjectURL(url.split("#")[0]);
          throw error;
        }
      },
      fallback: ids.includes("ui.world")
        ? undefined
        : () => {
            for (const id of ids) {
              const base =
                id.startsWith("animation.") || id.startsWith("portrait.")
                  ? "player." + id.split(".")[1]
                  : id;
              const canvas = defaultArt(base);
              preparedArt.set(id, canvas.toDataURL());
              if (!textures.exists(id) && !textures.addCanvas(id, canvas))
                throw new Error("备用纹理初始化失败：" + id);
            }
          },
    });
  }
  if(selectedChapterKeys)return tasks;
  for (const { id, group } of ASSET_IDS.filter((a) => !VISUALS[a.id])) {
    tasks.push({
      name: id,
      group,
      async prepare() {
        const canvas = defaultArt(id);
        if (!textures.exists(id) && !textures.addCanvas(id, canvas))
          throw new Error(id);
        preparedArt.set(id, canvas.toDataURL());
      },
    });
  }
  return tasks;
}

export function experimentalRoleArtTasks(textures:Phaser.Textures.TextureManager,role:string):Preparation[]{
  // Only battle poses enter texture memory. Portrait and icons use HTML
  // components, on demand from the hashed art map when that role is shown.
  const prefix="forest.player."+role;
  return Object.entries(EXPERIMENTAL_VISUALS).filter(([id])=>id===prefix||id.startsWith(prefix+".")).map(([id,path])=>({
    name:path,group:"实验职业动作",
    async prepare(attempt) {
      const key="builtin:"+id;
      if(textures.exists(key))return;
      const url=await localResourceUrl("assets/"+path,attempt);
      try {
        const img=await decodeImage(url,120000);
        if(img.width!==256||img.height!==256||!textures.addImage(key,img))throw new Error("实验角色动作帧尺寸不正确。");
      } finally { URL.revokeObjectURL(url.split("#")[0]); }
    },
  }));
}
