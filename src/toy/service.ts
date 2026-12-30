import {readChapterCavernPair,restoreToyChapter} from "../services/expeditionStorage";
import {toyScope,setToyOwner} from "./context";
import {CLOUD_KEY,RANK_BOARD,DISCOVERY_KEY,encode,decode,digest,edition,endlessScore,errText,reconcile,type CloudBody} from "./codec";
export type SDK={
  getUserProfile():Promise<{toyOpenId?:string}>;getCloudStorage(keys:string[]):Promise<Record<string,string>>;
  setCloudStorage(data:Record<string,string>):Promise<unknown>;
  submitScore(data:{board:number;score:number;scoreNote?:string}):Promise<unknown>;
  getRankList(data:{board:number;period:"all";limit:number}):Promise<unknown>;
  getContainerState?():Promise<Container>;onContainerChange?(fn:(c:Container)=>void):()=>void;
  setContainerMode?(opt:{orientation:"landscape";immersive:boolean}):Promise<unknown>;
};
type Container={safeArea?:Partial<Record<"top"|"right"|"bottom"|"left",number>>;orientation?:string;viewport?:{height:number;width:number}};
declare global {interface Window {toy?:SDK}}
export const timeout=<T>(p:Promise<T>,ms:number)=>new Promise<T>((resolve,reject)=>{
  const id=setTimeout(()=>reject(Error("B站响应超时")),ms);p.then(resolve,reject).finally(()=>clearTimeout(id));
});
const get=(key:string)=>{try{return localStorage.getItem(toyScope(key));}catch{return null;}};
const set=(key:string,v:string)=>{try{localStorage.setItem(toyScope(key),v);}catch{/* IDB progress is independent */}};
const localDiscovery=()=>{try{const v=JSON.parse(get(DISCOVERY_KEY)??"[]");return Array.isArray(v)?v.filter((s):s is string=>typeof s==="string"&&s.length<=200):[];}catch{return [];}};
export class ToyService{
  sdk?: SDK; message="未连接 B站，使用本机游客档。"; busy=false;conflict=false; needsReload=false;
  private validatedOpenId?:string;
  private listeners=new Set<()=>void>();private again=false;private cachedRanks?:string[];
  private rateLimited=false;
  change(){for(const fn of this.listeners)fn();}
  listen(fn:()=>void){this.listeners.add(fn);return ()=>this.listeners.delete(fn);}
  private status(v:string){this.message=v;this.change();}
  async enter(sdk?:SDK){
    if(!sdk)return;
    try{
      const p=await timeout(sdk.getUserProfile(),2500);
      if(typeof p.toyOpenId!=="string"||!p.toyOpenId||p.toyOpenId.length>256)throw Error("无独立用户标识");
      this.validatedOpenId=p.toyOpenId;setToyOwner(await digest(p.toyOpenId));this.sdk=sdk;
      await this.sync("initial");
    }catch{this.status("未取得 B站帐号标识，使用独立游客档，不上传或覆盖云档。");}
  }
  private async local(){
    const records=await readChapterCavernPair(), discoveries=localDiscovery().sort();
    const body:CloudBody={format:1,edition,records,discoveries};
    const local=records.campaign.revision||discoveries.length?await encode(body):undefined;
    return {body,local,rev:records.campaign.revision};
  }
  async sync(mode:"initial"|"auto"|"manual"|"takeCloud"|"keepLocal"){
    if(!this.sdk){this.change();return;}
    if(this.busy){if(mode==="auto")this.again=true;return;}
    if(this.needsReload||((this.conflict||this.rateLimited)&&mode==="auto"))return;
    if(mode==="manual"||mode==="takeCloud"||mode==="keepLocal")this.rateLimited=false;
    this.busy=true;this.change();
    try{
      const {local,rev}=await this.local(),base=get("sync-base");
      // One read per checkpoint (not per key or frame). Never upload before reading.
      const row=await timeout(this.sdk.getCloudStorage([CLOUD_KEY]),mode==="initial"?2200:7000);
      const remote=row[CLOUD_KEY]===undefined?undefined:await decode(row[CLOUD_KEY]);
      let action=reconcile(local?.id,remote?.id,base);
      if(mode==="takeCloud"&&remote)action="pull";
      else if(mode==="keepLocal"&&local)action="push";
      if(action==="equal"){
        if(remote)set("sync-base",remote.id);
        this.conflict=false;this.status(local?"进度已同步。":"已连接 B站，新远征将在保存时上传。");
      }else if(action==="pull"){
        // Only apply in boot or on deliberate confirmation in the camp; never replace a live world.
        if(mode!=="initial"&&mode!=="takeCloud"){this.conflict=true;this.status("检测到另一设备的进度，请回营选择使用哪一份。");return;}
        if(!remote)throw Error("没有可恢复的云档");
        await restoreToyChapter(rev,remote.body.records);
        set(DISCOVERY_KEY,JSON.stringify(remote.body.discoveries));set("sync-base",remote.id);
        this.conflict=false;this.needsReload=mode!=="initial";this.status("已恢复 B站云档。");
        if(this.needsReload)location.reload();
      }else if(action==="conflict"){this.conflict=true;this.status("本机与云端进度不同；未覆盖任何一份，请在营地选择。");}
      else if(local){
        // Initial load only reconciles and never writes a local-only run without player action.
        if(mode==="initial"){this.conflict=false;this.status("已连接 B站；本机进度将在下次保存时同步。");return;}
        await timeout(this.sdk.setCloudStorage({[CLOUD_KEY]:local.wire}),9000);
        set("sync-base",local.id);this.conflict=false;this.status("本机进度已保存到 B站云端。");
      }

    }catch(e){this.rateLimited=(e as {code?:number})?.code===307044;this.status(errText(e));}
    finally{this.busy=false;this.change();if(this.again){this.again=false;void this.sync("auto");}}
  }
  private rankWriting=false;
  async checkpoint(score?:{wave:unknown;kills:unknown}){
    if(!this.sdk)return;
    if(score){const value=endlessScore(score.wave,score.kills);
      if(value!==undefined&&value>Number(get("rank-best")??0)&&value>Number(get("rank-pending")??0))set("rank-pending",String(value));}
    await this.sync("auto");await this.sendPending();
  }
  async sendPending(){
    if(!this.sdk||this.rankWriting||this.rateLimited||!this.validatedOpenId)return;
    const n=Number(get("rank-pending")??0);
    if(n<=Number(get("rank-best")??0)||n<=0||!Number.isSafeInteger(n))return;
    this.rankWriting=true;
    try{await timeout(this.sdk.submitScore({board:RANK_BOARD,score:n,scoreNote:"无尽远征"}),9000);
      set("rank-best",String(n));this.cachedRanks=undefined;
    }catch(e){if((e as {code?:number})?.code===307044)this.rateLimited=true;this.status("无尽成绩待重试；"+errText(e));}
    finally{this.rankWriting=false;}
  }
  async ranks(refresh=false){
    if(!this.sdk) return ["在 B站 Toy 内登录后即可查看。"];
    if(this.cachedRanks&&!refresh)return this.cachedRanks;
    try{const result=await timeout(this.sdk.getRankList({board:RANK_BOARD,period:"all",limit:20}),7000);
      const raw=Array.isArray(result)?result:(result as {list?:unknown[]})?.list;
      if(!Array.isArray(raw))throw Error("未知榜单格式");
      const rows=raw.slice(0,20).filter(x=>typeof x?.score==="number"&&Number.isFinite(x.score)).map((x,i)=>{
        const nick=[x.nickname,x.uname,x.name,x.userName,x.user?.nickname,x.user?.name].find(n=>typeof n==="string"&&n.trim());
        return String(x.rank??i+1)+"　"+String(nick??"玩家").slice(0,32)+" · 第 "+Math.floor(x.score/10000)+" 波 · "+(x.score%10000)+" 击败";
      });return this.cachedRanks=rows.length?rows:["还没有成绩，期待第一位挑战者。"];
    }catch(e){return [errText(e)];}
  }
}
