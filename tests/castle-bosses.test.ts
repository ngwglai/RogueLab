import {expect,it} from "vitest";
import {blendAt,castleDamage,castleNotices,damageCastleProp,newCastleBoss,stepCastleBoss,type CastleArena,type Musician,type Painter} from "../src/core/castleBosses";
const a:CastleArena={player:{x:410,y:400,r:16},width:1100,height:1100,solids:[]};
const e=()=>newCastleBoss("eina",10,{x:300,y:280},1000) as Painter;
const m=()=>newCastleBoss("shion",11,{x:510,y:410},1000) as Musician;
it("pigment overlaps locally, does not seed a new mix, and distinct portions retain original physics",()=>{
 const s=e();s.cool=8;s.pigment=[{id:2,p:{x:350,y:400},color:"red",r:90,ttl:4,pulse:1},{id:3,p:{x:440,y:400},color:"blue",r:80,ttl:4,pulse:1}];
 s.next=4;
 s.aim={kind:"stroke",due:0,strokes:[],step:0};
 stepCastleBoss(s,a,.025);expect(s.mix).toHaveLength(1);
 const mixed=s.mix[0];expect(mixed.kind).toBe("violet");expect(blendAt(mixed,{x:400,y:400})).toBe(true);
 expect(blendAt(mixed,{x:278,y:400})).toBe(false);
 s.pigment.push({id:4,p:{x:390,y:400},color:"yellow",r:60,ttl:4,pulse:.8});
 s.aim={kind:"stroke",due:0,strokes:[],step:0};stepCastleBoss(s,a,.025);
 expect(s.mix.map(x=>x.kind).sort()).toEqual(["green","orange","violet"]);
 expect(new Set(s.mix.flatMap(x=>x.ids))).toEqual(new Set([2,3,4]));
});
it("destroyed completed portrait releases its own trap; cancelled gallery has no shot",()=>{
 const s=e();s.cool=99;
 s.frames=[{id:42,p:a.player,half:100,role:"portrait",hp:30,timer:0,burst:0},
  {id:43,p:a.player,half:29,role:"volcano",hp:30,timer:.5,burst:0}];
 expect(stepCastleBoss(s,a,.025)).toContainEqual({type:"trap",id:42,center:a.player,half:100,ttl:4.25});
 expect(damageCastleProp(s,42,35)).toContainEqual({type:"release",id:42});
 expect(damageCastleProp(s,42,35)).toEqual([]);
 damageCastleProp(s,43,30);expect(stepCastleBoss(s,a,.24).some(x=>x.type==="shot")).toBe(false);
});
it("instruments stay destroyed throughout their movement and notes advance only on a real beat",()=>{
 const s=m();stepCastleBoss(s,a,.1);const instrument=s.instruments[0];
 damageCastleProp(s,instrument.id,1000);
 s.notes=[{id:74,p:{x:360,y:400},dir:{x:1,y:0},speed:55,left:8,hit:false,style:"diamond",live:true}];
 s.tobBeat=.22;stepCastleBoss(s,a,.12);expect(s.notes[0].p.x).toBe(360);
 const next=stepCastleBoss(s,a,.11);
 expect(next.some(x=>x.type==="beat")).toBe(true);expect(s.notes[0].p.x).toBe(415);
 expect(s.instruments).toHaveLength(0);
});
it("silent visual hazard numbers and ETA are tied to the same damaging beat",()=>{
 const s=m();s.orchestraStarted=true;s.tobBeat=.08;s.beat=8;
 s.zones=[{p:a.player,r:50,beat:9},{p:a.player,r:50,beat:10}];
 const first=castleNotices(s,a);expect(first.map(x=>x.index)).toEqual([9,10]);
 expect(first[1].eta).toBeGreaterThan(first[0].eta);
 expect(stepCastleBoss(s,a,.045).some(x=>x.type==="hit")).toBe(false);
 const struck=stepCastleBoss(s,a,.04);expect(struck).toContainEqual({type:"beat",number:9});
 expect(struck.filter(x=>x.type==="hit")).toEqual([{type:"hit",damage:25}]);
});
it("solo requires order, unauthorized early tune can be revisited, and rest clears active pressure",()=>{
 const s=m();s.orchestraStarted=true;s.tobBeat=9;
 s.solo={position:[{x:200,y:200},{x:300,y:200},{x:400,y:200}],step:0,inside:false,ttl:6};
 const at=(x:number)=>({...a,player:{x,y:200,r:10}});
 stepCastleBoss(s,at(400),.02);expect(s.solo.step).toBe(0);
 for(const x of [112,200,112,300,112])stepCastleBoss(s,at(x),.02);
 expect(s.solo.step).toBe(2);
 expect(stepCastleBoss(s,at(400),.02).some(x=>x.type==="rest")).toBe(true);
 expect(s.movement).toBe("rest");expect(castleDamage(s,20)).toBeCloseTo(27.4);expect(s.instruments).toHaveLength(0);
});
it("finale drops Adagio and keeps visual movement independent of sound",()=>{
 const s=m();s.hp=349;
 stepCastleBoss(s,a,.03);expect(s.finale).toBe(true);expect(s.movement).toBe("allegro");
 expect(s.instruments.length).toBeGreaterThan(1);
 for(let i=0;i<320;i++){stepCastleBoss(s,a,.20);expect(s.movement).not.toBe("adagio");}
});

it("cues are emitted once per authoritative state, separate from the visual warning and soundtrack",()=>{
 const s=m();s.orchestraStarted=true;s.tobBeat=.025;s.zones=[{p:a.player,r:65,beat:1},{p:a.player,r:35,beat:2}];
 expect(castleNotices(s,a).filter(x=>x.keys==="beat")).toHaveLength(2);
 const live=stepCastleBoss(s,a,.03), audio=live.filter(x=>x.type==="cue");
 expect(audio.map(x=>x.key)).toEqual(["castle-hina-pulse-slow","castle-hina-impact","castle-hina-anticipate"]);
 expect(new Set(audio.map(x=>x.token)).size).toBe(3);
 expect(stepCastleBoss(s,a,.04).filter(x=>x.type==="cue")).toEqual([]);
});

it("below 40 percent periodically forecasts three pigment floods then paints those exact faster-fading patches",()=>{
 const s=e();s.cool=.01;s.cycle=4;s.hp=399;
 stepCastleBoss(s,a,.015);
 const preview=castleNotices(s,a);
 expect(s.phase).toBe(1);expect(s.aim?.kind).toBe("flood");
 expect(preview).toHaveLength(9);expect(new Set(preview.map(x=>x.keys)).size).toBe(3);
 expect(s.pigment).toHaveLength(0);
 for(let i=0;i<8;i++)stepCastleBoss(s,a,.09);
 expect(s.pigment).toHaveLength(9);
 expect(s.pigment.every((q,i)=>q.r===preview[i].r&&q.p===preview[i].p&&q.ttl<=4.25)).toBe(true);
});
