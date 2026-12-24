import {cavernTell} from "../core/cavernBoss";
import {twinRelease04,twinLinkVisible} from "../core/cavernTwins";
import type Phaser from "phaser";
import type {Bullet,Effect,Run,Vec,Zone} from "../core/types";
import {moonRingRadius} from "../core/castleMoonRings";
import {selenaLinks} from "../core/castleSelena";
import {visualEvents04,type ImpactRole04,type VisualEvent04} from "../core/chapterVisualEvents04";
import {forestShape} from "../core/forestCombatState";

export const v04SkillVfxEnabled=()=>import.meta.env?.MODE==="chapter-complete"&&import.meta.env?.VITE_CHAPTER_SKILL_VFX==="1";
type G=Phaser.GameObjects.Graphics;
type Project=(p:Vec)=>Vec;
export type AuthoredCue04="cleave"|"arrow-release"|"crystal-beam"|"star-impact"|"ember-birth"|"dread"|"ward"|"blade-storm"|"petal-heal"|"focus-chord"|"magic-amp"|"ember-crown"|"ward-convert"|"gust"|"fire-pulse"|"rose-counter"|"arrow-volley"|"sword-ready";
const cueKinds:Readonly<Record<string,AuthoredCue04>>={
 forestCleave:"cleave",liefArrows:"arrow-release",lunaBeam:"crystal-beam",lunaFocus:"crystal-beam",lunaImpact:"star-impact",
 feiyeBorn:"ember-birth",feiyeEmber:"ember-birth",feiyeDread:"dread",meiluWard:"ward",meiluReverse:"ward",
 eirinStorm:"blade-storm",meiluBloom:"petal-heal",liefVolleyCharge:"focus-chord",lunaAmp:"magic-amp",
 feiyeFrenzy:"ember-crown",meiluConvert:"ward-convert",
 heavyReady:"sword-ready",liefVolley:"arrow-volley",liefGust:"gust",eirinGuard:"ward",lunaEcho:"crystal-beam",
 feiyePulse:"fire-pulse",meiluCounter:"rose-counter",meiluRing:"rose-counter"
};
export function authoredCue04(e:Effect){
 const kind=cueKinds[e.kind],shape=forestShape(e);
 if(!kind||!shape||!Number.isFinite(e.life)||e.life<=0||!Number.isFinite(e.maxLife)||e.maxLife<=0||
    !Number.isFinite(shape.radius)||shape.radius<=0)return undefined;
 const u=Math.min(1,Math.max(0,1-e.life/e.maxLife));
 return {kind,shape,u,fade:Math.sqrt(1-u)};
}
const radial=(p:Vec,r:number,a:number):Vec=>({x:p.x+r*Math.cos(a),y:p.y+r*Math.sin(a)});
const interp=(a:Vec,b:Vec,t:number)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
function polygon(g:G,pts:readonly Vec[],tint:number,alpha:number){
 if(!alpha)return;
 g.fillStyle(tint,alpha);g.beginPath();
 pts.forEach((p,i)=>i?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y));
 g.closePath().fillPath();
}
function diamond(g:G,p:Vec,r:number,a:number,alpha:number,bright:number,shadow:number){
 const v=[radial(p,r,a),radial(p,r*.44,a+Math.PI/2),radial(p,r*.7,a+Math.PI),radial(p,r*.44,a-Math.PI/2)];
 polygon(g,v,shadow,alpha);
 polygon(g,[v[0],v[1],p,v[3]],bright,alpha*.95);
}
function blade(g:G,p:Vec,r:number,a:number,b:number,alpha:number,white:number,gold:number){
 // Filled tapered blade ribbon rather than solid fan. Outer edge strictly inside resolved shape.
 const angles=Array.from({length:9},(_,i)=>a+(b-a)*i/8);
 const ext=angles.map(t=>radial(p,r,t));
 const inner=angles.slice().reverse().map((t,i)=>radial(p,r*(.74+.22*(i/8)**1.7),t));
 if(Math.abs(b-a)<.02)return;
 polygon(g,[...ext,...inner],gold,alpha*.46);
 const slim=angles.slice().reverse().map((t,i)=>radial(p,r*(.91+.065*(i/8)**1.5),t));
 polygon(g,[...ext,...slim],white,alpha*.92);
}
const onScreen=(p:Vec,r:number,w:number,h:number)=>p.x+r>=0&&p.x-r<=w&&p.y+r>=0&&p.y-r<=h;
function authoredBurst(g:G,k:ReturnType<typeof authoredCue04>&{},point:Vec){
 const {kind,shape,u,fade}=k,r=shape.radius,theta=shape.angle??0;
 if(kind==="cleave"){
   const half=shape.halfAngle??0;
   blade(g,point,r*(.64+.36*Math.min(1,u*2.9)),theta-half,theta-half+half*2*Math.min(1,.20+u*2.8),fade,0xffffdc,0xeabe74);
 }else if(kind==="arrow-release"){
   const half=shape.halfAngle??0, reach=Math.min(60,r*.27);
   for(let j=-2;j<=2;j++){
    const a=theta+half*j*.5, tip=radial(point,reach*(.5+.4*u),a), tail=radial(point,reach*(.21+.3*u),a);
    g.lineStyle(2,0xe6fff0,fade*.63).lineBetween(tail.x,tail.y,tip.x,tip.y);
    diamond(g,tip,5,a,fade*.8,0xfeffe8,0x79c6bc);
   }
 }else if(kind==="arrow-volley"){
   const half=shape.halfAngle??0;
   for(let j=-3;j<=3;j++){
    const a=theta+(shape.shape==="circle"?j*Math.PI*2/7:j*half/3), tip=radial(point,r*(.40+.50*u),a),tail=radial(point,r*(.16+.43*u),a);
    g.lineStyle(1.6,0xa8e5d6,fade*.72).lineBetween(tail.x,tail.y,tip.x,tip.y);
    diamond(g,tip,Math.min(8,r*.04),a,fade*.85,0xf5ffdc,0x52abaf);
   }
 }else if(kind==="crystal-beam"){
   const width=Math.max(1,shape.width??1),end=radial(point,r,theta),tip=radial(point,r*.91,theta);
   polygon(g,[point,radial(tip,width*.29,theta+Math.PI/2),end,radial(tip,width*.29,theta-Math.PI/2)],0xc9edff,fade*.74);
   for(let i=1;i<=4;i++){
    const c=interp(point,end,(i+u*.28)/5);
    diamond(g,c,Math.min(8,width*.37),theta,fade*.46,0xebffff,0x7464b6);
   }
 }else if(kind==="star-impact"){
   const peak=Math.max(0,1-u*2.7);
   if(peak>0){
    for(const [width,color,alpha] of [[.23,0x8264ff,.25],[.12,0x8fffff,.55],[.05,0xfffcef,.96]]){
      const dx=r*width*peak,h=Math.min(500,2.5*r);
      polygon(g,[{x:point.x-dx,y:point.y-h},{x:point.x+dx,y:point.y-h},
       {x:point.x+dx*.65,y:point.y},{x:point.x-dx*.65,y:point.y}],color,alpha*peak);
    }
   }
   for(let i=0;i<12;i++){
    const angle=i*Math.PI/6+.21;
    const end=radial(point,r*(.36+.63*Math.sqrt(u)),angle);
    const mid=interp(point,end,.52);
    polygon(g,[point,radial(mid,6*fade,angle+1.57),end,radial(mid,3*fade,angle-1.57)],i%2?0xffefaf:0x99eafa,.63*fade);
   }
   // Released/impact token only; no fake waiting time for falling art.
   for(let i=0;i<6;i++){
    const a=i*Math.PI/3 + .37, c=radial(point,r*(.31+.39*u),a);
    diamond(g,c,Math.min(17,r*.11)*(1-u*.68),a-.21,fade*.8,0xf7fff0,0x9887db);
   }
   diamond(g,point,Math.min(29,r*.25)*(1-u*.55),-Math.PI/2,fade,0xecffff,0x7269b4);
 }else if(kind==="ember-birth"||kind==="dread"){
   for(let i=0;i<5;i++){
    const a=i*2*Math.PI/5 + .7, q=radial(point,r*(.36+.25*u),a), v=Math.min(16,r*.22)*fade;
    const s={x:q.x+v*.20,y:q.y-v*1.70},t={x:q.x-v*.8,y:q.y-v*.23};
    polygon(g,[s,{x:q.x+v*.95,y:q.y-v*.57},{x:q.x+v*.55,y:q.y+v*.18},t,q],kind==="dread"?0xa383ce:0xebae68,fade*.72);
    diamond(g,{x:q.x,y:q.y-v*.4},v*.56,-Math.PI/2,fade*.63,kind==="dread"?0xe0c8ff:0xfff5bf,0xbc6f7b);
   }
 }else if(kind==="blade-storm"){
   for(let j=0;j<4;j++){
    const a=j*Math.PI/2+u*2.5;
    blade(g,point,r*(.67+.22*u),a,a+.84,fade*.86,0xfff2db,0xd7a374);
   }
 }else if(kind==="petal-heal"){
   for(let j=0;j<6;j++){
    const a=j*Math.PI/3+.28+u*.54, q=radial(point,r*(.24+.58*u),a);
    const n=radial(q,9,a),l=radial(q,5,a+1.57),m=radial(q,6,a+3.14),rr=radial(q,5,a-1.57);
    polygon(g,[n,radial(l,2,a),l,m,rr,radial(rr,2,a)],0xffd3e5,fade*.83);
    polygon(g,[n,l,q,rr],0xffffdc,fade*.60);
   }
 }else if(kind==="focus-chord"){
   for(let j=0;j<5;j++){
    const a=j*Math.PI*2/5,dist=Math.min(46,r)*(.54+.42*fade),q=radial(point,dist,a);
    const tail=radial(q,8,a);
    g.lineStyle(1.45,0xb2e9ce,.48*fade).lineBetween(tail.x,tail.y,q.x,q.y);
    diamond(g,q,4.8,a,fade*.7,0xe7ffe8,0x55a590);
   }
 }else if(kind==="magic-amp"){
   for(let j=0;j<4;j++){
    const a=j*Math.PI/2 + u, tip=radial(point,r*.8,a), inner=radial(point,r*.6,a);
    diamond(g,tip,6,a,fade*.76,0xeff7ff,0x9083d2);
    polygon(g,[tip,radial(inner,4,a-1.1),inner,radial(inner,4,a+1.1)],0xcac1fa,fade*.42);
   }
 }else if(kind==="ember-crown"){
   for(let j=0;j<5;j++){
    const a=j*Math.PI*2/5+u,tip=radial(point,r*(.49+.42*u),a),inner=radial(point,r*.45,a);
    const l=radial(tip,5,a+Math.PI*.62),rr=radial(tip,5,a-Math.PI*.62);
    polygon(g,[tip,l,inner,rr],0xf5b26b,fade*.7);
    polygon(g,[tip,l,inner],0xffedd3,fade*.72);
   }
 }else if(kind==="ward-convert"){
   // Meilu Convert is a confirmed reversal/conversion effect, not an inferred loss of shield.
   for(let j=0;j<6;j++){
    const a=j*Math.PI/3+.12,q=radial(point,r*(.30+.59*u),a);
    diamond(g,q,8*fade,a+.5,fade*.74,0xfff8e0,0xe3accc);
   }
 }else if(kind==="sword-ready"){
   // Q arms the next cleave: draw a raised blade glint, not an extra attack.
   const a=-1.22, root=radial(point,r*.22,-Math.PI/2), tip=radial(root,r*.49,a);
   polygon(g,[radial(root,r*.08,a+1.57),tip,radial(root,r*.075,a-1.57),root],0xfff1c1,fade*.93);
   diamond(g,tip,r*.09,a,fade*.86,0xfffff0,0xe1ad6c);
 }else if(kind==="gust"){
   for(let j=0;j<3;j++){
     const a=(j-1)*.47+u*.6;
     blade(g,point,r*(.58+.34*u),a-.80,a+.70,fade*.72,0xd7ffeb,0x56cbaf);
   }
 }else if(kind==="fire-pulse"||kind==="rose-counter"){
   const fire=kind==="fire-pulse";
   for(let j=0;j<8;j++){
    const a=j*Math.PI/4+.16,base=radial(point,r*(.39+.35*u),a);
    const tip=radial(point,r*(.64+.32*u),a+.11);
    const outer=radial(base,r*.13,a+.95),inner=radial(base,r*.08,a-.74);
    polygon(g,[base,outer,tip,inner],fire?0xe05643:0xc35b88,fade*.68);
    polygon(g,[base,tip,inner],fire?0xffe18d:0xffe5ed,fade*.9);
   }
 }else if(kind==="ward"){
   const center={x:point.x,y:point.y-7},q=r*(.55+.29*u);
   for(let i=0;i<6;i++){
    const a=i*Math.PI/3,b=a+Math.PI*.30;
    blade(g,center,q,a,b,fade*.49,0xfff5e0,0xb7a0dc);
    diamond(g,radial(center,q,a),4.6,a,fade*.70,0xffefd2,0xbd9bcc);
   }
 }
}
export function paintAuthoredSkillVfx04(g:G,s:Pick<Run,"chapterTerrain04">&Partial<Pick<Run,"zones"|"enemies"|"player"|"time">>,fx:readonly Effect[],project:Project,screen:{width:number;height:number},budget=7){
 if(!s.chapterTerrain04||budget<=0)return 0;
 let n=0;
 for(let i=fx.length-1;i>=Math.max(0,fx.length-40)&&n<budget;i--){
  const c=authoredCue04(fx[i]);if(!c)continue;
  const p=project(fx[i]);
  if(!onScreen(p,c.shape.radius,screen.width,screen.height))continue;
  authoredBurst(g,c,p);n++;
 }
 for(const event of visualEvents04(s))if(event.kind==="role-contact")paintRoleContact04(g,event,project,screen);
 return n;
}
export function paintHostedCombatVfx04(g:G,s:Pick<Run,"chapterTerrain04">&Partial<Pick<Run,"zones"|"enemies"|"player"|"time">>,
 fx:readonly Effect[],project:Project,screen:{width:number;height:number},budget=6){
 if(!s.chapterTerrain04||budget<=0)return;
 paintZoneBodies(g,s.zones,s.enemies,project,screen,budget);
 paintForestActors(g,s.enemies,fx,project,screen);
 if(s.enemies?.length)paintActiveHosts04(g,s,project,screen);
 for(const event of visualEvents04(s))if(event.kind!=="role-contact")paintReceipt04(g,event,project,screen);
}
export function hostilePrism04(b:Pick<Bullet,"source"|"enemy"|"kind"|"r"|"life"|"vx"|"vy">){
 if(!b.enemy||b.source!=="narlie"||b.kind!=="enemy"||b.life<=0||!Number.isFinite(b.r)||b.r<=0||
    !Number.isFinite(b.vx)||!Number.isFinite(b.vy))return undefined;
 return {axis:Math.atan2(b.vy,b.vx),radius:b.r};
}
type Shot=Pick<Bullet,"source"|"enemy"|"kind"|"r"|"life"|"vx"|"vy">;
type Material="crystal"|"blade"|"thorn"|"claw"|"ember"|"candy"|"gear"|"moon"|"silk"|"hex";
const ownerMaterial:Readonly<Partial<Record<string,Material>>>=Object.freeze({
 narlie:"crystal",noya:"blade",titan:"crystal",crystalQueen:"crystal",warden:"thorn",flora:"thorn",
 wolfKing:"claw",witch:"moon",mimi:"candy",pudding:"candy",candyWitch:"candy",nicole:"gear",
 aili:"silk",alice:"silk",eina:"gear",shion:"blade",mia:"moon",selena:"moon",eclipseSaint:"moon",
 mirrorMaiden:"crystal",mirror:"crystal",archer:"blade",seer:"hex",hexer:"hex",shaman:"thorn",
 ghost:"silk",bomber:"ember",fairy:"hex",butterfly:"hex",
});
export function hostileMaterial04(b:Shot){
 if(!b.enemy||!Number.isFinite(b.life)||b.life<=0||!Number.isFinite(b.r)||b.r<=0||
  !Number.isFinite(b.vx)||!Number.isFinite(b.vy))return;
 const material=Object.hasOwn(ownerMaterial,b.source)?ownerMaterial[b.source]:undefined;
 if(material)return {material,radius:b.r,axis:Math.atan2(b.vy,b.vx)};
}
const materialTint:Record<Material,number>={
 crystal:0xffe4fe,blade:0xfff0d7,thorn:0xffdaba,claw:0xffddd6,ember:0xffdf92,
 candy:0xffdee9,gear:0xffe4ad,moon:0xffd9ff,silk:0xf8deff,hex:0xffdbed,
};
const shapes:Record<Exclude<Material,"crystal">,readonly (readonly [number,number])[]>={
  blade:[[.9,0],[-.24,.31],[-.58,.58],[-.42,0],[-.58,-.58],[-.24,-.31]],
  thorn:[[.85,0],[.15,.17],[-.36,.66],[-.20,.08],[-.71,-.19],[-.18,-.2],[.17,-.54],[.36,-.16]],
  claw:[[.86,-.34],[.53,.15],[.07,.58],[-.66,.46],[-.10,.24],[.28,-.07],[.1,-.35]],
  ember:[[.85,0],[.43,.39],[-.02,.57],[-.51,.34],[-.83,-.1],[-.3,-.04],[-.48,-.56],[.31,-.4]],
  candy:[[.83,.43],[.49,.25],[.16,.47],[-.23,.47],[-.53,.18],[-.86,.35],[-.77,-.42],[-.45,-.21],[-.14,-.46],[.24,-.44],[.49,-.18],[.83,-.39]],
  gear:[[.87,-.11],[.72,.27],[.48,.26],[.34,.42],[.39,.64],[.04,.84],[-.08,.56],[-.31,.47],[-.54,.62],[-.73,.29],[-.51,.12],[-.5,-.17],[-.75,-.26],[-.55,-.61],[-.29,-.47],[-.05,-.55],[.04,-.84],[.39,-.65],[.34,-.42],[.52,-.25],[.75,-.29]],
  moon:[[.72,-.45],[.54,.08],[.16,.46],[-.62,.47],[-.38,.74],[.2,.75],[.63,.47],[.85,.05]],
  silk:[[.83,-.18],[.35,.33],[-.02,-.07],[-.53,.52],[-.73,.2],[-.07,-.57],[.28,-.22],[.64,-.44]],
  hex:[[.81,0],[.30,.45],[-.27,.47],[-.72,0],[-.27,-.47],[.30,-.45]],
 };
function shotCore(g:G,p:Vec,r:number,a:number,k:Material){
 // Every vertex is within the real collision disc; the original hostile silhouette remains.
 const ca=Math.cos(a),sa=Math.sin(a);
 const q=(x:number,y:number)=>({x:p.x+r*(x*ca-y*sa),y:p.y+r*(x*sa+y*ca)});
 const core=materialTint[k],back=0xd94f80;
 if(k==="crystal"){diamond(g,p,r*.89,a,.94,core,back);return;}
 polygon(g,shapes[k].map(([x,y])=>q(x,y)),core,.94);
 if(k==="gear")g.fillStyle(back,1).fillCircle(p.x,p.y,r*.235);
 else if(k!=="moon"&&k!=="silk")polygon(g,[q(.33,0),q(-.19,.16),q(-.39,0),q(-.19,-.16)],back,.84);
}
export function paintHostilePrisms04(g:G,bullets:readonly Bullet[],project:Project,screen:{width:number;height:number},budget=120){
 // Budget applies to decorative inlays only; the stock core stays on ALL bullets.
 let drawn=0;
 if(budget<=0)return drawn;
 for(const b of bullets){
   const m=hostileMaterial04(b);
   if(!m)continue;
   const p=project(b);
   if(!onScreen(p,b.r,screen.width,screen.height))continue;
   shotCore(g,p,m.radius,m.axis,m.material);
   if(++drawn>=budget)break;
 }
 return drawn;
}


export function zoneBody04(z:Zone){
 if(!z.enemy||z.delay>0||!Number.isFinite(z.delay)||!Number.isFinite(z.life)||z.life<=0||
   !Number.isFinite(z.r)||z.r<=0||!Object.hasOwn(ownerMaterial,z.source))return;
 // Wolf dash forecasts are not hitboxes. The live wolf body already supplies the hit and visual.
 if(z.kind==="forestBite"||z.kind==="forestHunt")return;
 if(z.shape?.kind==="fan"&&z.shape.halfAngle<Math.PI-.001)return;
 if(z.shape&&(!Number.isFinite(z.shape.length)||z.shape.length<=0||!Number.isFinite(z.shape.angle)))return;
 return {material:ownerMaterial[z.source]!,extent:z.shape?.length??z.r,
   kind:z.shape?.kind==="bar"?"lane":"burst",owner:z.shape?.owner??z.forestOwner??z.cavern25Owner??z.garden25Owner} as const;
}
function paintZoneBodies(g:G,zones:readonly Zone[]|undefined,enemies:Run["enemies"]|undefined,project:Project,
 screen:{width:number;height:number},budget:number){
 if(!zones?.length)return;
 let n=0;
 for(const z of zones){
   if(z.enemy&&z.life>0&&z.kind==="forestLoneRoar"&&z.source==="wolfKing"){
     const p=project(z),d=z.r;
     if(!onScreen(p,d,screen.width,screen.height))continue;
     const waiting=z.delay>0,k=waiting?1-Math.min(1,z.delay/.7):1-Math.min(1,z.life/.22);
     for(let i=0;i<11;i++){
       const a=i*Math.PI*2/11+.2;
       const r=d*(waiting?.88-.59*k:.3+.69*k);
       const v=radial(p,r,a),w=radial(p,r*.72,a+.15);
       blade(g,p,r,a,a+.46,waiting?.38:.83,0xfff5cc,0xe78a6f);
       polygon(g,[v,w,radial(w,8,a+1.5)],i%2?0xfbbc77:0xe4edb5,.75);
     }
     if(++n>=budget)break;
     continue;
   }
   const cue=zoneBody04(z);if(!cue)continue;
   if(cue.owner!==undefined&&enemies&&!enemies.some(e=>e.id===cue.owner&&e.hp>0))continue;
   const p=project(z),extent=cue.extent;
   if(!onScreen(p,extent+z.r,screen.width,screen.height))continue;
   const alpha=Math.min(1,z.life*6);
   if(cue.kind==="lane"){
     const angle=z.shape!.angle;
     for(let j=-2;j<=2;j++){
       const q=radial(p,extent*j/6,angle);
       shotCore(g,q,Math.min(z.r*.66,extent*.12,17)*alpha,angle,cue.material);
     }
   }else{
     for(let j=0;j<6;j++){
       const a=j*Math.PI/3+z.id*.17;
       const q=radial(p,extent*(.26+.32*(1-alpha)),a);
       shotCore(g,q,Math.min(extent*.19,19)*alpha,a,cue.material);
     }
   }
   if(++n>=budget)break;
 }
}


function paintForestActors(g:G,enemies:Run["enemies"]|undefined,fx:readonly Effect[],project:Project,screen:{width:number;height:number}){
 const pack=fx.slice(-30).find(e=>e.kind==="forestPackCall"&&e.life>0&&e.maxLife>0&&Number.isInteger(e.r)&&e.r>=1&&e.r<=3);
 if(pack){
   // The engine publishes one count AFTER spawning. These are burst marks, not proxy wolves nor a hit area.
   const p=project(pack),fade=Math.min(1,pack.life/pack.maxLife);
   if(onScreen(p,55,screen.width,screen.height))for(let i=0;i<pack.r;i++){
     const a=-Math.PI*.5+(i-(pack.r-1)/2)*.71;
     shotCore(g,radial(p,32+13*(1-fade),a),13*fade,a,"claw");
   }
 }
 if(!enemies?.length)return;
 let n=0;
 for(const e of enemies){
   if(e.hp<=0||!e.forestTarget||!(e.r>0))continue;
   const target=e.forestTarget;
   if(!["bramble","thorn","sun","star","bite"].includes(target.kind))continue;
   if(!enemies.some(owner=>owner.id===target.owner&&owner.hp>0))continue;
   const p=project(e);
   if(!onScreen(p,e.r,screen.width,screen.height))continue;
   // Living authored hazards only: adorn the actor, never synthesize a delayed-damage patch.
   const kind=target.kind==="bite"?"claw":target.kind==="sun"||target.kind==="star"?"crystal":"thorn";
   for(let i=0;i<3;i++){
    const a=i*Math.PI*2/3+.22;
    shotCore(g,radial(p,e.r*.40,a),e.r*.38,a,kind);
   }
   if(++n>=12)break;
 }
}


type LiveRun04=Partial<Pick<Run,"enemies"|"player"|"time">>;
type HostBody04=
 {kind:"thread"|"clock-link";p:Vec;end:Vec;id:number}|
 {kind:"gravity"|"vacuum"|"cream";p:Vec;r:number;axis:number;id:number}|
 {kind:"clock-ring";p:Vec;r:number;gap:number;halfGap:number;band:number;id:number};
export function activeHostBodies04(s:LiveRun04):HostBody04[]{
 const out:HostBody04[]=[];
 for(const boss of s.enemies??[]){
  if(boss.hp<=0)continue;
  const a=boss.gardenAili,l=a?.link;
  if(l&&l.ttl>0&&s.player){
   const puppet=a!.puppets.find(p=>p.id===l.to&&p.hp>0);
   if(puppet)out.push({kind:"thread",p:puppet.p,end:s.player,id:boss.id});
  }
  const pud=boss.gardenBoss;
  if(pud?.kind==="pudding"&&pud.stage==="active"&&pud.timer>0&&(pud.move==="vacuum"||pud.move==="cream"))
   out.push({kind:pud.move,p:pud.p,r:(pud.move==="vacuum"?260:226)+pud.r,axis:Math.atan2(pud.dir.y,pud.dir.x),id:boss.id});
  const clock=boss.castleLate;
  if(clock?.kind!=="selena")continue;
  const cast=clock.pending;
  if(cast&&clock.t>=cast.at&&clock.t<cast.until){
   if(cast.kind==="gravity")out.push({kind:"gravity",p:cast.p,r:245,axis:0,id:boss.id});
   if(cast.kind==="links")for(const [p,end] of selenaLinks(cast,clock.t))out.push({kind:"clock-link",p,end,id:boss.id});
  }
  const wave=clock.wave;
  if(wave){
   const age=clock.t-wave.at;
   for(const ring of wave.plan.rings)if(age>=ring.start&&age<=ring.end)
     out.push({kind:"clock-ring",p:wave.plan.origin,r:moonRingRadius(ring,age),gap:ring.gap,halfGap:ring.halfGap,band:ring.band,id:ring.id});
  }
 }
 return out;
}
function ribbon(g:G,p:Vec,end:Vec,phase:number,silk:boolean){
 const a=Math.atan2(end.y-p.y,end.x-p.x),l=Math.hypot(end.y-p.y,end.x-p.x);
 if(l<2)return;
 const width=silk?2.6:3.9;
 for(let j=0;j<2;j++){
   let prev=p;
   for(let i=1;i<=12;i++){
    const q=radial(interp(p,end,i/12),width*Math.sin(i*Math.PI/12)*Math.sin(i*1.2+phase+j*Math.PI),a+1.57);
    g.lineStyle(j?.82:1.45,silk?j?0xffd8ed:0xf1a0cf:j?0xffd296:0xf49bce,.9).lineBetween(prev.x,prev.y,q.x,q.y);
    prev=q;
   }
 }
}
function paintActiveHosts04(g:G,s:LiveRun04,project:Project,screen:{width:number;height:number}){
 const t=s.time??0;
 for(const b of activeHostBodies04(s).slice(0,16)){
  const p=project(b.p);
  if("end" in b){
   const end=project(b.end),middle=interp(p,end,.5),r=Math.hypot(end.x-p.x,end.y-p.y)*.5;
   if(onScreen(middle,r,screen.width,screen.height))ribbon(g,p,end,t*14,b.kind==="thread");
   continue;
  }
  if(!onScreen(p,b.r+18,screen.width,screen.height))continue;
  if(b.kind==="clock-ring"){
    const gapStart=b.gap+b.halfGap,gapEnd=b.gap+Math.PI*2-b.halfGap;
    // Faceted moon shards travel with the damaging wave. Leave its actual gap open.
    const span=gapEnd-gapStart;
    if(b.r<=0||span<=0)continue;
    const count=Math.max(5,Math.min(76,Math.ceil(span*b.r/24)));
    const step=span/count, width=Math.min(b.band,b.r*step*.45);
    for(let i=0;i<count;i++){
      const a=gapStart+(i+.5)*step, q=radial(p,b.r,a);
      const size=width*(.84+.16*Math.sin(t*8+i));
      diamond(g,q,size,a,.95,0xfff4bc,0xbb5ca3);
      diamond(g,q,size*.8,a+Math.PI/2,.93,0xfffcf2,0xffb469);
    }
    continue;
  }
  if(b.kind==="gravity"){
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3+t*.64, q=radial(p,b.r*(.72-((t*.33+i*.13)%1)*.46),a);
      const mid=radial(p,b.r*.31,a+.23),end=radial(p,b.r*.10,a+.58);
      ribbon(g,q,mid,t,false);ribbon(g,mid,end,t*.74,false);
      diamond(g,q,5,a, .76,0xffe2bc,0xc557ac);
    }
    diamond(g,p,13,t*1.32,.86,0xe9d1ff,0xac55b3);
    continue;
  }
  const suck=b.kind==="vacuum";
  for(let i=0;i<7;i++){
    const a=b.axis+((i-3)/3)*(suck?.49:.35),cycle=(t*(suck?.84:1.46)+i*.151)%1;
    const reach=(suck?1-cycle:cycle)*.73+.15;
    const start=radial(p,b.r*reach,a),tip=radial(p,b.r*Math.max(.08,Math.min(.96,reach+(suck?-.12:.12))),a);
    ribbon(g,start,tip,t*8,true);
    diamond(g,tip,5,a+(suck?Math.PI:0),.83,0xffdfeb,0xec749a);
  }
 }
}
const finaleMaterials:Readonly<Partial<Record<string,Material>>>=Object.freeze({
 alice:"crystal",pudding:"candy",mimi:"candy",nicole:"gear",aili:"silk",eina:"gear",mia:"crystal",
 selena:"moon",shion:"blade",wolfKing:"claw",flora:"thorn",warden:"thorn",witch:"moon",titan:"crystal",
 narlie:"crystal",noya:"blade",crystalQueen:"crystal",candyWitch:"candy",mirrorMaiden:"crystal",eclipseSaint:"moon",
});
// [ray count, arc distribution, twist, vertical silhouette]. Each authored finale
// has its own rhythm/shape even when it shares a material with another boss.
const finaleProfile:Readonly<Partial<Record<string,readonly [number,number,number,number]>>>={
 warden:[9,1,.08,.65],wolfKing:[7,.53,-.79,.85],witch:[11,.85,1.25,1],flora:[13,1,-.39,.71],
 titan:[8,.79,-.20,1.45],crystalQueen:[12,1,.64,1.05],narlie:[10,.89,-.51,.9],noya:[6,.47,1.01,1.34],
 alice:[12,.81,-.93,1.25],mimi:[10,1,.35,.78],pudding:[8,.74,-.13,.50],nicole:[12,1,1.35,.92],
 aili:[7,.63,-.66,1.46],eina:[8,1,-1.42,.86],shion:[7,.55,.92,1.19],mia:[11,.86,.57,1.38],
 selena:[12,1,1.01,1],candyWitch:[9,.87,-.45,.78],eclipseSaint:[10,.86,-.93,1.08],mirrorMaiden:[12,1,-.74,1.15],
};
function paintReceipt04(g:G,e:VisualEvent04,project:Project,screen:{width:number;height:number}){
 const p=project(e.p),f=Math.max(0,e.left/e.duration),u=1-f;
 const r=Math.max(9,e.radius);
 if(!onScreen(p,r*2.4,screen.width,screen.height)&&!e.end)return;
 if(e.kind==="consume"&&e.end){
   const q=project(e.end),head=interp(p,q,Math.min(1,u*1.3)),tail=interp(p,q,Math.max(0,u*1.3-.21));
   ribbon(g,tail,head,u*15,true);
   shotCore(g,head,Math.min(16,r)*Math.sqrt(f),Math.atan2(q.y-p.y,q.x-p.x),"candy");
   return;
 }
 if(e.kind==="soul-shift"&&e.end){
   const dst=project(e.end),q=interp(p,dst,u);
   if(Math.hypot(dst.x-p.x,dst.y-p.y)>2)ribbon(g,interp(p,dst,Math.max(0,u-.3)),q,u*10,true);
   diamond(g,q,r*(.20+.30*f),-Math.PI/2,f*.89,0xffe5ef,0xaa5bcc);
   return;
 }
 if(e.kind==="clock-open"||e.kind==="clock-rewind"){
   const winding=e.kind==="clock-rewind";
   shotCore(g,p,r*(.36+.22*f),u*(winding?-3.5:1.3),"gear");
   for(let i=0;i<8;i++){
    const a=i*Math.PI*.25+u*(winding?-.9:.18);
    const q=radial(p,r*(winding?.74-.41*u:.44+.54*u),a);
    diamond(g,q,Math.min(9,r*.25)*f,a,f*.91,0xffe9b7,0xcf7337);
   }
   return;
 }
 const material=finaleMaterials[e.source]??"crystal",final=e.kind==="defeat";
 const [count,span,twist,vertical]=finaleProfile[e.source]??[11,1,.71,1];
 const n=final?count:e.kind==="clock-blast"?10:7;
 const turn=(e.id%17)*.37;
 for(let i=0;i<n;i++){
  const a=i*Math.PI*2/n*(final?span:1)+turn+(final?u*twist:0);
  const q=radial(p,r*(.14+(final?1.52:.72)*u)*(.64+(i%3)*.17),a);
  if(final)q.y=p.y+(q.y-p.y)*vertical;
  const tip=radial(q,Math.min(12,r*.25)*f,a+.15);
  g.lineStyle(1.15,materialTint[material],f*.69).lineBetween(q.x,q.y,tip.x,tip.y);
  shotCore(g,q,Math.min(final?17:12,r*.35)*f,a+u*1.1,material);
 }
 if(f>.56)diamond(g,p,Math.min(final?31:22,r*.59)*f,-Math.PI/2,f*.88,0xfff1c5,materialTint[material]);
}


// Small bounded contact sparks stay on the friendly layer, beneath bullets and boss warnings.
const contactShape:Record<ImpactRole04,readonly [number,number,Material]> = {
 lief:[3,.22,"blade"],eirin:[4,.60,"claw"],luna:[4,.46,"crystal"],feiye:[5,.73,"ember"],meilu:[6,1,"candy"],
};
function paintRoleContact04(g:G,event:VisualEvent04,project:Project,screen:{width:number;height:number}){
 const p=project(event.p),r=event.radius,f=event.left/event.duration,u=1-f;
 if(!onScreen(p,r*1.6,screen.width,screen.height))return;
 const from=project(event.end??event.p),heading=Math.atan2(p.y-from.y,p.x-from.x),[count,span,m]=contactShape[event.source as ImpactRole04];
 for(let i=0;i<count;i++){
  const a=heading+(i/(count-1)-.5)*Math.PI*2*span;
  const tip=radial(p,r*(.39+.93*u),a),tail=radial(p,r*(.23+.48*u),a);
  g.lineStyle(1.1,materialTint[m],f*.80).lineBetween(tail.x,tail.y,tip.x,tip.y);
  diamond(g,tip,Math.min(r*.28,5.1)*f,a,f*.90,materialTint[m],m==="ember"?0xcb572d:0xb181d1);
 }
}

// Read the same tell objects and successful release receipts as the collision code.
// The crystals grow at the next actual impact sites, leaving the centre of a ring clear.
export function paintCavern05(g:G,s:Run,project:Project,screen:{width:number;height:number}){
 for(const e of s.enemies){
  if(e.hp<=0)continue;
  const boss=e.cavernBoss;
  if(boss?.mode==="tell")for(const n of cavernTell(boss)){
   if(n.kind!=="circle")continue;
   const p=project(n.at),r=n.r;
   if(!onScreen(p,r,screen.width,screen.height))continue;
   const k=1-Math.min(1,n.time/.86);
   for(let j=0;j<6;j++){
    const a=j*Math.PI/3+boss.step*.22;
    const q=radial(p,r*(.78-.21*k),a);
    diamond(g,q,Math.min(34,r*.36)*(.32+.68*k),a,.55+.4*k,0xe4fffd,j%2?0x4385f4:0xc961da);
    polygon(g,[radial(p,r*.16,a),q,radial(q,3,a+1.57)],0xc3ffff,.37+k*.37);
   }
  }
  const twin=e.cavernTwin;
  if(!twin)continue;
  const t=twin.tell,shot=twinRelease04(s,e.id);
  const age=shot?s.time-shot.at:Infinity;
  const kind=t?.kind??(age>=0&&age<.26?shot?.kind:undefined);
  if(!kind)continue;
  const a=project(e),k=t?1-Math.min(1,t.seconds/.65):age/.26;
  const fade=t?.52+.36*k:1-k;
  if(kind==="bind"||kind==="leap"||kind==="sweep"){
   const p=kind==="sweep"?a:project(t?.point??shot!.point);
   const r=kind==="bind"?81:kind==="leap"?114:136;
   for(let j=0;j<6;j++){
    const angle=j*Math.PI/3+(kind==="sweep"?k*1.7:k*.38);
    if(kind==="bind"){
     const q=radial(p,r*(t?.86-.25*k:.6-.46*k),angle);
     diamond(g,q,12,angle+.74,fade,0xfffcdf,0xbc74ed);
     const next=radial(p,r*(t?.86-.25*k:.6-.46*k),angle+Math.PI*.67);
     g.lineStyle(2,0xdca3fd,fade*.75);g.lineBetween(q.x,q.y,next.x,next.y);
    }else if(kind==="sweep")blade(g,p,r*(t?.54+.38*k:.96),angle,angle+1.01,fade,0xffecd6,0xe064ae);
    else {
     const q=radial(p,r*(t?.85-.55*k:.21+.69*k),angle);
     diamond(g,q,16,angle,fade,0xfffae3,0xf878ac);
     polygon(g,[q,radial(q,27,angle+.17),radial(q,19,angle-.13)],0xffb7cc,fade*.72);
    }
   }
  }else if(kind==="beam"||kind==="cross"||kind==="swap"||kind==="protect"){
   const peer=s.enemies.find(x=>x.id===twin.partner&&x.hp>0);
   if(!peer||!twinLinkVisible(s,e,peer))continue;
   const b=project(peer);
   for(let j=0;j<8;j++){
    const u=(j+k)/8;
    const p=kind==="protect"?radial(b,peer.r+6,j*Math.PI/4+k):interp(a,b,j%2?u:1-u);
    diamond(g,p,kind==="protect"?13:7,s.time*3+j,fade,0xfff7e8,j%2?0x62d2ff:0xf27fcb);
   }
  }
 }
}
