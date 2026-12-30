import { ToyService, timeout, type SDK } from "./service";
import { mountToyPanel } from "./panel";
import "./shell.css";
const service=new ToyService();
const src="https://s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js";
async function hostSDK():Promise<SDK|undefined>{
  if(window.toy) return window.toy;
  // Offline/direct-file play must not depend on a platform script or network.
  if(window.parent===window&&!/(^|\.)(bilibili\.com|biligame\.com)$/i.test(location.hostname))return;
  const tag=document.createElement("script");tag.src=src;tag.async=true;
  try{return await timeout(new Promise<SDK|undefined>((resolve,reject)=>{tag.onload=()=>resolve(window.toy);tag.onerror=reject;document.head.append(tag);}),2200);}catch{return;}
}
async function start(){
  const sdk=await hostSDK();
  const apply=(c:Awaited<ReturnType<NonNullable<SDK["getContainerState"]>>>)=>{
    for(const k of ["left","right","top","bottom"] as const){const n=c?.safeArea?.[k];if(typeof n==="number"&&Number.isFinite(n))document.documentElement.style.setProperty("--toy-"+k,Math.max(0,Math.min(120,n))+"px");}
  };
  try{sdk?.onContainerChange?.(apply);void sdk?.getContainerState?.().then(apply).catch(()=>{});}catch{/* optional host facility */}
  await service.enter(sdk);
  window.addEventListener("roguelab-toy-checkpoint",e=>void service.checkpoint((e as CustomEvent).detail?.score));
  await import("../expeditionMain");
  mountToyPanel(service,sdk);
}
void start().catch(()=>{const n=document.querySelector("#chapter-notice");if(n)n.textContent="游戏未能启动，请重新打开或更新系统 WebView。";});
