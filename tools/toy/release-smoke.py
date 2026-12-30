"""Actual compact release UI, same-origin hostile-to-migration fixture; mock Toy only."""
import asyncio,hashlib,http.server,json,os,threading,functools
from pathlib import Path
from playwright.async_api import async_playwright
root=Path("dist-toy-release").resolve();out=Path("../release-evidence");out.mkdir(exist_ok=True)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*_):pass
    def do_GET(self):
        if self.path in ("/seed","/host"):
            html='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">'
            if self.path=="/host":html+='<style>*{margin:0}iframe{border:0;width:100vw;height:100dvh}</style><iframe src="/toy/official/index.html" allow="autoplay; fullscreen"></iframe>'
            b=html.encode();self.send_response(200);self.send_header("Content-Type","text/html");self.end_headers();self.wfile.write(b);return
        if not self.path.startswith("/toy/official/"):self.send_error(404);return
        self.path=self.path.removeprefix("/toy/official");super().do_GET()
s=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(H,directory=str(root)));threading.Thread(target=s.serve_forever,daemon=True).start()
origin="http://127.0.0.1:%d"%s.server_port
uid="test-release-existing-preview";h=hashlib.sha256(uid.encode()).hexdigest()
previewDB="starfall-toy-114-"+h+"-campaign";releaseDB="starfall-toy-114-earned-"+h+"-campaign"
async def main():
    calls=[];errors=[];bad=[];requests=[];cloud={"roguelab_v114_slot":"preview-only must not read"}
    async def bridge(_,r):
        calls.append(r)
        if r['op']=="get":return {k:cloud[k] for k in r['keys'] if k in cloud}
        if r['op']=="set":cloud.update(r['items'])
        if r['op']=="rank":return []
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path=os.getenv("TOY_CHROMIUM") or None,args=["--no-sandbox","--disable-dev-shm-usage","--enable-unsafe-swiftshader","--use-gl=angle","--use-angle=swiftshader"])
        c=await b.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True,device_scale_factor=1)
        await c.expose_binding("__host",bridge)
        await c.add_init_script("""(()=>{
            const Original=window.Audio;window.__voices=[];window.Audio=new Proxy(Original,{construct(t,a){const x=Reflect.construct(t,a);window.__voices.push(x);return x}});
            window.toy={getUserProfile:async()=>({toyOpenId:%s}),getCloudStorage:keys=>__host({op:'get',keys}),setCloudStorage:items=>__host({op:'set',items}),
            submitScore:q=>__host({op:'score',q}),getRankList:q=>__host({op:'rank',q}),getContainerState:async()=>({safeArea:{top:2,right:3,bottom:2,left:3}}),onContainerChange:()=>()=>{}};
        })()"""%json.dumps(uid))
        pg=await c.new_page();pg.on("pageerror",lambda e:errors.append(str(e)));pg.on("response",lambda r:bad.append((r.status,r.url)) if r.status>=400 else None);pg.on("request",lambda r:requests.append(r.url))
        await pg.goto(origin+"/seed")
        await pg.evaluate("""async ({db,prefix})=>{
          localStorage.setItem(prefix+'rank-best','16777215');localStorage.setItem(prefix+'library-preview','["preview-marker"]');
          localStorage.setItem("rl14-score:chapters-04-v1",JSON.stringify({enabled:false,mode:"off"}));
          localStorage.setItem("roguelab:audio13",JSON.stringify({master:0}));
          await new Promise((ok,fail)=>{const r=indexedDB.open(db,1);r.onupgradeneeded=()=>r.result.createObjectStore("chapters");r.onerror=fail;r.onsuccess=()=>{const d=r.result,t=d.transaction("chapters","readwrite");t.objectStore("chapters").put({previewOnly:true},"campaign");t.oncomplete=()=>{d.close();ok()};t.onerror=fail;};});
        }""",{"db":previewDB,"prefix":"starfall-toy-114-"+h+"-"})
        await pg.goto(origin+"/host");f=pg.frame_locator("iframe")
        btn=lambda n:f.get_by_role("button",name=n,exact=True)
        await btn("云档与榜单").wait_for(timeout=60000)
        # Navigation mounts before the async Phaser/IndexedDB opening is complete.
        # Wait for the real talent balance, not merely a default-enabled native button.
        await f.locator("#chapter-talents li[data-node]").first.wait_for(state="attached",timeout=60000)
        await f.locator("#chapter-map-forest:not(:disabled)").wait_for(state="attached",timeout=30000)
        assert not await f.locator("#chapter-continue").is_enabled()
        assert len([r for r in calls if r["op"]=="get" and r["keys"]==["roguelab_v114_earned"]])>=1
        assert not any("roguelab_v114_slot" in r.get("keys",[]) for r in calls)
        fr=next(x for x in pg.frames if "/toy/official/" in x.url)
        dbs=await fr.evaluate("async()=> (await indexedDB.databases()).map(x=>x.name)")
        assert previewDB in dbs and releaseDB in dbs,dbs
        assert await f.locator("#chapter-music-enabled").count()==0
        assert await f.locator("#chapter-score-library").count()==0
        assert await f.locator("#chapter-music-volume").count()==1
        await btn("星轨天赋").tap();bal=await f.locator("#chapter-talent-balance").inner_text();allzero=await f.locator("#chapter-talents li[data-node]").evaluate_all("a=>a.map(b=>({state:b.dataset.state,invested:b.dataset.invested}))")
        assert allzero and all(r["state"] in ("unfunded","locked") and r["invested"]=="false" for r in allzero),(bal,allzero[:4])
        await pg.screenshot(path=str(out/"talents-locked.png"))
        await btn("返回").tap();await btn("开始冒险").tap()
        maps={m:await f.locator("#chapter-map-"+m).is_enabled() for m in ["forest","cavern","garden","castle"]}
        assert maps=={"forest":True,"cavern":False,"garden":False,"castle":False},maps
        await f.locator("#chapter-endless").tap();assert not await f.locator("#chapter-map-forest").is_enabled();await f.locator("#chapter-standard").tap()
        await pg.screenshot(path=str(out/"maps-locked.png"));await pg.wait_for_timeout(1000)
        async def score():
            return await fr.evaluate("""()=>__voices.map(a=>({src:a.currentSrc,time:a.currentTime,ready:a.readyState,paused:a.paused,error:a.error?.message})).filter(a=>a.src.includes('/ost/'))""")
        m=await score();assert any(x["ready"]>=2 and x["time"]>0 and not x["paused"] and ".m4a?" in x["src"] for x in m),m
        print("maps/talents/old-preview isolation and default original audio verified",flush=True)
        await btn("选择角色").tap();await f.locator("#chapter-start").tap();await f.locator("#chapter-play:not([hidden])").wait_for(timeout=60000)
        # Earned players without the opening-card talent may start directly.
        await pg.wait_for_timeout(1200)
        pick=f.locator("#chapter-draw-pick-0:visible")
        if await pick.count():await pick.first.tap(timeout=10000)
        await f.locator("#chapter-joy").wait_for(timeout=30000)
        await pg.wait_for_timeout(1600);a=await score()
        assert any("/ost/7." in x["src"] and x["time"]>0 and x["ready"]>=2 and not x["paused"] for x in a),a
        assert any("/sfx/" in u and ".m4a" in u for u in requests)
        assert not bad,bad[:5];assert not errors,errors[:5]
        await pg.screenshot(path=str(out/"first-wave.png"))
        ev={"maps":maps,"forest_endless_locked":True,"zero_talents":len(allzero),"balance":bal,"preview_db_isolated":True,"release_cloud_key_only":True,"music_switch_present":False,"library_switch_present":False,"volume_retained":True,"menu_audio":m,"battle_audio":a,"sfx_requests":len([u for u in requests if "/sfx/" in u]),"http_errors":bad,"js_errors":errors}
        (out/"release-smoke.json").write_text(json.dumps(ev,ensure_ascii=False,indent=2));print(json.dumps(ev,ensure_ascii=False),flush=True)
        await b.close()
try:asyncio.run(main())
finally:s.shutdown()
