import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";

const dist = resolve(process.argv[2] ?? "dist");
const pages = ["ai.html","index.html"];
for (const page of pages) assert.ok(statSync(resolve(dist,page)).size > 0, page);
assert.deepEqual(readdirSync(dist).filter(p=>p.endsWith(".html")).sort(),pages);
for (const path of ["assets/cavern-qa","assets/garden-qa","assets/castle-boss-qa","assets/experimental-roles","audio/sfx/castle-midnight-bell.mp3"])
  assert.equal(existsSync(resolve(dist,path)),false,path);
const scripts = readdirSync(resolve(dist,"assets")).filter(n=>n.endsWith(".js")).map(n=>resolve(dist,"assets",n));
const program=ts.createProgram(scripts,{allowJs:true,noEmit:true,noLib:true,target:ts.ScriptTarget.ESNext,module:ts.ModuleKind.ESNext,moduleResolution:ts.ModuleResolutionKind.Bundler});
const checker=program.getTypeChecker();
function literal(node, seen=new Set()){
  if(!node)return;
  if(ts.isStringLiteralLike(node))return node.text;
  if(ts.isParenthesizedExpression(node))return literal(node.expression,seen);
  if(!ts.isIdentifier(node))return;
  let symbol=checker.getSymbolAtLocation(node);
  if(symbol?.flags&ts.SymbolFlags.Alias)symbol=checker.getAliasedSymbol(symbol);
  const decl=symbol?.valueDeclaration;
  if(!decl||seen.has(decl)||!ts.isVariableDeclaration(decl)||!(decl.parent.flags&ts.NodeFlags.Const))return;
  seen.add(decl);
  return literal(decl.initializer,seen);
}
const databases=[];
let ai=false;
for(const path of scripts){
  const bytes=readFileSync(path,"utf8");
  assert.ok(!bytes.includes("starfall-survivor"),"legacy GPT database in "+path);
  assert.ok(!bytes.includes("rogue-survivor-ai-lab:v1"),"legacy shared lab history in "+path);
  ai||=bytes.includes("roguelab-release-ai-lab:v1");
  if(!bytes.includes("indexedDB"))continue;
  const file=program.getSourceFile(path);
  assert.ok(file,path);
  function walk(node){
    if(ts.isCallExpression(node)&&ts.isPropertyAccessExpression(node.expression)&&node.expression.name.text==="open"&&
       node.expression.expression.getText(file).split(".").at(-1)==="indexedDB"){
      const name=literal(node.arguments[0]);
      assert.equal(name,"roguelab-starfall","wrong or unresolved database in "+path);
      assert.equal(node.arguments[1]?.getText(file),"1","unexpected database schema in "+path);
      databases.push(name);
    }
    ts.forEachChild(node,walk);
  }
  walk(file);
}
assert.deepEqual(databases,["roguelab-starfall"]);
assert.ok(ai,"separate RogueLab history missing");
console.log("Pages storage fence verified: same released game DB, separate AI history, no private QA output.");
