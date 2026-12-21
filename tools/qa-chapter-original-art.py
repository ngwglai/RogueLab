#!/usr/bin/env python3
"""Check actual private and ordinary Vite output, including real Pillow WebP decode."""
import base64
import hashlib
import io
import json
import re
import sys
from pathlib import Path
from PIL import Image

private,ordinary,before,result=[Path(x) for x in sys.argv[1:]]
assert not result.exists()
root=Path(__file__).resolve().parent.parent
src=(root/"src/data/chapterOriginalArt.ts").read_text()
entries=re.findall(r'"([a-z/]+\.webp)": \{bytes:(\d+),sha256:"([a-f0-9]{64})",ordinarySha256:"([a-f0-9]{64})"\}',src)
expected=["assets/"+row[0] for row in entries]
assert len(expected)==3
def files(target):return {f.relative_to(target).as_posix():f for f in target.rglob("*") if f.is_file()}
def sha(f):return hashlib.sha256(f.read_bytes()).hexdigest()
def b64(hex_digest):return base64.b64encode(bytes.fromhex(hex_digest))
current,baseline,normal=map(files,(private,before,ordinary))
assert [p for p in current if p.endswith(".html")]==["chapters-qa.html"]
assert sorted(p for p in normal if p.endswith(".html"))==["ai.html","index.html"]
assert not any(p.startswith("audio/loops/") or "sample-danger-warning" in p for p in normal)
assert not any(p.endswith((".wav",".flac",".m4a",".zip",".bundle",".map",".py","-sw.js")) for p in current)
private_main=[f for k,f in current.items() if re.fullmatch(r"assets/chaptersQa-.+\.js",k)]
assert len(private_main)==1
main=private_main[0].read_bytes()
media=lambda n:n.endswith((".webp",".svg",".png",".jpg",".ogg",".mp3"))
assert {p for p in current if media(p)}=={p for p in baseline if media(p)}
changed=[p for p in current if media(p) and sha(current[p])!=sha(baseline[p])]
assert sorted(changed)==sorted(expected),changed
photos={}
for path,n,want,old in entries:
    p="assets/"+path
    assert sha(current[p])==want and current[p].stat().st_size==int(n)
    assert sha(normal[p])==old and sha(baseline[p])==old and sha(root/"public"/p)==old
    assert b64(want) in main and b64(old) not in main,p
    with Image.open(io.BytesIO(current[p].read_bytes())) as im:
        im.load()
        assert im.size==(128,128) and im.format=="WEBP" and im.mode=="RGBA"
        bound=im.getbbox();centre=im.getpixel((64,64))[-1]
        assert 0<bound[0]<bound[2]<128 and 0<bound[1]<bound[3]<128
        if "/effects/" in p:assert centre==0
        photos[p]={"privateSHA":want,"ordinarySHA":old,"bytes":int(n),
            "realDimensions":list(im.size),"alphaBounds":bound,"centreAlpha":centre}
for stable in ("assets/effects/drone.webp","assets/v1.9.0/effects/spirit.webp"):
    assert sha(current[stable])==sha(baseline[stable])==sha(normal[stable])
assert sorted(p for p in current if p.startswith("audio/"))==sorted(p for p in baseline if p.startswith("audio/"))
report={"privateEntrypoint":"chapters-qa.html","defaultEntrypoints":["index.html","ai.html"],
        "assetsChangedAgainstAudioCheckpoint":sorted(changed),"totalPrivateFiles":len(current),
        "privateAssetRecords":photos,"realDecodedAlpha":True,"dangerOrProjectileArtworkModified":False,
        "userOrBrowserVerified":False,"staticBuildEntries":{k:sha(v) for k,v in current.items()
        if k.endswith(".html") or k.endswith(".js")}}
result.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n")
print(json.dumps(report,ensure_ascii=False))
