import type {Bullet} from "../core/types";

/** Ordinary hostile swept bullet contact in Combat.projectiles is b.r + 16.
 * This is only the projectile hit point, not a claim about Boss area damage or safety. */
export const CHAPTER_PROJECTILE_PLAYER_RADIUS=16;
export const chapterHostileCoreRadius=(b:Pick<Bullet,"enemy"|"r"|"motion"|"life">)=>
  b.enemy&&b.life>0&&!(b.motion&&b.motion.wait>0)&&Number.isFinite(b.r)&&b.r>0 ? b.r : undefined;

type Guide= {

  fillStyle(color:number,alpha:number):unknown;
  fillCircle(x:number,y:number,r:number):unknown;
};
export function paintChapterHostileCore(g:Guide,b:Pick<Bullet,"enemy"|"r"|"motion"|"life">,x:number,y:number){
  const r=chapterHostileCoreRadius(b);if(r===undefined)return;
  g.fillStyle(0xfffbd4,1);g.fillCircle(x,y,r*.55);
}
export function paintChapterProjectileHitPoint(g:Guide,x:number,y:number){
  g.fillStyle(0x142531,1);g.fillCircle(x,y,3);
  g.fillStyle(0xdffcff,1);g.fillCircle(x,y,2);
}
