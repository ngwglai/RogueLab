import type {Vec} from "./types";
export type Primary="red"|"blue"|"yellow";
export type Mix="violet"|"orange"|"green";
export type Instrument="violin"|"piano"|"drum"|"harp"|"flute";
export interface CastleArena { player:Vec&{r:number;vx?:number;vy?:number}; width:number;height:number;
 solids:readonly (Vec&{r:number})[];speedOnly?:number;}
export type CastleCue="castle-hina-pulse-slow"|"castle-hina-pulse-fast"|"castle-hina-anticipate"|"castle-hina-impact"|"castle-hina-rest"|"castle-ena-brush"|"castle-ena-frame-break";
export type CastleFx={type:"cue";key:CastleCue;token:string}|{type:"hit";damage:number;delta?:Vec}|{type:"slow";factor:number;ttl:number}|
 {type:"shot";p:Vec;v:Vec;kind:string}|{type:"beat";number:number}|{type:"rest";duration:number}|
 {type:"trap";id:number;center:Vec;half:number;ttl:number}|{type:"release";id:number};
export interface Notice {kind:"disc"|"path"|"frame"|"glyph"|"orbit";keys:string;p:Vec;r:number;eta:number;heading?:Vec;index?:number;end?:Vec;center?:Vec;mark?:"sun"|"moon";}
type Patch={id:number;p:Vec;r:number;color:Primary;ttl:number;pulse:number};
type Blend={age:number;ids:[number,number];p:Vec;a:Vec;b:Vec;ra:number;rb:number;kind:Mix;ttl:number;pulse:number};
type Frame={id:number;p:Vec;half:number;role:"volcano"|"wave"|"thunder"|"stars"|"beast"|"portrait";hp:number;timer:number;burst:number;trapped?:boolean};
interface Common{id:number;p:Vec;hp:number;maxHp:number;time:number;next:number;cycle:number;}
export interface Painter extends Common {
 kind:"eina";phase:0|1;cool:number;aim?: {kind:"splash"|"stroke"|"gallery"|"portrait"|"flood";due:number;
 strokes:{p:Vec;color:Primary}[];step:number};pigment:Patch[];mix:Blend[];pairs:string[];frames:Frame[];focus:Primary;
}
type MusicNote={id:number;p:Vec;dir:Vec;speed:number;left:number;hit:boolean;style:"diamond"|"triangle"|"ring"|"wave";live:boolean};
type BeatZone={p:Vec;r:number;beat:number};
export type Movement="adagio"|"allegro"|"rhapsody"|"rest";
export interface Musician extends Common{
 kind:"shion";finale:boolean;movement:Movement;phaseIndex:number;phaseLeft:number;tobBeat:number;beat:number;
 instruments:{id:number;name:Instrument;p:Vec;hp:number;}[];orchestraStarted:boolean;notes:MusicNote[];
 zones:BeatZone[];staff?:{center:Vec;angle:number;active:number[];left:number};
 solo?:{position:Vec[];step:number;ttl:number;inside:boolean};
}
export type CastleBoss=Painter|Musician;
const colors=["red","blue","yellow"] as const;
const frameTypes=["volcano","wave","thunder","stars","beast"] as const;
const organ=["violin","piano","drum","harp","flute"] as const;
const dist=(a:Vec,b:Vec)=>Math.hypot(b.x-a.x,b.y-a.y);
const unit=(a:Vec,b:Vec)=>{const n=dist(a,b)||1;return {x:(b.x-a.x)/n,y:(b.y-a.y)/n};};
const axis=(a:number)=>({x:Math.cos(a),y:Math.sin(a)});
const advance=(p:Vec,n:Vec,d:number)=>({x:p.x+n.x*d,y:p.y+n.y*d});
const bound=(p:Vec,a:CastleArena,r=30)=>({x:Math.min(a.width-r,Math.max(r,p.x)),y:Math.min(a.height-r,Math.max(r,p.y))});
export function newCastleBoss(kind:CastleBoss["kind"],id:number,p:Vec,hp:number):CastleBoss{
 const common={id,p:{...p},hp,maxHp:hp,time:0,next:1,cycle:0};
 return kind==="eina"?{...common,kind,phase:0,cool:.7,focus:"red",pigment:[],frames:[],mix:[],pairs:[]}:
 {...common,kind,finale:false,movement:"adagio",phaseIndex:0,phaseLeft:10,tobBeat:1.05,beat:0,
 orchestraStarted:false,instruments:[],notes:[],zones:[]};
}
export function castleDamage(s:CastleBoss,value:number){
 if(!Number.isFinite(value)||value<=0)return 0;
 return value*(s.kind==="shion"&&s.movement==="rest"?1.37:1);
}
export function damageCastleProp(s:CastleBoss,id:number,damage:number):CastleFx[]{
 if(!Number.isFinite(damage)||damage<=0)return [];
 const list=s.kind==="eina"?s.frames:s.instruments, x=list.find(x=>x.id===id);
 if(!x)return [];
 x.hp-=damage;if(x.hp>0)return [];
 if(s.kind==="eina"){
  const f=s.frames.find(x=>x.id===id)!;
  s.frames=s.frames.filter(x=>x.id!==id);
  return [{type:"cue",key:"castle-ena-frame-break",token:`${s.id}:frame:${id}`},...(f.trapped?[{type:"release" as const,id}]:[])];
 }
 s.instruments=s.instruments.filter(x=>x.id!==id);return [];
}
/** A local intersection, never a new pigment source; both masks must contain the player. */
export function blendAt(m:Blend,p:Vec){
 return dist(m.a,p)<=m.ra&&dist(m.b,p)<=m.rb;
}
function addPigment(s:Painter,p:Vec,color:Primary,r=50){
 if(s.pigment.length>=85)s.pigment.shift();
 s.pigment.push({id:s.next++,p,r,color,ttl:s.phase?4.25:6.1,pulse:color==="yellow"?1.05:0});
}
function mixPigments(s:Painter){
 for(let i=0;i<s.pigment.length;i++)for(let j=i+1;j<s.pigment.length;j++){
  const a=s.pigment[i],b=s.pigment[j],d=dist(a.p,b.p);
  if(a.color===b.color||d>=a.r+b.r||d<.01&&a.r===b.r&&a.id===b.id)continue;
  const key=a.id+":"+b.id;if(s.pairs.includes(key)||s.mix.length>=20)continue;
  const k=a.color!== "yellow"&&b.color!=="yellow"?"violet":a.color==="red"||b.color==="red"?"orange":"green";
  const u=unit(a.p,b.p);
  const spot=d<1e-6?{...a.p}:advance(a.p,u,Math.min(a.r,Math.max(0,(d+a.r-b.r)*.5)));
  s.mix.push({age:0,ids:[a.id,b.id],p:spot,a:{...a.p},b:{...b.p},ra:a.r,rb:b.r,kind:k,ttl:Math.min(a.ttl,b.ttl),pulse:0});
  s.pairs.push(key);
 }
 if(s.pairs.length>400)s.pairs=s.pairs.slice(-320);
}
function painter(s:Painter,a:CastleArena,dt:number,out:CastleFx[]){
 const p=a.player;
 if(s.phase===0&&s.hp<s.maxHp*.4)s.phase=1;
 for(const f of s.frames){
  f.timer-=dt;if(f.timer>0)continue;
  if(f.role==="portrait"){
   if(f.burst===0){
    f.burst++;f.timer=4.25;
    if(Math.abs(p.x-f.p.x)<f.half&&Math.abs(p.y-f.p.y)<f.half){f.trapped=true;out.push({type:"trap",id:f.id,center:f.p,half:f.half,ttl:4.25});}
   }else{if(f.trapped)out.push({type:"release",id:f.id});f.hp=0;}
  }else{
   f.burst++;
   if(f.role==="volcano")for(let i=0;i<5;i++)out.push({type:"shot",p:f.p,v:advance({x:0,y:0},axis(i*2*Math.PI/5+f.burst),194),kind:"paint-fireball"});
   if(f.role==="wave")out.push({type:"shot",p:f.p,v:advance({x:0,y:0},unit(f.p,p),198),kind:"paint-pushing-wave"});
   if(f.role==="thunder")out.push({type:"shot",p:{x:p.x+Math.cos(f.burst)*84,y:p.y+Math.sin(f.burst)*63},v:{x:0,y:0},kind:"paint-delayed-thunder"});
   if(f.role==="stars")for(let i=0;i<3;i++)out.push({type:"shot",p:advance(f.p,axis(i*2.1+f.burst),96),v:{x:0,y:0},kind:"paint-delayed-star"});
   if(f.role==="beast")out.push({type:"shot",p:f.p,v:advance({x:0,y:0},unit(f.p,p),247),kind:"paint-beast-charge"});
   f.timer=1.3;
   if(f.burst>=3)f.hp=0;
  }
 }
 s.frames=s.frames.filter(x=>x.hp>0);
 for(const x of s.pigment){
  x.ttl-=dt;x.pulse-=dt;
  if(x.ttl<=0)continue;
  const inPatch=dist(x.p,p)<=x.r+p.r;
  if(x.color==="blue"&&inPatch)out.push({type:"slow",factor:.74,ttl:.19});
  if(x.color==="red"&&inPatch&&x.pulse<=0){out.push({type:"hit",damage:7});x.pulse=.48;}
  if(x.color==="yellow"&&x.pulse<=0){if(inPatch)out.push({type:"hit",damage:22});x.ttl=0;}
 }
 s.pigment=s.pigment.filter(x=>x.ttl>0);
 for(const m of s.mix){
  m.age+=dt;m.ttl-=dt;m.pulse-=dt;if(m.ttl<=0)continue;
  if(m.kind==="violet"){
    const q=advance(m.p,axis(s.time*.96),dt*22);
    if(blendAt(m,q))m.p=q;
  }
  if(m.kind==="green"&&blendAt(m,p)&&dist(m.p,p)<Math.min(84,14+m.age*26))out.push({type:"slow",factor:Math.max(.39,.64-(3-Math.min(3,m.ttl))*.06),ttl:.2});
  if(m.kind==="orange"&&m.pulse<=0){
   for(let i=0;i<6;i++)out.push({type:"shot",p:m.p,v:advance({x:0,y:0},axis(i*Math.PI/3),152),kind:"paint-orange-spatter"});
   m.pulse=100; // single eruption, no recursive mixing
  }
  if(m.kind==="violet"&&m.pulse<=0&&blendAt(m,p)&&dist(m.p,p)<41){
   out.push({type:"hit",damage:10,delta:advance({x:0,y:0},unit(p,m.p),26)});m.pulse=.69;
  }
 }
 s.mix=s.mix.filter(m=>m.ttl>0);
 if(s.aim){
  if(s.time<s.aim.due)return;const act=s.aim;
  if(act.kind==="splash"||act.kind==="stroke"||act.kind==="flood")
   out.push({type:"cue",key:"castle-ena-brush",token:`${s.id}:brush:${s.cycle}:${act.step}`});
  if(act.kind==="splash"){
   const q=act.strokes[0];if(q)addPigment(s,q.p,q.color);
   if(act.step<3){
    const next=colors[(s.cycle+act.step)%3];s.focus=next;
    act.step++;act.due=s.time+.38;act.strokes=[{p:bound(p,a),color:next}];mixPigments(s);return;
   }
  }else if(act.kind==="stroke"||act.kind==="flood")for(const q of act.strokes)addPigment(s,q.p,q.color,act.kind==="flood"?56:33);
  else for(const q of act.strokes){
   if(s.frames.length>=5||a.solids.some(o=>dist(o,q.p)<o.r+34))continue;
   s.frames.push({id:s.next++,p:q.p,half:act.kind==="portrait"?109:29,role:act.kind==="portrait"?"portrait":frameTypes[(s.cycle+s.frames.length)%5],
    hp:act.kind==="portrait"?174:102,timer:s.phase?.78:1.2,burst:0});
  }
  delete s.aim;s.cool=s.phase?1.28:1.9;mixPigments(s);return;
 }
 s.cool-=dt;if(s.cool>0)return;
 const step=s.cycle++;
 const kind=s.phase&&step%5===4?"flood":(["splash","stroke","gallery","portrait"] as const)[step%4];
 const paintColor=colors[step%3];s.focus=paintColor;
 let strokes=[{p:bound(p,a),color:paintColor}];
 if(kind==="stroke"){
  const n=unit(s.p,p),left={x:-n.y,y:n.x};
  const shape=Math.floor(step/4)%4;
  strokes=Array.from({length:s.phase?24:12},(_,i)=>{
   const t=(i%12)/11, arm=i>=12?1:0, ahead=55+t*365;
   const point=shape===0?advance(s.p,n,ahead):shape===1?advance(advance(s.p,n,ahead),left,Math.sin(t*Math.PI)*115):
    advance(p,axis(t*Math.PI*2),(shape===2?115:38+t*138));
   return {p:bound(advance(point,left,arm*76),a),color:colors[(step+arm)%3]};
  });
 }
 if(kind==="flood"){
  const exit=Array.from({length:8},(_,i)=>(step+i)*Math.PI/4).find(angle=>{
   const v=axis(angle);
   return [70,105,140,180].every(d=>{
    const q=advance(p,v,d);return q.x>23&&q.y>23&&q.x<a.width-23&&q.y<a.height-23&&a.solids.every(o=>dist(o,q)>o.r+a.player.r+5);
   });
  });
  if(exit===undefined){s.cool=.46;return;}
  strokes=Array.from({length:9},(_,i)=>({p:bound(advance(p,axis(exit+(i+2)*Math.PI/6),i%2?153:174),a),color:colors[i%3]}))
   .filter(x=>a.solids.every(o=>dist(o,x.p)>o.r+22));
 }
 if(kind==="gallery")strokes=Array.from({length:s.phase?3:2},(_,i)=>({p:bound(advance(p,axis(i*2.7+step),158),a),color:paintColor}));
 s.aim={kind,due:s.time+(s.phase?.63:.86),strokes,step:0};
}

function setMovement(s:Musician,m:Movement,a:CastleArena,out:CastleFx[]){
 s.movement=m;s.phaseLeft=m==="adagio"?10:m==="allegro"?(s.finale?14:10):m==="rhapsody"?(s.finale?16:12):(s.finale?4.8:3.6);
 s.tobBeat=m==="adagio"?1.02:m==="allegro"?.74:m==="rhapsody"?.6:1;
 s.instruments=[];s.orchestraStarted=false;s.notes=[];s.zones=[];delete s.staff;delete s.solo;
 if(m==="rest")out.push({type:"rest",duration:s.phaseLeft},{type:"cue",key:"castle-hina-rest",token:`${s.id}:rest:${s.phaseIndex}:${s.beat}`});
 else setupOrchestra(s,a);
}
function setupOrchestra(s:Musician,a:CastleArena){
 if(s.orchestraStarted)return;
 s.orchestraStarted=true;
 const count=s.movement==="adagio"?1:s.movement==="allegro"?(s.finale?4:3):5;
 for(let i=0;i<count;i++){
  const p=bound(advance(s.p,axis(i*6.28/count+s.phaseIndex*.48),150+i*7),a);
  if(a.solids.some(x=>dist(x,p)<x.r+20))continue;
  s.instruments.push({id:s.next++,name:organ[(i+s.phaseIndex)%5],p,hp:105+i*7});
 }
}
function staff(s:Musician,a:CastleArena){
 if(!s.staff)return [];
 const {center,angle,active}=s.staff,n=axis(angle),side=axis(angle+Math.PI/2);
 return Array.from({length:5},(_,i)=>{
   const p=advance(center,side,(i-2)*55);
   return {p:bound(advance(p,n,-275),a,0),end:bound(advance(p,n,275),a,0),i,hot:active.includes(i)};
 });
}
function lineDistance(p:Vec,a:Vec,b:Vec){
 const x=b.x-a.x,y=b.y-a.y,m=x*x+y*y;
 const t=m>0?Math.max(0,Math.min(1,((p.x-a.x)*x+(p.y-a.y)*y)/m)):0;
 return dist(p,{x:a.x+t*x,y:a.y+t*y});
}
function notes(s:Musician,p:Vec,dir:Vec,speed:number,style:MusicNote["style"],count=1){
 for(let i=0;i<count&&s.notes.length<88;i++){
  const a=Math.atan2(dir.y,dir.x)+(i-(count-1)/2)*.2;
  s.notes.push({id:s.next++,p:{...p},dir:axis(a),speed,left:8,hit:false,style,live:false});
 }
}
function musician(s:Musician,a:CastleArena,dt:number,out:CastleFx[]){
 const p=a.player;
 if(!s.finale&&s.hp<s.maxHp*.35){
  s.finale=true;if(s.movement==="adagio"){s.phaseIndex=1;setMovement(s,"allegro",a,out);}
 }
 s.phaseLeft-=dt;
 if(s.phaseLeft<=0){
  const seq:Movement[]=s.finale?["allegro","rhapsody","rest"]:["adagio","allegro","rhapsody","rest"];
  const next=(seq.indexOf(s.movement)+1)%seq.length;s.phaseIndex++;
  setMovement(s,seq[next],a,out);
 }
 if(s.movement==="rest")return;
 setupOrchestra(s,a);
 if(s.staff&&s.finale)s.staff.angle+=dt*.14;
 if(s.solo){
  const solo=s.solo,near=solo.position.findIndex(q=>dist(q,p)<23+p.r);
  solo.ttl-=dt;
  if(near>=0&&!solo.inside&&near===solo.step){
    solo.step++;
    if(solo.step===solo.position.length){setMovement(s,"rest",a,out);return;}
  }
  solo.inside=near>=0;
  if(solo.ttl<=0)delete s.solo; // failure has no side effect
 }
 // Notes hurt on contact during pauses but stay completely stationary between beats.
 for(const note of s.notes)if(note.live&&!note.hit&&dist(note.p,p)<p.r+12){note.hit=true;out.push({type:"hit",damage:12});}
 s.tobBeat-=dt;if(s.tobBeat>0)return;
 const beat=++s.beat;
 s.tobBeat+=(s.movement==="adagio"?1.04:s.movement==="allegro"?.7:.55)*(s.finale?.84:1);
 out.push({type:"beat",number:beat},{type:"cue",key:s.movement==="adagio"?"castle-hina-pulse-slow":"castle-hina-pulse-fast",token:`${s.id}:beat:${beat}`});
 const strike=out.length;
 for(const q of s.zones)if(q.beat===beat&&dist(q.p,p)<q.r+p.r)out.push({type:"hit",damage:25});
 s.zones=s.zones.filter(q=>q.beat>beat);
 if(s.staff){
  for(const line of staff(s,a))if(line.hot&&lineDistance(p,line.p,line.end)<14+p.r)out.push({type:"hit",damage:18});
  if(--s.staff.left<=0)delete s.staff;
  else s.staff.active=[(beat+2)%5,(beat+4)%5];
 }
 for(const note of s.notes){
  note.live=true;
  if(note.style==="wave"){
   const aim=unit(note.p,p),v={x:.83*note.dir.x+.17*aim.x,y:.83*note.dir.y+.17*aim.y};
   note.dir=unit({x:0,y:0},v);
  }else if(note.style==="triangle"){
   const turn=Math.atan2(note.dir.y,note.dir.x)+.15;note.dir=axis(turn);
  }
  const endpoint=advance(note.p,note.dir,note.speed);
  if(!note.hit&&lineDistance(p,note.p,endpoint)<p.r+12){note.hit=true;out.push({type:"hit",damage:12});}
  note.p=endpoint;note.left--;
 }
 s.notes=s.notes.filter(n=>n.left>0&&n.p.x>0&&n.p.y>0&&n.p.x<a.width&&n.p.y<a.height);
 const entries=s.movement==="adagio"?s.instruments.filter((_,i)=>i===beat%s.instruments.length):s.instruments;
 for(const x of entries){
  const n=unit(x.p,p);
  if(x.name==="violin")notes(s,x.p,n,89,"diamond",3);
  if(x.name==="piano"&&s.zones.length<=16)for(let i=1;i<=3;i++){
    s.zones.push({p:bound(advance(p,axis(.6+i*1.9+beat),44+i*23),a),r:47,beat:beat+i});
  }
  if(x.name==="drum")for(let i=0;i<10;i++)notes(s,x.p,axis(i*.628),53,"ring");
  if(x.name==="harp")notes(s,x.p,n,66,"triangle",3);
  if(x.name==="flute")notes(s,x.p,n,42,"wave",2);
 }
 if(beat%4===1&&s.zones.length<=15)for(let i=1;i<=3;i++){
  s.zones.push({p:bound(advance(p,axis(beat+i*2.2),i*42),a),r:63-i*6,beat:beat+i});
 }
 if(beat%6===2&&!s.staff)s.staff={center:bound(p,a),angle:(beat%3)*Math.PI/4,active:[1,3],left:3};
 if(out.slice(strike).some(e=>e.type==="hit"))out.push({type:"cue",key:"castle-hina-impact",token:`${s.id}:impact:${beat}`});
 if(s.zones.some(z=>z.beat===beat+1)||s.staff?.active.length)out.push({type:"cue",key:"castle-hina-anticipate",token:`${s.id}:next:${beat+1}`});
 if(beat%8===3&&!s.solo)s.solo={position:Array.from({length:3},(_,i)=>
  bound(advance(p,axis(i*2.1+beat),94+i*29),a)),step:0,inside:false,ttl:5.75};
}
export function stepCastleBoss(s:CastleBoss,a:CastleArena,dt:number):CastleFx[]{
 const out:CastleFx[]=[];
 if(s.hp<=0){
  if(s.kind==="eina"){for(const x of s.frames)if(x.trapped)out.push({type:"release",id:x.id});s.frames=[];s.pigment=[];s.mix=[];}
  else{s.instruments=[];s.notes=[];s.zones=[];delete s.staff;delete s.solo;}
  return out;
 }
 if(dt<=0||!Number.isFinite(dt))return out;
 for(let remain=Math.min(.25,dt);remain>1e-7;){
  const step=Math.min(.025,remain);remain-=step;s.time+=step;
  if(s.kind==="eina")painter(s,a,step,out);else musician(s,a,step,out);
 }
 return out;
}
export function castleNotices(s:CastleBoss,a:CastleArena):Notice[]{
 if(s.kind==="eina"){
  const out:Notice[]=s.frames.map(f=>({kind:"frame",keys:f.role+(f.trapped?":locked":""),p:f.p,r:f.half,eta:f.timer,index:f.id}));
  if(s.aim)for(const q of s.aim.strokes)out.push({kind:s.aim.kind==="stroke"?"path":"disc",keys:s.aim.kind+":"+q.color,p:q.p,r:s.aim.kind==="portrait"?109:s.aim.kind==="flood"?56:s.aim.kind==="stroke"?33:50,eta:Math.max(0,s.aim.due-s.time)});
  return out;
 }
 const stride=(s.movement==="adagio"?1.04:s.movement==="allegro"?.7:.55)*(s.finale?.84:1);
 const out:Notice[]=s.zones.map(x=>({kind:"disc",keys:"beat",p:x.p,r:x.r,eta:Math.max(0,s.tobBeat+(x.beat-s.beat-1)*stride),index:x.beat}));
 for(const x of staff(s,a))out.push({kind:"path",keys:x.hot?"staff:next":"staff:safe",p:x.p,end:x.end,r:14,eta:s.tobBeat,index:x.i+1});
 for(const x of s.notes)if(!x.hit)out.push({kind:"glyph",keys:x.style,p:x.p,heading:x.dir,r:12,eta:s.tobBeat});
 if(s.solo)for(const [i,p] of s.solo.position.entries())out.push({kind:"glyph",keys:i===s.solo.step?"solo:next":"solo",p,r:23,eta:s.solo.ttl,index:i+1});
 return out;
}
