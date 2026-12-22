import {BOSS_MOTION_BASE_04,type BossMotionRole04,type BossMotionStage04} from "../core/chapterBossMotion04";
/** Admission list only: add a stage here only after its independent transparent WebP was reviewed. */
export const BOSS_POSE_APPROVED_04:readonly {role:BossMotionRole04;stage:BossMotionStage04}[] = [{role:"pudding",stage:"release"},{role:"mimi",stage:"release"},{role:"flora",stage:"release"},
 {role:"aili",stage:"release"},{role:"eina",stage:"release"},{role:"shion",stage:"release"},{role:"mia",stage:"release"},{role:"nicole",stage:"release"},
 {role:"warden",stage:"release"},{role:"wolfKing",stage:"release"},{role:"titan",stage:"release"},{role:"witch",stage:"release"},
 {role:"pudding",stage:"prepare"},{role:"witch",stage:"prepare"},{role:"mimi",stage:"prepare"},
 {role:"nicole",stage:"prepare"},{role:"warden",stage:"prepare"},{role:"wolfKing",stage:"prepare"},{role:"titan",stage:"prepare"},
 {role:"mia",stage:"prepare"},{role:"aili",stage:"prepare"},{role:"shion",stage:"prepare"},{role:"eina",stage:"prepare"}];
export const bossPoseId04=(role:BossMotionRole04,stage:BossMotionStage04)=>BOSS_MOTION_BASE_04[role]+".v04-"+stage;
export const v04BossPoseAssets=Object.fromEntries(BOSS_POSE_APPROVED_04.map(({role,stage})=>
 [bossPoseId04(role,stage),"v04-bosses/"+role+"-"+stage+".webp"]));
