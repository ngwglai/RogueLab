// @ts-nocheck
import {toyRelease,toyScope} from "../toy/context";
import {resourceUrl} from "./resourceUrl";
// Imported from the V1.13.1 library package; presentation-only.
// RogueLab 1.13. One Web Audio context, independent category gains.
export const S13=(()=>{
const roles={bow:7,forestCleave:8,liefArrows:110,liefVolleyCharge:112,liefVolley:111,liefGust:115,lunaBeam:4,lunaEcho:141,lunaFocus:104,lunaAmp:105,lunaImpact:6,charge:5,ember:4,feiyeBorn:81,feiyeEmber:85,feiyePulse:92,feiyeDread:83,feiyeFrenzy:84,meiluWard:105,meiluReverse:94,meiluBloom:100,meiluRing:130,meiluCounter:91,meiluConvert:104,heavyReady:95,eirinGuard:64,eirinStorm:90,forestPackCall:3,swap:102,beam:6,cross:8,shot:4,bind:55,protect:105,phantom:65,inhale:70,quartz:141,warning:150,crackle:85,lief:113,meilu:120,luna:114,feiye:124,eirin:121}
const beds=[[1,2,23],[20,530,535],[21,531],[22,532,533]],details=[[71,72,3,315],[200,41,42,43,44,201],[202,50,51,52,53,204],[60,61,62,63,205,414]]
const mobile=typeof matchMedia!=='undefined'&&matchMedia('(pointer:coarse)').matches,limit=mobile?16:32,cap=(mobile?24:48)*1048576
const cfg={master:80,role:75,boss:70,hit:50,env:35,ui:60,voice:80},key=toyRelease()?toyScope('audio13'):'roguelab:audio13'
try{let a=JSON.parse(localStorage.getItem(key));for(let k in cfg)if(a&&a[k]>=0&&a[k]<=100)cfg[k]=+a[k]}catch{}
let musicVolumeListener;
function setSound13MusicListener(listener){musicVolumeListener=listener;listener(cfg.master/100)}
let ctx,out,owner,run,map=-1,prev,deadline=0,active=false,bytes=0,music,musicGain=0,duck=0,delay,feedback
function pcm(b){
 const header=new DataView(b),channels=header.getUint16(22,true),rate=header.getUint32(24,true)
 if(header.getUint32(36)!==0x64617461||rate!==24000||![1,2].includes(channels))throw Error('Invalid PCM')
 const data=new Int16Array(b,44),buffer=ctx.createBuffer(channels,data.length/channels,rate)
 for(let i=0;i<channels;i++){const a=buffer.getChannelData(i);for(let j=0;j<a.length;j++)a[j]=data[j*channels+i]/32768}
 return buffer
}
let compactDecoder;
function audioDecode(b){
 if(import.meta.env?.VITE_ROGUELAB_TOY_COMPACT!=='1')return pcm(b);
 // Keep decoded cue cache budget equivalent to the original 24 kHz PCM.
 // Some older WebViews reject a separate decoder; the active context is safe fallback.
 try{compactDecoder??=new OfflineAudioContext(2,1,24000)}catch{}
 const decoder=compactDecoder??ctx;
 return new Promise((resolve,reject)=>decoder.decodeAudioData(b,resolve,reject));
}
const buffers=new Map,pending=new Set,failed=new Map,voices=new Set,loops=new Map,last=new Map
const weaponSounds={orbGuard:421,orbitalSatellite:714,swordArray:230,meteorRain:324,smite:381,skyCurtain:713,ironHammer:291,windTome:115}
const weaponClocks=new WeakMap
function weapons(s){
 const rt=s.journey?.growth?.universalRuntime
 if(!rt)return
 for(const [name,c] of Object.entries(rt.clocks||{})){
  if(!c||!weaponSounds[name])continue
  if(c.left>(weaponClocks.get(c)??Infinity)+.001)play(weaponSounds[name],'role',.21,1,'weapon-'+name,.28)
  weaponClocks.set(c,c.left)
 }
}

const noRepeat=new Map()
function pick(k,ids){
 const pool=ids.filter(id=>buffers.has(id)&&id!==noRepeat.get(k))
 const id=pool.length?pool[Math.floor(Math.random()*pool.length)]:ids.find(id=>buffers.has(id))||ids[0]
 noRepeat.set(k,id);return id
}
const gaps={forestSlam:[310,10],forestSpikes:[311,312],forestHunt:[70,301],forestBite:[70,120],forestLoneRoar:[300,304],forestStarfall:[322,324],forestPetals:[71,315],forestPull:[314,65],forestRepulse:[313,75],forestEcho:[154,325],forestDuetEcho:[141,323]}
const moves={charge:[43,331],throw:[45,42],wall:[41,334],smash:[311,125],bash:[95,94],guard:[64,235],dance:[154,233],flash:[104,102],combo:[90,231],caramel:[52,351],cream:[51,354],feast:[54,355],lance:[130,350],leap:[51,353],rain:[202,52],reverse:[55,145],roll:[50,352],split:[41,350],stuffed:[54,351],vacuum:[65,355],splash:[154,351],stroke:[60,370],flood:[155,375],allegro:[62,374],adagio:[95,371]}
const identity={warden:[310,10,311],wolfKing:[70,301,304],witch:[322,324,325],flora:[313,315,314],titan:[43,331,125],alice:[95,91,333],crystalQueen:[141,335,334],narlie:[104,6,225],noya:[235,231,230],mimi:[202,350,351],pudding:[51,355,353],nicole:[50,362,361],aili:[55,630,53],eina:[370,374,60],shion:[62,371,375],mia:[380,381,382],selena:[383,384,385]}
const stages=[['warden','wolfKing','witch','flora'],['titan','alice','crystalQueen','narlie','noya'],['mimi','pudding','nicole','aili'],['eina','shion','mia','selena']]
const results={talent:285,reset:295,'forge-batch':291,'forge-single':290,'weapon-upgrade':235,'buy-chapter-skill':225,'buy-chapter-q':104,rare:273,legend:712,common:270,delete:215,weapon:234,fusion:294,invalid:135,shop:134}
const queue=[]
function reward(kind,n=0){
 if(!ctx||ctx.state!=='running'||document.hidden)return
 if(kind==='rare')play(133,'ui',.13,1,'rare-dust',.45)
 if(kind==='legend')play(11,'ui',.22,2,'legend',.5)
 if(kind==='stars'){queue.length=0;for(let i=0;i<n;i++)queue.push([now()+.25+i*.24,i]);return}
 play(results[kind]||285,'ui',.44,3,'reward',.075)
}
function stepStars(){
 if(!queue.length||now()<queue[0][0])return
 const [at,i]=queue.shift()
 if(now()-at<.18)play(pick('stars',stars),'ui',.45,4,'star'+i,.12,0,.92+i*.09)
}
function fire(s){
 const burning=s.forestedCombat?.feiye?.pits?.length>0
 const v=loops.get(534)
 if(!burning||!cfg.role||!cfg.master){if(v)kill(v,.18);return}
 if(mobile&&loops.size>=3&&loops.has(beds[map][2]))kill(loops.get(beds[map][2]),.16)
 const loop=v||play(534,'role',1,1,'burn',0,0,1,true)
 if(loop)loop.g.gain.setTargetAtTime(.24*cfg.role*cfg.master/8000,now(),.1)
}


const paper=[270,640,641,643],stars=[650,651,652,273],coins=[131,284,130],block=[235,620,622,64],dashes=[115,92,660],joints=[630,631,632,633]
const attacks={bow:[7,213,600,602],lunaBeam:[4,223,224],forestCleave:[8,230,233],ember:[610,612,245],feiyePulse:[92,610,612]}
const frequent=[...paper,...stars,...coins,...block,...dashes,...Object.values(attacks).flat(),260,261,263,265,281,282,280,121,415,411,395,391,392,403,405,420,421,424,425,431,432,435,104,150,114,113,710,711,712,713,714,715,716,717,718,719]
const byMap=[[73,143,300,310,311,312,313,314,315,321,322,323,324,325],[331,333,334,335,435,231],[...joints,350,351,352,353,354,355,360,361,362],[370,371,372,374,375,380,381,382,383,384,385]]

const now=()=>ctx.currentTime
const requests=[],queued=new Set;
function load(id){
 if(!id||!ctx||buffers.has(id)||pending.has(id)||queued.has(id)||now()<(failed.get(id)||0))return;
 queued.add(id);requests.push(id);pump();
}
function pump(){while(pending.size<6&&requests.length){const id=requests.shift();queued.delete(id);fetchId(id);}}
function fetchId(id){
 if(!id||buffers.has(id)||pending.has(id)||now()<(failed.get(id)||0))return
 pending.add(id)
 fetch(new URL(import.meta.env?.VITE_ROGUELAB_TOY==='1'?resourceUrl('sfx/'+id+'.wav'):'sfx/'+id+'.wav?v=1.13.1',document.baseURI),{credentials:'omit',redirect:'error'}).then(r=>{if(!r.ok)throw Error(r.status);return r.arrayBuffer()}).then(b=>audioDecode(b)).then(b=>{
 const size=b.length*b.numberOfChannels*4
 for(const [k,v] of buffers){if(bytes+size<=cap)break;if(loops.has(k)||beds[map]?.includes(k)||k===150||Object.values(results).includes(k)||stars.includes(k))continue;bytes-=v.length*v.numberOfChannels*4;buffers.delete(k)}
 if(bytes+size<=cap){buffers.set(id,b);bytes+=size}
 }).catch(()=>{failed.set(id,failed.has(id)?Infinity:now()+6);console.warn('Audio unavailable',id)}).finally(()=>{pending.delete(id);pump()})
}
function init(o){
 if(owner===o)return
 owner=o;ctx=o.ctx;out=ctx.createDynamicsCompressor();out.threshold.value=-12;out.ratio.value=5;out.connect(o.master)
 delay=ctx.createDelay();feedback=ctx.createGain();feedback.gain.value=.14;delay.delayTime.value=.105;delay.connect(feedback);feedback.connect(out)
 for(const id of [...Object.values(results),...stars,...paper,11,12,4,7,8,120,121,130,5,6,10,70,150,105,9,134,132,104])load(id)
}
function kill(v,fade=.025){
 v.g.gain.cancelScheduledValues(now());v.g.gain.setTargetAtTime(0,now(),fade/4);v.s.stop(now()+fade);voices.delete(v);loops.delete(v.loop)
}
function play(id,group='role',amp=.5,priority=2,tag=id,gap=.12,pan=0,rate=1,loop=false){
 if(!ctx||ctx.state!=='running'||document.hidden||!owner.volume||!cfg[group]||!cfg.master)return
 if(now()-(last.get(tag)??-99)<gap)return
 if(!buffers.has(id)){
 load(id)
 if(priority>=4&&group==='boss'&&buffers.has(150))id=150
 else if(!loop&&group==='ui'&&buffers.has(12))id=12
 else return
 }
 if(!loop&&voices.size>=limit){
 let victim
 for(const v of voices)if(v.priority<priority&&(!victim||v.priority<victim.priority))victim=v
 if(!victim)return
 kill(victim)
 }
 last.set(tag,now())
 const s=ctx.createBufferSource(),g=ctx.createGain(),p=ctx.createStereoPanner(),v={s,g,p,priority,group,tag,loop:loop?id:0}
 s.buffer=buffers.get(id);s.playbackRate.value=rate;s.loop=loop;p.pan.value=Math.max(-.82,Math.min(.82,pan))
 g.gain.value=loop?0:amp*cfg[group]*cfg.master/8000
 s.connect(g);g.connect(p);p.connect(out);if((map===1||map===3)&&group!=='ui'&&!loop)p.connect(delay)
 if(loop)loops.set(id,v);else voices.add(v)
 if(priority>=4)duck=now()+.6
 s.onended=()=>{voices.delete(v);s.disconnect();g.disconnect();p.disconnect()};s.start();return v
}
function stop(all=true){
 for(const v of voices)if(all||v.group!=='ui')kill(v)
 if(!all){for(const v of loops.values())kill(v,.18)}
 if(loops.has(534))kill(loops.get(534),.15)
 if(all){queue.length=0;for(const v of loops.values())kill(v,.18);map=-1;run=null;prev=null;last.clear()}
 active=false
}
function ambience(b,scale){
 for(const id of beds[map]||[]){
 if(mobile&&loops.has(534)&&beds[map].indexOf(id)>1)continue
 let v=loops.get(id)||play(id,'env',1,0,'loop'+id,0,0,1,true)
 if(v)v.g.gain.setTargetAtTime(scale*(b?.36:1)*(id===23?.28:id===533?(b?1.45:.16):id>=530?.47:.72)*cfg.env*cfg.master/8000,now(),.35)
 }
}
function frame(s,on){
 if(!ctx||ctx.state==='closed')return
 stepStars()
 if(s.phase==='upgrade'&&active)play(pick('paper',paper),'ui',.48,3,'draft',.3)
 if(!on||s.phase!=='playing'){if(active)stop(false);return}
 const m=({forest:0,cavern:1,garden:2,castle:3})[s.environment?.mapId]??(s.castleBossQa||s.castle25?3:s.gardenQa||s.garden25?2:s.cavernQa||s.cavern25?1:0)
 if(run!==s||m!==map){stop();run=s;map=m;deadline=now()+4;for(const id of [...beds[m],...details[m],...Object.values(roles),...Object.values(results),...stars,11,135,534,...Object.values(extra),...stages[m].flatMap(k=>identity[k]),...byMap[m],...Object.values(weaponSounds),...frequent,122,123,125,131,133,151])load(id)}
 const p=s.player,st=s.stats,e=s.enemies.find(x=>x.hp>0&&identity[x.kind]),a={n:s.enemies.length,mastery:p.upgrades?.mastery_mage?'mage':p.upgrades?.mastery_warrior?'warrior':null,wave:s.wave?.number,xp:p.xp,buffs:(s.environment?.buffs||[]).map(x=>x.kind),hp:p.hp,shield:p.shield,dash:p.dash,k:st.kills,d:st.damage,g:s.journey?.gold||0,l:p.level,b:e?.id,name:e?.kind,w:{...p.weaponTimers}}
 if(prev){
 if(a.mastery&&!prev.mastery)reward('fusion')
 if(a.mastery==='warrior'&&!prev.mastery)play(405,'role',.28,2,'fly',1)
 }
 if(active&&prev){
 if(a.dash<=0&&prev.dash>0)play(403,'role',.23,1,'land',.3)
 if(a.wave>prev.wave)play(151,'ui',.38,3,'wave',.6)
 if(a.xp>prev.xp&&a.g===prev.g)play(281,'hit',.09,1,'xp',.55)
 if(a.buffs.length<prev.buffs.length)play(104,'hit',.17,1,'cleanse',.65)
 if(a.hp<prev.hp&&a.hp<p.maxHp*.23)play(411,'hit',.55,4,'criticalhp',2)
 if(a.hp<prev.hp)play(121,'hit',1,5,'hurt',.21)
 if(a.hp>prev.hp+2)play(a.d>prev.d?718:100,'hit',.25,2,'heal',.65)
 if(a.shield>prev.shield+5)play(395,'role',.23,2,'absorb',.6)
 if(a.shield<prev.shield)play(a.shield?pick("block",block):9,'hit',.65,4,'shield',.24)
 if(a.dash>prev.dash)play(p.upgrades?.mastery_mage?401:pick('dash',dashes),'role',.55,3,'dash',.2)
 if(a.n>prev.n+3)play(717,'boss',.17,1,'spawn',1)
 if(a.k>prev.k)play(a.k-prev.k>5?265:pick("death",[123,124,260,261,263]),'hit',.25,1,'kills',.24)
 if(a.g>prev.g)play(pick('coin',coins),'ui',.21,1,'gold',.28)
 if(a.l>prev.l)play(719,'ui',.58,4,'level',.5)
 if(e&&e.id!==prev.b)play(identity[e.kind][2],'boss',.69,4,'arrival',1)
 if(!e&&prev.b)play(prev.name==="wolfKing"?711:125,'boss',.65,3,'fall',1)
 for(let k of ['orbit','drone'])if(a.w[k]>prev.w[k])play(k==='orbit'?714:713,'role',.22,1,k,.24)
 if(a.d>prev.d&&now()-(last.get('hit')??-9)>.1){
 let count=0,x=0
 for(const z of s.enemies){const hp=health.get(z);if(hp>z.hp){count++;x+=z.x}}
 if(count)play(count>20?125:count>5?122:count>1?120:pick('single',[113,114,120,121,124]),'hit',.26,1,'hit',mobile?.09:.06,(x/count-p.x)/630,.91+Math.random()*.18)
 }
 }
 for(const z of s.enemies)health.set(z,z.hp)
 prev=a;active=true;fire(s);weapons(s)
 if(now()>deadline){let ids=details[m];play(e?(e.kind==='witch'?321:e.kind==='aili'?pick('joint',joints):identity[e.kind][2]):ids[Math.floor(Math.random()*ids.length)],'env',.32,0,'detail',3,Math.random()-.5,e?.65:1);deadline=now()+7+Math.random()*10}
 if(now()-(last.get('env')??-1)>.15){last.set('env',now());ambience(e,now()<duck?.2:voices.size>8?.52:1)}
 const ch=s.forestedCombat?.luna
 if(now()-(last.get('mob')??-10)>.55){
 const mob=s.enemies.find(z=>!identity[z.kind]&&z.hp>0&&z.dashPattern?.wait>0)
 if(mob)play(92,'boss',.24,2,'mob',.55,(mob.x-p.x)/650)
 }
 for(const v of voices)if(v.tag==='charge'&&!((ch?.r??ch?.q)?.at>s.time))kill(v)
}
const health=new WeakMap
const extra={bloom:100,candy:52,castleGold:130,critical:120,crystal:44,forestSummonCall:75,heal:100,ice:140,mirror:152,portal:102,reflect:64,shield:105,ward:105,gardenPuppet:53,gardenPuppetLunge:55}
const seenFX=new WeakMap
function effects(s,fx){
 if(!active||s!==run)return
 for(const x of fx)if(x.life>0&&extra[x.kind]&&seenFX.get(x)!==x.kind){
 seenFX.set(x,x.kind)
 play(extra[x.kind],x.kind==='critical'?'hit':'role',.28,2,x.kind,.29,(x.x-s.player.x)/650)
 }
}
function cue(k,group,priority,pos){
 if(!run||!active||!ctx)return;
 const b=identity[k],tell=group==='tell'||group.startsWith('twin-tell'),enemy=b||tell||group.startsWith('twin')||group==='boss'||k==='forestPackCall'
 let id=roles[k]
 if(k==='crackle')return
 if(k==='forestPackCall'){id=710;play(73,'boss',.24,3,'pack',.8)}
 if(k==='witch'&&!tell)play(143,'boss',.2,2,'warp',.7)
 if(k==='witch'&&tell)play(716,'boss',.31,4,'hiss',.55)
 if(k==='aili'&&!tell)play(pick('joint',joints),'boss',.36,2,'joint',.22)
 if(k==='nicole'&&!tell)play(360,'boss',.36,2,'gear',.3)
 if(k==='wolfKing'&&!tell)play(120,'boss',.34,2,'claw',.28)
 if(k==='titan'&&!tell)play(333,'boss',.31,2,'crystal',.42)
 if(k==='shion'&&!tell)play(372,'boss',.21,2,'echo',.37)
 if(k==='feiyeBorn')play(425,'role',.33,2,'flame-on',.5)
 if(k==='meiluConvert')id=391
 const skill=pos?.gardenBoss?.move||pos?.cavernBoss?.skill||pos?.castleBoss?.aim?.kind||pos?.castleBoss?.movement
 const pair=gaps[pos?.kind]||moves[skill]||identity[k]
 if(pair)id=pair[tell?0:1]
 if(group==='auto'&&attacks[k])id=pick(k,attacks[k])
 if(k==='meiluWard')id=235
 if(k==='meiluReverse')id=432
 if(k==='meiluCounter')id=431
 if(k==='heavyReady')id=95
 if(k==='eirinStorm')id=231
 if(k==='feiyeBorn')id=424
 if(k==='feiyeDread')id=392
 if(k==='liefVolley'){id=715;play(111,'role',.25,2,'rain',.4)}
 if(k==='lunaImpact')id=6
 if(k==='lunaFocus')id=420
 if(k==='lunaAmp')id=421
 if(k==='lunaEcho')id=221
 if(k==='liefGust')id=222
 if(k==='meiluBloom')id=220
 if(k==='liefVolleyCharge')id=112
 if(k==='feiyeEmber')id=245
 if(k==='eirinGuard')id=pick('block',block)
 if(k==='forestCleave'&&group!=='auto')id=231
 if(k==='meiluWard')play(64,'role',.2,2,'lock',.45)
 if(k==='eirinStorm')play(90,'role',.2,2,'draw',.6)
 if(!id&&!tell)return
 if(!id)id=150
 if(k==='bow')play(115,'role',.15,1,'air',.2,0,1.65)
 if(k==='ember')play(85,'role',.12,1,'spark',.38,0,1.45)
 if(k==='lunaImpact')play(225,'role',.22,2,'dust',.42)
 if(k==='eirinStorm')play(435,'role',.36,2,'steel',.24,0,.8)
 if(k==='meiluCounter')play(64,'role',.38,2,'clang',.24)
 const dx=(pos?.x??run.player.x)-run.player.x,auto=group==='auto',hit=group==='contact'
 const amp=(tell?.9:auto?.31:hit?.18:enemy?.65:.56)/(1+Math.abs(dx)/(tell?3000:1100))
 play(id,enemy?'boss':hit?'hit':'role',amp,tell?5:priority,group==='contact'?'hit':group,tell?.22:auto?(mobile?.1:.07):k==='charge'?2:k==='crackle'?1.3:enemy?.36:.16,dx/640,tell?1:auto||hit?.94+Math.random()*.12:1)
}
function event(k){
 if(k==='chosen')return reward('common')
 const id=({chosen:133,revive:104,revived:105,defeatPlayer:125,bossDefeat:75,'cast-fire':81,'cast-ice':140,'cast-storm':145,'cast-bloom':100,'cast-ward':105,'cast-lance':115})[k]
 if(id)play(id,k==='chosen'?'ui':'role',.5,3,k,.4)
}
function batch(arr){
 for(const k of new Set(arr)){
 const id=({attackBow:7,attackBlade:8,hurt:121,pickup:131,level:105,dangerArmed:150,victory:105,failure:411})[k]
 if(id&&!(active&&['attackBow','attackBlade','dangerArmed'].includes(k)))play(id,k==='hurt'?'hit':'ui',k==='pickup'?.18:.65,4,k==='pickup'?'gold':k,.27)
 }
}
function panel(){
 const box=document.createElement('dialog');box.style.cssText='background:#161c35;color:white;border:1px solid #7781a9;border-radius:16px;padding:22px;width:min(340px,80vw);max-height:80vh;overflow:auto'
 box.innerHTML='<strong>星夜 · 分组音量</strong><p>音效总量与音乐音量沿用原设置</p>'
 for(const [k,label] of Object.entries({master:'主音量',role:'角色技能',boss:'敌人与首领',hit:'命中反馈',env:'环境',ui:'界面',voice:'语音（预留）'})){
 const row=document.createElement('label');row.style.cssText='display:flex;justify-content:space-between;padding:8px 0'
 row.innerHTML=label+'<input type="range" max="100" value="'+cfg[k]+'"><output>'+cfg[k]+'</output>'
 let input=row.querySelector('input');input.disabled=k==='voice';input.oninput=()=>{cfg[k]=+input.value;row.lastChild.value=cfg[k];try{localStorage.setItem(key,JSON.stringify(cfg))}catch{}
 if(music)music.volume=musicGain*cfg.master/100;musicVolumeListener?.(cfg.master/100)
 for(const v of voices)if(v.group===k||k==='master')kill(v)
 if(active)ambience(false,1)
 };box.append(row)
 }
 const done=document.createElement('button');done.textContent='完成';done.onclick=()=>box.close();box.append(done);document.body.append(box);box.onclose=()=>box.remove();box.showModal()
}
function settings(label){
 const btn=document.createElement('button');btn.type='button';btn.textContent='分组音量';btn.onclick=e=>{e.preventDefault();e.stopPropagation();panel()};label.append(btn)
}
if(typeof document!=='undefined')document.addEventListener('click',e=>{
 const b=e.target?.closest?.('button,[role=button]');if(!b||b.disabled)return
 const txt=(b.getAttribute('aria-label')||b.textContent).trim()
 if(/chapter-draw-pick-|chapter-upgrade-|chapter-talent-confirm/.test(b.id)||/购买|锻体|强化/.test(txt))return
 const id=/重抽|刷新/.test(txt)?pick('paper',paper):/删除|移除/.test(txt)?215:/返回|关闭|取消/.test(txt)?282:/商店|星铺/.test(txt)?134:/地图|关卡/.test(txt)?413:280
 play(id,'ui',.36,2,'click',.06)
},true)
if(typeof document!=='undefined')document.addEventListener('pointerover',e=>{
 const b=e.target?.closest?.('button,[role=button]')
 if(b&&e.pointerType==='mouse'&&!b.contains(e.relatedTarget))play(281,'ui',.16,1,'hover',.16)
},true)
if(typeof document!=='undefined')document.addEventListener('pointerdown',e=>{
 const b=e.target?.closest?.('button:disabled,[aria-disabled=true]')
 if(b)reward('invalid')
},true)
if(typeof document!=='undefined')document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
return {setSound13MusicListener,reward,effects,event,init,frame,stop,cue,batch,settings,music:(el,gain)=>{music=el;musicGain=gain;el.volume=gain*cfg.master/100},metrics:()=>({bytes,voices:voices.size,loops:loops.size,map,loaded:buffers.size})}
})()

export const setSound13MusicListener=S13.setSound13MusicListener;
