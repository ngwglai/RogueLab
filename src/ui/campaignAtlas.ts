export type CampaignAtlasKind="少女"|"技能"|"卡牌"|"武器"|"怪物"|"首领"|"地图"|"机制";
export type CampaignAtlasCrop={x:number;y:number;width:number;height:number;imageWidth:number;imageHeight:number};
export type CampaignAtlasEntry={
  id:string;kind:CampaignAtlasKind;name:string;description:string;
  thumbnail?:string;image?:string;crop?:CampaignAtlasCrop;known?:boolean;related?:readonly string[];
  tags?:readonly string[];
  art?:{id:string;kind:"card"|"weapon"|"forge"};
  preview?: (host:HTMLElement)=>void|(()=>void);
};
const categories:readonly CampaignAtlasKind[]=["少女","技能","卡牌","武器","怪物","首领","地图","机制"];
export function campaignAtlasMatches(entry:CampaignAtlasEntry,text:string,kind:CampaignAtlasKind|"全部",detailVisible=true){
  const tokens=text.normalize("NFKC").toLowerCase().trim().split(/\s+/).filter(Boolean);
  return (kind==="全部"||entry.kind===kind)&&tokens.every(token=>
    [entry.name,entry.kind,...(detailVisible?[entry.description,...(entry.tags??[])]:[])].join(" ").normalize("NFKC").toLowerCase().includes(token));
}
export function makeCampaignAtlas(doc:Document,entries:readonly CampaignAtlasEntry[],discovery?:(key:string)=>boolean,artwork?:(entry:CampaignAtlasEntry)=>HTMLElement|undefined){
  const root=doc.createElement("section"), search=doc.createElement("input"), filter=doc.createElement("select");
  const count=doc.createElement("output"), list=doc.createElement("ul"), detail=doc.createElement("article");
  const stage=doc.createElement("div"),tabs=doc.createElement("nav");
  tabs.className="book-tabs";tabs.setAttribute("aria-label","图鉴分类");
  stage.className="book-stage";
  search.placeholder="搜索名称或效果";
  const tag=doc.createElement("select"), rarity=doc.createElement("select"), seen=doc.createElement("select");
  rarity.setAttribute("aria-label","卡牌稀有度");tag.setAttribute("aria-label","卡牌分类");seen.setAttribute("aria-label","发现状态");
  for(const value of ["全部","已发现","未发现"]){const opt=doc.createElement("option");opt.value=opt.textContent=value;seen.append(opt);}
  const tools=doc.createElement("div");tools.className="campaign-atlas-controls";
  root.className="campaign-atlas";search.type="search";search.setAttribute("aria-label","搜索图鉴");
  filter.setAttribute("aria-label","图鉴类别");count.setAttribute("aria-live","polite");detail.tabIndex=-1;
  for(const group of ["全部",...categories]){const option=doc.createElement("option");option.value=option.textContent=group;filter.append(option);}
  for(const name of ["全部","少女","首领","怪物","技能","卡牌","武器","地图","机制"]){
    const b=doc.createElement("button");b.type="button";b.textContent=name;
    b.onclick=()=>{filter.value=name;syncTags();refresh();};tabs.append(b);
  }
  const index=new Map(entries.map(entry=>[entry.id,entry]));
  function known(e:CampaignAtlasEntry){
    if(e.known!==undefined)return e.known;
    if(!discovery)return undefined;
    if(e.kind==="首领")return discovery("boss:"+e.id.slice("enemy:".length));
    if(e.kind==="卡牌"||e.kind==="怪物"||e.kind==="地图")return discovery(e.id);
    return undefined;
  }
  let stop:(()=>void)|undefined;
  let selected:string|undefined, dialog:HTMLDialogElement|undefined;
  function clearPreview(){stop?.();stop=undefined;detail.querySelector(".campaign-atlas-preview")?.replaceChildren();}
  function closeZoom(){if(dialog?.open)dialog.close();dialog=undefined;}
  function syncTags(){
    for(const [control,tagIndex] of [[tag,0],[rarity,1]] as const){
      const previous=control.value;
      const tags=Array.from(new Set(entries.filter(e=>e.kind==="卡牌").map(e=>e.tags?.[tagIndex]).filter((x):x is string=>!!x)));
      control.replaceChildren(...["全部",...tags].map(value=>{const option=doc.createElement("option");option.value=option.textContent=value;return option;}));
      control.hidden=filter.value!=="卡牌";
      control.value=!control.hidden&&tags.includes(previous)?previous:"全部";
    }
    seen.hidden=!discovery||!["全部","卡牌","怪物","首领","地图"].includes(filter.value);
    if(seen.hidden)seen.value="全部";
  }
  function open(id:string,focus=true){
    const entry=index.get(id);if(!entry)return;
    clearPreview();closeZoom();detail.replaceChildren();stage.replaceChildren();detail.scrollTop=0;selected=id;
    Array.from(list.querySelectorAll<HTMLButtonElement>("button")).forEach(button=>button.setAttribute("aria-current",String(button.dataset.atlasEntry===id)));
    const h=doc.createElement("h2"),p=doc.createElement("p");
    h.textContent=entry.name;p.textContent=entry.description;
    detail.append(h);
    if(known(entry)===false){
      p.textContent="尚未记录。远征中实际遇见或取得后解锁详情。";detail.append(p);if(focus)detail.focus({preventScroll:true});return;
    }
    detail.append(p);
    const marks=doc.createElement("small");marks.textContent=(entry.tags??[]).join(" · ");if(marks.textContent)detail.append(marks);
    const emblem=artwork?.(entry);if(emblem)stage.append(emblem);
    if(entry.image){
      const image=()=>{
        const img=doc.createElement("img");img.src=entry.image!;img.alt=entry.name;img.loading="lazy";
        const crop=entry.crop;
        if(!crop||crop.x<0||crop.y<0||crop.width<=0||crop.height<=0||crop.imageWidth<crop.x+crop.width||crop.imageHeight<crop.y+crop.height)return img;
        const mask=doc.createElement("span");mask.className="campaign-atlas-crop";mask.style.aspectRatio=crop.width+"/"+crop.height;
        img.style.width=crop.imageWidth/crop.width*100+"%";img.style.height=crop.imageHeight/crop.height*100+"%";
        img.style.left=-(crop.x/crop.width)*100+"%";img.style.top=-(crop.y/crop.height)*100+"%";mask.append(img);return mask;
      };
      const zoom=doc.createElement("button");zoom.type="button";zoom.textContent="放大鉴赏";
      const dlg=doc.createElement("dialog"),large=image(),close=doc.createElement("button");
      close.type="button";close.textContent="关闭鉴赏";close.onclick=()=>dlg.close();
      dlg.setAttribute("aria-label",entry.name+" · 放大鉴赏");
      dlg.append(large,close);dlg.addEventListener("close",()=>{if(zoom.isConnected&&!zoom.closest("[hidden]"))zoom.focus({preventScroll:true});});
      zoom.onclick=()=>{dialog=dlg;dlg.showModal();close.focus();};stage.append(image(),zoom);detail.append(dlg);
    }
    for(const id of entry.related??[]){
      const linked=index.get(id);if(!linked)continue;
      const b=doc.createElement("button");b.type="button";b.textContent=linked.name;b.onclick=()=>open(id);
      if(linked.kind==="技能"&&linked.image){
        const icon=doc.createElement("img");icon.src=linked.image;icon.alt="";
        const info=doc.createElement("small");info.textContent=linked.description.split(" · ").pop()??"";
        b.prepend(icon);b.append(info);b.className="book-ability";
      }
      detail.append(b);
    }
    if(entry.preview){
      const demo=doc.createElement("div"),b=doc.createElement("button");demo.className="campaign-atlas-preview";
      b.type="button";b.textContent="预览动作";b.onclick=()=>{clearPreview();stop=entry.preview?.(demo)||undefined;};
      detail.append(b,demo);
    }
    if(focus)detail.focus({preventScroll:true});
  }
  function refresh(){
    const rows=entries.filter(e=>campaignAtlasMatches(e,search.value,filter.value as CampaignAtlasKind|"全部",known(e)!==false)&&
      (seen.value==="全部"||known(e)===(seen.value==="已发现"))&&
      (tag.hidden||tag.value==="全部"||e.tags?.[0]===tag.value)&&
      (rarity.hidden||rarity.value==="全部"||e.tags?.[1]===rarity.value));
    const measured=rows.filter(e=>known(e)!==undefined), countKnown=measured.filter(e=>known(e)).length;
    count.textContent=rows.length+" 条"+(measured.length?" · 已发现 "+countKnown+"/"+measured.length:"");
    for(const t of Array.from(tabs.children))t.setAttribute("aria-pressed",String(t.textContent===filter.value));
    list.replaceChildren(...rows.map(e=>{
      const li=doc.createElement("li"),b=doc.createElement("button");
      b.type="button";b.dataset.atlasEntry=e.id;b.setAttribute("aria-current",String(e.id===selected));b.textContent=e.kind+" · "+e.name+(known(e)===false?" · 未发现":"");b.onclick=()=>open(e.id);
      if(known(e)!==false){
        if(e.thumbnail||e.image&&!e.crop){
          const icon=doc.createElement("img");icon.src=e.thumbnail??e.image!;icon.alt="";icon.loading="lazy";
          b.prepend(icon);if(e.thumbnail){b.className="book-actor";b.lastChild!.textContent=e.name.split("·").pop()!.trim();}
        }else if(e.crop&&e.image){
          const tile=doc.createElement("span");tile.className="book-twin";
          tile.style.backgroundImage="url("+JSON.stringify(e.image)+")";b.prepend(tile);
        }else{const emblem=artwork?.(e);if(emblem)b.prepend(emblem);}
      }
      li.append(b);return li;
    }));
    if(rows.length&&!rows.some(e=>e.id===selected))open(rows[0].id,false);
    if(!rows.length){clearPreview();detail.replaceChildren();stage.replaceChildren();selected=undefined;const empty=doc.createElement("li");empty.textContent="无符合条件的条目。";list.append(empty);}
  }
  search.oninput=refresh;filter.onchange=()=>{syncTags();refresh();};tag.onchange=rarity.onchange=seen.onchange=refresh;
  tools.append(search,filter,tag,rarity,seen,count);root.append(tabs,tools,list,stage,detail);syncTags();refresh();
  return {root,open,refresh,stopPreview(){clearPreview();closeZoom();},reveal(){if(selected)open(selected,false);}};
}
