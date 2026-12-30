import {toyRelease} from "./context";
export const CLOUD_KEY = toyRelease()?"roguelab_v114_earned":"roguelab_v114_slot";
export const RANK_BOARD = toyRelease()?2:1;
export const DISCOVERY_KEY = toyRelease()?"library-release":"library-preview";
export const MAX_BYTES = 8 * 1024 * 1024; // local decode safety, not a service quota
export type CloudBody = {format:1; edition:string; records:unknown; discoveries:string[]};
export const edition = toyRelease()?"chapter-complete-v114-earned":"chapter-complete-v114-preview";
export const errText = (e:unknown) => (e as {code?:number})?.code===307044 ? "B站请求过于频繁，进度仍在本机；稍后手动重试。" : "服务暂时不可用，进度仍保存于本机。";
export async function digest(s:string) {
  const bytes = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s));
  return Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2,"0")).join("");
}
function base64(a:Uint8Array){let s="";for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(s);}
export async function encode(body:CloudBody) {
  const raw=JSON.stringify(body), bytes=new TextEncoder().encode(raw);
  if(bytes.length>MAX_BYTES)throw Error("本机存档超出同步的安全大小，未修改云档。");
  const id=await digest(raw);
  let enc="json",data=raw;
  if(typeof CompressionStream==="function"){
    const gz=new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
    if(gz.length*1.4<bytes.length){enc="gz";data=base64(gz);}
  }
  return {id, wire:JSON.stringify({v:1,id,enc,data})};
}
export async function decode(wire:unknown):Promise<{id:string;body:CloudBody}>{
  if(typeof wire!=="string"||wire.length>MAX_BYTES*2)throw Error("无法读取此云档格式。");
  const w=JSON.parse(wire);
  if(w?.v!==1||!/^[a-f0-9]{64}$/.test(w.id)||typeof w.data!=="string")throw Error("云档版本或校验值不符。");
  let raw:string;
  if(w.enc==="gz"){
    if(typeof DecompressionStream!=="function")throw Error("请升级浏览器再读取这个压缩存档。");
    const a=Uint8Array.from(atob(w.data),x=>x.charCodeAt(0));
    const reader=new Blob([a]).stream().pipeThrough(new DecompressionStream("gzip")).getReader();
    const td=new TextDecoder("utf-8",{fatal:true});let length=0;raw="";
    while(true){const x=await reader.read();if(x.done)break;length+=x.value.length;if(length>MAX_BYTES){await reader.cancel();throw Error("云档异常大。");}raw+=td.decode(x.value,{stream:true});}raw+=td.decode();
  }else if(w.enc==="json"){raw=w.data;if(new TextEncoder().encode(raw).length>MAX_BYTES)throw Error("云档异常大。");}
  else throw Error("不支持的云档格式。");
  if(await digest(raw)!==w.id)throw Error("云档校验失败，未修改本机进度。");
  const body=JSON.parse(raw) as CloudBody;
  if(body.format!==1||body.edition!==edition||!body.records||!Array.isArray(body.discoveries)||body.discoveries.length>4000||body.discoveries.some(v=>typeof v!=="string"||v.length>200))throw Error("云档不是本版远征存档。");
  return {id:w.id,body};
}
/** No automatic last-writer-wins: revisions from different devices are incomparable. */
export function reconcile(local:string|undefined,remote:string|undefined,base:string|null) {
  if(local===remote)return "equal";
  if(!local&&remote&&!base)return "pull";
  if(!remote&&!base)return "push";
  if(remote===base)return "push";
  if(local===base&&remote)return "pull";
  return "conflict";
}
export function endlessScore(wave:unknown,kills:unknown) {
  if(!Number.isSafeInteger(wave)||!Number.isSafeInteger(kills)||(wave as number)<1||(kills as number)<0)return;
  return Math.min(16777215,Math.min(wave as number,1677)*10000+Math.min(kills as number,9999));
}
