import {ToyService,type SDK} from "./service";
const el=<K extends keyof HTMLElementTagNameMap>(tag:K,txt="")=>{const n=document.createElement(tag);n.textContent=txt;return n;};
const button=(txt:string,act:()=>unknown)=>{const b=el("button",txt);b.type="button";b.onclick=act;return b;};
export function mountToyPanel(s:ToyService,host?:SDK){
  const dialog=el("dialog");dialog.className="toy-dialog";dialog.setAttribute("aria-labelledby","toy-heading");
  const h=el("h2","哔哩哔哩 · 远征记录");h.id="toy-heading";const close=button("关闭",()=>dialog.close());
  const title=el("header");title.append(h,close);
  const info=el("p");info.setAttribute("role","status");const controls=el("div");controls.className="toy-actions";
  const sync=button("同步进度",async()=>{await s.sync("manual");await s.sendPending();});
  const pull=button("使用云档",()=>{if(confirm("用云档替换本机进度并重新进入营地？"))void s.sync("takeCloud");});
  const push=button("保留本机档",()=>{if(confirm("用本机进度覆盖云档？"))void s.sync("keepLocal");});
  const rotate=button("请求横屏",async()=>{try{await host?.setContainerMode?.({orientation:"landscape",immersive:true});}catch{note.textContent="宿主未切换横屏，可继续竖屏游玩。";}});rotate.hidden=!host?.setContainerMode;
  const note=el("p","按到达波数优先、击败数其次排名。成绩仅在无尽远征结算后提交。");const list=el("ol");
  const rank=button("查看无尽榜",async()=>{rank.disabled=true;try{const items=await s.ranks(true);list.replaceChildren(...items.map(x=>el("li",x)));}finally{rank.disabled=false;}});controls.append(sync,rank,rotate,pull,push);
  function show(){info.textContent=s.message;sync.disabled=!s.sdk||s.busy;pull.hidden=push.hidden=!s.conflict;pull.disabled=push.disabled=s.busy;}
  const open=button("云档与榜单",()=>{show();if(!dialog.open)dialog.showModal();});
  dialog.append(title,info,controls,note,list);document.body.append(dialog);s.listen(show);
  const insert=()=>{const bar=document.querySelector(".campaign-utilities");if(!bar)return false;bar.append(open);return true;};
  if(!insert()){const o=new MutationObserver(()=>{if(insert())o.disconnect();});o.observe(document.body,{childList:true,subtree:true});}
}
