import {createHash} from "node:crypto";
import {readdir,readFile,rename} from "node:fs/promises";
import {resolve,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {execFileSync} from "node:child_process";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"../..");process.chdir(root);
process.env.ROGUELAB_PAGES="1";process.env.VITE_ROGUELAB_TOY="1";
const {build}=await import("vite");
const compact=process.argv.includes("--compact"),release=process.argv.includes("--release"),derivatives=resolve(process.env.ROGUELAB_TOY_DERIVATIVES??".toy-compact-assets");
if(release&&!compact)throw Error("Official Toy release requires compact assets.");
const output=release?"dist-toy-release":compact?"dist-toy-compact":"dist-toy";
// A normal caller can build from a clean checkout; reuse is explicit, validated by Vite.
if(compact&&!process.argv.includes("--reuse-derived")){
  execFileSync(process.execPath,["tools/toy/build.mjs"],{stdio:"inherit"});
  execFileSync(process.env.PYTHON||"python3",["tools/toy/compact.py","dist-toy",derivatives,"--music-kbps",process.env.ROGUELAB_TOY_MUSIC_KBPS||"48"],{stdio:"inherit",env:{...process.env,OPENBLAS_NUM_THREADS:"1",OMP_NUM_THREADS:"1"}});
}
process.env.VITE_ROGUELAB_TOY_RELEASE=release?"1":"0";
process.env.VITE_PROGRESS_MODE=release?"release":"preview";
if(compact){process.env.VITE_ROGUELAB_TOY_COMPACT="1";process.env.ROGUELAB_TOY_COMPACT_MANIFEST=resolve(derivatives,"manifest.json");}
await build({mode:"chapter-complete",plugins:[{name:"toy-shell",transformIndexHtml:{order:"pre",handler(html){
  if(!html.includes("./src/expeditionMain.ts"))throw Error("Chapter entry has changed; review the Toy target.");
  return html.replace("./src/expeditionMain.ts","./src/toy/entry.ts").replace("initial-scale=1","initial-scale=1,viewport-fit=cover").replace(/<a[^>]*href="\.\.\/legacy\.html"[^>]*>[^<]*<\/a>/,"");
}}}],build:{outDir:output,emptyOutDir:true}});
await rename(output+"/expedition.html",output+"/index.html");
async function stamp(dir){for(const item of await readdir(dir,{withFileTypes:true})){const path=dir+"/"+item.name;if(item.isDirectory()){await stamp(path);continue;}if(!/\.(?:mp3|wav)$/.test(path))continue;const id=createHash("sha256").update(await readFile(path)).digest("hex").slice(0,16);await rename(path,path.replace(/(\.[^./]+)$/,"."+id+"$1"));}}
if(!compact){await stamp(output+"/ost");await stamp(output+"/sfx");}
const html=await readFile(output+"/index.html","utf8");if(Buffer.byteLength(html)>1024*1024||!html.includes('type="module"'))throw Error("Invalid Toy entry");
execFileSync(process.env.PYTHON||"python3",["tools/toy/pack.py",...(compact?["--compact"]:[]),...(release?["--release"]:[])],{stdio:"inherit"});
