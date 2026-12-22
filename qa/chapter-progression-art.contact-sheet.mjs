// Run from the repository root: node qa/chapter-progression-art.contact-sheet.mjs <evidence-dir>
// Rasterize the SVG with Inkscape at nominal 1:1; does not load the game or a browser.
import {createServer} from "vite";
import {mkdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
const directory=process.argv[2]??"art-proof";
const server=await createServer({server:{middlewareMode:true,watch:null,ws:false},appType:"custom"});
const esc=x=>x.replaceAll("&","&amp;").replaceAll("<","&lt;");
async function sheet(name,entries,cols){
  const w=203,h=87;
  const out=entries.map((art,i)=>{
    const x=i%cols*w,y=Math.floor(i/cols)*h;
    const sizes=[[20,16],[40,57],[64,117]].map(([n,off])=>
      art.svg.replace(' viewBox=',` x="${off}" y="${34-n/2}" width="${n}" height="${n}" viewBox=`).replaceAll("#182238","#282828")).join("");
    return `<g transform="translate(${x} ${y})"><rect x="2" y="2" width="197" height="82" rx="5" fill="#202020" stroke="#555"/>${sizes}<text x="12" y="76">${esc(art.label)} · ${esc(art.id)}</text></g>`;
  });
  await writeFile(join(directory,name+".svg"),`<svg xmlns="http://www.w3.org/2000/svg" width="${w*cols}" height="${h*Math.ceil(entries.length/cols)}" color="#dedede" font-family="Noto Sans CJK SC,sans-serif" font-size="10" fill="#ddd"><rect width="100%" height="100%" fill="#141414"/>${out.join("")}</svg>`);
}
try{
  const {progressionArt}=await server.ssrLoadModule("/src/ui/chapterProgressArt.ts");
  const {FOREST_CARDS}=await server.ssrLoadModule("/src/data/cards/starlight.ts");
  const {chapterTalentPath}=await server.ssrLoadModule("/src/core/chapterForestTalents.ts");
  const cards=[...FOREST_CARDS.keys()].map(id=>progressionArt(id));
  const talents=["expedition","armament","guardian"].flatMap(x=>chapterTalentPath({},0,x)).map(x=>progressionArt(x.key,"talent"));
  const catalog=[...cards,...talents];
  const sample=["dim_light","barren","perplexity","erosion","forbidden_book","star_cut","golden_rule","time_stop",
    "mastery_warrior_speed","mastery_mage_speed","mastery_mage","mastery_warrior","universal_orbital_satellite",
    "universal_iron_hammer","universal_wind_tome","universal_sky_curtain","arsenalSlots","capital","rescue","rewrite"];
  await mkdir(directory,{recursive:true});
  await sheet("C-v04R2-art-full",catalog,6);
  await sheet("C-v04R2-art-detail",sample.map(k=>catalog.find(a=>a.id===k)),4);
  const report={cards:cards.length,talents:talents.length,missing:catalog.filter(x=>!x.mapped).map(x=>x.id),
    silhouettes:new Set(catalog.map(x=>x.silhouette)).size,designs:new Set(catalog.map(x=>x.svg)).size,
    atlas:cards.filter(x=>x.atlas).map(x=>x.id)};
  console.log(report);
  await writeFile(join(directory,"C-v04R2-art-map.json"),JSON.stringify({report,catalog:catalog.map(({svg,...a})=>a)},null,2));
}finally{await server.close();}
