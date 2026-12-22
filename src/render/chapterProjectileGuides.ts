import type {Bullet} from "../core/types";

/** Ordinary hostile swept bullet contact in Combat.projectiles is b.r + 16.
 * This is only the projectile hit point, not a claim about Boss area damage or safety. */
export const CHAPTER_PROJECTILE_PLAYER_RADIUS=16;
export const chapterHostileCoreRadius=(b:Pick<Bullet,"enemy"|"r"|"motion"|"life">)=>
  b.enemy&&b.life>0&&!(b.motion&&b.motion.wait>0)&&Number.isFinite(b.r)&&b.r>0 ? b.r : undefined;

type Guide= {
  lineStyle(width:number,color:number,alpha:number):unknown;
  strokeCircle(x:number,y:number,r:number):unknown;
  fillStyle(color:number,alpha:number):unknown;
  fillCircle(x:number,y:number,r:number):unknown;
};
export function paintChapterHostileCore(g:Guide,b:Pick<Bullet,"enemy"|"r"|"motion"|"life">,x:number,y:number){
  const r=chapterHostileCoreRadius(b);if(r===undefined)return;
  g.lineStyle(3.5,0x180c2b,1);g.strokeCircle(x,y,r);
  g.lineStyle(1.5,0xfffcdf,1);g.strokeCircle(x,y,r);
}
export function paintChapterProjectileHitPoint(g:Guide,x:number,y:number){
  const r=CHAPTER_PROJECTILE_PLAYER_RADIUS;
  g.lineStyle(3,0x142531,1);g.strokeCircle(x,y,r);
  g.lineStyle(1.3,0xb7faff,1);g.strokeCircle(x,y,r);
  g.fillStyle(0xdffcff,1);g.fillCircle(x,y,2);
}
