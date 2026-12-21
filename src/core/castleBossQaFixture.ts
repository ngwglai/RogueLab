import {createRun} from "./create";
import {newWave} from "./waves";
import {CASTLE_MAP_ID,CASTLE_RULESET} from "../data/castleMap";

export const CASTLE_QA_WAVES=[0,5,10,15,20] as const;
/** Complete ordinary prior wave before a non-mutating setup. No pre-spawned actors, HP, victory or progress writes. */
export function createCastleBossQaRun(wave:number,seed=4027){
 if(!CASTLE_QA_WAVES.some(x=>x===wave))throw new Error("非城堡 QA 关卡");
 const s=createRun("endless","ranger",seed,undefined,undefined,CASTLE_MAP_ID,CASTLE_RULESET);
 s.castleBossQa=1;
 if(wave>0){
  const w=s.wave=newWave(wave-1,0);
  w.processed=w.spawned=w.budget;
  w.announced=true;w.status="active";s.time=w.duration-.12;s.bossIndex=wave/5-1;
 }
 return s;
}
