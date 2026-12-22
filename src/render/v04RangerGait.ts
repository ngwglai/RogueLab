export const V04_RANGER_WALK="forest.player.ranger.v04-walk";
export const V04_RANGER_PHASES=16;
// Source displacement 500px/cycle, packed at .188 atlas px/master px, painted at 80/256.
export const V04_RANGER_STRIDE=500*.188*80/256;
const mod=(x:number,n:number)=>((x%n)+n)%n;
export class RangerGait04{
 private progress=0;
 private prevX=0;
 private prevY=0;
 private active=false;
 private planted=0;
 frame=0;
 moving=false;
 eligible=false;
 gaitMode:"none"|"side"|"rhythm"="none";
 observe(dx:number,dy:number){
  const distance=Math.hypot(dx,dy);
  if(!Number.isFinite(distance)||distance<.001){
   this.moving=false;this.eligible=false;this.gaitMode="none";this.active=false;this.frame=this.planted;return;
  }
  const nx=dx/distance,ny=dy/distance;
  // This first artwork is side-facing; do not claim shoe-lock for unpainted north/south geometry.
  const side=Math.abs(ny)<.12;
  const changed=this.gaitMode!==(side?"side":"rhythm");
  this.eligible=side;
  this.gaitMode=side?"side":"rhythm";
  if(!this.active||changed||nx*this.prevX+ny*this.prevY<.5){
   this.progress=this.planted*V04_RANGER_STRIDE/V04_RANGER_PHASES;
  }else{
   this.progress=mod(this.progress+distance*(side?1:.78),V04_RANGER_STRIDE);
  }
  this.moving=true;this.active=true;this.prevX=nx;this.prevY=ny;
  this.frame=mod(Math.round(this.progress*V04_RANGER_PHASES/V04_RANGER_STRIDE),V04_RANGER_PHASES);
  this.planted=this.frame>=4&&this.frame<12?8:0;
 }
 reset(){this.progress=0;this.active=false;this.frame=0;this.planted=0;this.moving=false;this.eligible=false;this.gaitMode="none";}
}

export const v04RangerWalkEnabled=()=>import.meta.env?.MODE==="chapter-complete"&&import.meta.env?.VITE_RANGER_GAIT_04==="1";
export const rangerWalkSheet04=(id:string)=>Object.hasOwn(V04_GAIT_VISUALS,id)?{frameWidth:384,frameHeight:256,frames:V04_RANGER_PHASES}:undefined;
export function rangerWalkFrame04(g:RangerGait04,action:string,currentHero:string,isTerrain04:boolean,available:(id:string)=>boolean,enabled=v04RangerWalkEnabled(),allowRhythm=false){
 const id=v04WalkId(currentHero);
 if(!enabled||!isTerrain04||!id||action!=="run"||!g.moving||(!g.eligible&&(!allowRhythm||g.gaitMode!=="rhythm"))||!available(id))return;
 return {id,frame:g.frame};
}

/** Same pivot and distance clock for each approved 16-cell 4x4 side artwork. */
export const V04_EXTRA_GAIT_ROLES=["warrior","forest-meilu","forest-luna","forest-feiye"] as const;
export const V04_EXTRA_GAIT_VISUALS:Readonly<Record<string,string>>=Object.fromEntries(
 V04_EXTRA_GAIT_ROLES.map(id=>["forest.player."+id+".v04-walk","v04-players/"+id+"-walk.webp"] as const));

export const V04_GAIT_VISUALS:Readonly<Record<string,string>>={
 [V04_RANGER_WALK]:"v04-players/ranger-walk.webp",...V04_EXTRA_GAIT_VISUALS,
};
export function v04WalkId(hero:string){
 const id="forest.player."+hero+".v04-walk";
 return Object.hasOwn(V04_GAIT_VISUALS,id)?id:undefined;
}
