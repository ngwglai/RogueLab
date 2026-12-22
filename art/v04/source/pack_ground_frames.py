"""Packs actual authored sprites into one lossless 256px-frame strip at measured foot alignment.
Input json: {"role":"...","scale":0.19,"frames":[{"pose":"idle","path":"...","shoe":[482,1202]}]}
Shoe is an artist-marked support vertex in original pixel coordinates, not alpha-bounds center.
"""
from hashlib import sha256
from pathlib import Path
from PIL import Image
import json,sys
cfg,out=map(Path,sys.argv[1:])
m=json.loads(cfg.read_text())
s=m["scale"]
assert 0<s<.9
w,h=m.get("width",384),256
pivot=(w//2,242)
outim=Image.new("RGBA", (w*len(m["frames"]),h))
receipt={"role":m["role"],"pivot_px":pivot,"frameSize":[w,h],"scale":s,"frames":[]}
for i,f in enumerate(m["frames"]):
 p=Path(f["path"]); src=Image.open(p).convert("RGBA")
 a=src.getchannel("A")
 original_box=a.point(lambda a:255 if a>=128 else 0).getbbox()
 assert original_box is not None
 sx,sy=f["shoe"]
 x,y=f.get("root",f["shoe"])
 assert 0<x<src.width and 0<y<src.height
 assert max(a.crop((sx-3,sy-5,sx+4,sy+2)).getdata())>=128,(f["pose"],x,y)
 src.putalpha(a.point(lambda a:a if a>=16 else 0))
 tile=src.transform((w,h),Image.Transform.AFFINE,(1/s,0,x-pivot[0]/s,0,1/s,y-pivot[1]/s),Image.Resampling.BICUBIC)
 A=tile.getchannel("A").point(lambda a:255 if a>=128 else 0)
 b=A.getbbox()
 assert b and all(k>=2 for k in b[:2]) and b[2]<=w-2 and b[3]<=h-2,(f["pose"],b)
 outim.paste(tile,(w*i,0))
 receipt["frames"].append({"name":f["pose"],"index":i,"source_sha256":sha256(p.read_bytes()).hexdigest(),"source_support_px":[sx,sy],"source_root_px":[x,y],"source_alpha128_bbox":original_box,"frame_alpha128_bbox":b})
outim.save(out,"WEBP",lossless=True,exact=True,method=6)
assert Image.open(out).convert("RGBA").tobytes()==outim.tobytes()
receipt["atlas_sha256"]=sha256(out.read_bytes()).hexdigest()
print(json.dumps(receipt,indent=2))
