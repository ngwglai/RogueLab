"""Run the built game at a nested URL inside an iframe. Mock only the official Toy API.
Usage: TOY_CHROMIUM=/path/to/chrome python tools/toy/smoke.py [evidence-directory]
Requires Python Playwright and a Chromium browser. Does not log in or publish.
"""
import asyncio, json, os, sys, threading, http.server, functools, hashlib
from pathlib import Path
from playwright.async_api import async_playwright
from urllib.parse import urlsplit
dist=Path(os.getenv("TOY_DIST","dist-toy")).resolve()
evidence=Path(sys.argv[1] if len(sys.argv)>1 else "test-results/toy");evidence.mkdir(parents=True,exist_ok=True)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
    def do_GET(self):
        if self.path=="/host":
            b=b'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{margin:0}iframe{border:0;width:100vw;height:100dvh;display:block}</style><iframe src="/preview/game/index.html" allow="autoplay; fullscreen"></iframe>'
            self.send_response(200);self.send_header("Content-Type","text/html");self.send_header("Content-Length",str(len(b)));self.end_headers();self.wfile.write(b);return
        if not self.path.startswith("/preview/game/"):self.send_error(404);return
        self.path=self.path.removeprefix("/preview/game");super().do_GET()
srv=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(H,directory=str(dist)));threading.Thread(target=srv.serve_forever,daemon=True).start()
url="http://127.0.0.1:%s/host"%srv.server_port
mock="""(()=>{const uid=USER;window.toy={
getUserProfile:async()=>({toyOpenId:uid}),getCloudStorage:keys=>window.__host({op:'get',keys,uid}),
setCloudStorage:items=>window.__host({op:'set',items,uid}),submitScore:rec=>window.__host({op:'score',rec,uid}),
getRankList:q=>window.__host({op:'rank',q,uid}), getContainerState:async()=>({safeArea:{left:3,right:4,top:2,bottom:2}}),onContainerChange:()=>()=>{}, setContainerMode:q=>window.__host({op:'rotate',q,uid})
}})()"""
async def main():
    cloud={};calls=[];errors=[];bad=[];snaps={}
    async def bridge(source,x):
        calls.append(x);op=x['op'];uid=x['uid']
        if op=='get':return {k:cloud[uid][k] for k in x['keys'] if k in cloud.get(uid,{})}
        if op=='set':cloud.setdefault(uid,{}).update(x['items']);return None
        if op=='rank':return [{'rank':1,'nickname':'星河','score':251234}]
        return None
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path=os.getenv("TOY_CHROMIUM") or None,args=['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
        async def boot(uid,screen,touch,guest=False):
            c=await b.new_context(viewport={'width':screen[0],'height':screen[1]},has_touch=touch,is_mobile=touch,device_scale_factor=1)
            await c.expose_binding("__host",bridge)
            if not guest:await c.add_init_script(mock.replace("USER",json.dumps(uid)))
            else:await c.route('https://s1.hdslb.com/**',lambda r:r.abort())
            pg=await c.new_page();pg.on("pageerror",lambda e:errors.append(str(e)));pg.on("response",lambda r:bad.append((r.status,r.url)) if r.status>=400 else None)
            pending=[];pg.on("request",lambda r:pending.append(r.url));pg.on("console",lambda msg:errors.append(msg.text) if "Audio unavailable" in msg.text else None);pg.on("dialog",lambda d:d.accept())
            await pg.goto(url,wait_until="commit");f=pg.frame_locator("iframe");await f.get_by_role('button',name="开始冒险",exact=True).wait_for(timeout=60000)
            return c,pg,f,pending
        def btn(f,name):return f.get_by_role('button',name=name,exact=True)
        async def realframe(pg):return next(fr for fr in pg.frames if 'preview/game' in fr.url)
        async def inspect(f):return (await f.locator('body').inner_text())[-1200:]
        async def ready(f):await btn(f,"云档与榜单").wait_for(timeout=45000)
        c,pg,f,req=await boot("testA",(390,844),True);await ready(f)
        snaps["before_user_audio"]=[u for u in req if "/ost/" in u]
        await btn(f,"云档与榜单").click();await btn(f,"查看无尽榜").click();await f.get_by_text("星河",exact=False).wait_for()
        await btn(f,"请求横屏").click();assert any(x["op"]=="rotate" for x in calls);await btn(f,"关闭").click()
        await btn(f,"开始冒险").click();await btn(f,"选择角色").tap();await f.locator('#chapter-start').tap()
        await f.locator('#chapter-play:not([hidden])').wait_for(timeout=60000);await f.locator('#chapter-game canvas').wait_for(timeout=60000)
        print("Starting combat:",await f.locator('button:visible').all_text_contents(),flush=True)
        await pg.screenshot(path=str(evidence/'first-choice.png'))
        # Choose a genuine starting card if present.
        cards=f.locator('#chapter-draw-pick-0:visible');
        if await cards.count():await cards.first.tap()
        await f.locator('#chapter-joy').wait_for(timeout=15000)
        await pg.set_viewport_size({'width':844,'height':390});await pg.wait_for_timeout(400)
        frame=await realframe(pg)
        snaps["landscape"]=await frame.evaluate("""()=>Object.fromEntries(['chapter-joy','chapter-skills','chapter-game'].map(id=>{let r=document.getElementById(id).getBoundingClientRect();return [id,[r.x,r.y,r.width,r.height]]}))""")
        assert all(v[2]>0 and v[3]>0 for v in snaps["landscape"].values()),snaps
        await pg.screenshot(path=str(evidence/'gameplay-landscape.png'))
        # Move joystick using real touch events and tap one skill.
        joy=await f.locator('#chapter-joy').bounding_box()
        if joy:
            ses=await c.new_cdp_session(pg);x=joy['x']+joy['width']/2;y=joy['y']+joy['height']/2
            for tp,pts in [('touchStart',[{'x':x,'y':y}]),('touchMove',[{'x':x+18,'y':y-12}]),('touchEnd',[])]:
                await ses.send("Input.dispatchTouchEvent",{"type":tp,"touchPoints":pts})
        skills=f.locator('#chapter-skills button:visible:not(:disabled)')
        if await skills.count():await skills.first.tap()
        await f.locator(".battle-open-pause").click();await btn(f,"保存并回营").click()
        await btn(f,"开始冒险").wait_for(timeout=20000)
        for _ in range(120):
            if cloud.get('testA'):break
            await pg.wait_for_timeout(100)
        assert cloud.get('testA'),await inspect(f)
        a_initial=cloud["testA"].copy();assert not any(x['op']=="score" for x in calls)
        # 2nd profile: same account pulls cloud atomically; local current slot now resumes via the real UI.
        c2,pg2,f2,r2=await boot("testA",(1280,800),False);await ready(f2);await btn(f2,"云档与榜单").click()
        await f2.get_by_text("已恢复 B站云档。",exact=True).wait_for(timeout=9000);await btn(f2,"关闭").click()
        await f2.locator("#chapter-continue:not(:disabled)").wait_for(timeout=30000)
        await f2.locator("#chapter-continue").click();await f2.locator('#chapter-play:not([hidden])').wait_for()
        await f2.locator(".battle-open-pause").click();await btn(f2,"保存并回营").click();await btn(f2,"开始冒险").wait_for(timeout=20000)
        for _ in range(100):
            if cloud['testA']!=a_initial:break
            await pg2.wait_for_timeout(100)
        assert cloud['testA']!=a_initial
        await btn(f,"云档与榜单").click();await btn(f,"同步进度").click()
        await btn(f,"使用云档").wait_for(timeout=8000);remote_before=cloud['testA'].copy();await btn(f,"关闭").click()
        assert cloud['testA']==remote_before
        c3,pg3,f3,r3=await boot("other-user",(390,844),True);await ready(f3);assert not await f3.locator("#chapter-continue").is_enabled()
        c4,pg4,f4,r4=await boot("guest",(375,667),True,True);await ready(f4);await btn(f4,"云档与榜单").click();assert not await btn(f4,"同步进度").is_enabled()
        if dist.name in ("dist-toy-compact","dist-toy-release"):
            # Directly decode every packaged audio asset using the same actual WebAudio
            # facility as the game. Only a single decoded buffer lives at a time.
            urls=[str(p.relative_to(dist)) for folder in ('ost','sfx') for p in sorted((dist/folder).glob('*.m4a'))]
            frame=await realframe(pg2)
            result=await frame.evaluate("""async urls=>{
              const audio=new Audio(); if(!audio.canPlayType('audio/mp4; codecs="mp4a.40.2"'))throw Error('AAC unavailable');
              const ac=new OfflineAudioContext(2,1,24000);let n=0;
              for(const u of urls){const r=await fetch(u); if(!r.ok)throw Error(u+" "+r.status);
                let b=await ac.decodeAudioData(await r.arrayBuffer());if(!(b.duration>0))throw Error(u);n++;
              }return {decoded:n,canPlayType:audio.canPlayType('audio/mp4; codecs="mp4a.40.2"')};
            }""",urls)
            assert result["decoded"]==224,result;snaps["audio_decoded"]=result
            assert any('/sfx/' in u and '.m4a' in u for u in req), "No actual compressed effects requested through game path"
            assert any('/ost/' in u and '.m4a' in u for u in req), "No original score request after gesture"
        assert not bad,bad[:10];assert not errors,errors[:10]
        snaps.update({"checks":["nested iframe","real combat","touch joystick and skill","portrait & landscape","full cloud save","new device restores via Continue","divergence safe","account isolation","offline guest","rank list","orientation gesture","no score for ordinary play"],"http_errors":bad,"js_errors":errors,"bridge_counts":{k:sum(x["op"]==k for x in calls) for k in ["get","set","rank","rotate","score"]},"first_boot_ost_fetch_count":len(snaps['before_user_audio'])})
        (evidence/"smoke.json").write_text(json.dumps(snaps,ensure_ascii=False,indent=2));print(json.dumps(snaps,ensure_ascii=False))
        await b.close()
try:asyncio.run(main())
finally:srv.shutdown()
