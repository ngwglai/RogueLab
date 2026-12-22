"""Derive common transparent landmark body without inventing collision."""
import sys,hashlib,json
from pathlib import Path
from PIL import Image
import numpy as np
p,d=map(Path,sys.argv[1:3])
groundCenter=[float(a) for a in sys.argv[3:5]]
footprintDiameter=float(sys.argv[5])
im=Image.open(p).convert("RGBA")
A=im.getchannel("A")
box=A.point(lambda v:255 if v>=128 else 0).getbbox()
assert box
im.putalpha(A.point(lambda a:a if a>=16 else 0))
pad=18; extent=512
u=min((extent-2*pad)/(box[2]-box[0]),(extent-2*pad)/(box[3]-box[1]))
crop=im.crop((max(0,box[0]-2),max(0,box[1]-2),min(im.width,box[2]+2),min(im.height,box[3]+2)))
scale_w,scale_h=round(crop.width*u),round(crop.height*u)
out=Image.new("RGBA",(extent,extent))
off_x,off_y=(extent-scale_w)//2,(extent-scale_h)//2
out.paste(crop.resize((scale_w,scale_h),Image.Resampling.LANCZOS),(off_x,off_y))
out.save(d,"WEBP",lossless=True,exact=True,method=6)
assert np.array_equal(np.asarray(out),np.asarray(Image.open(d).convert("RGBA")))
scaledGround=[off_x+(groundCenter[0]-max(0,box[0]-2))*scale_w/crop.width,
  off_y+(groundCenter[1]-max(0,box[1]-2))*scale_h/crop.height]
print(json.dumps({"source_sha256":hashlib.sha256(p.read_bytes()).hexdigest(),"payload_sha256":hashlib.sha256(d.read_bytes()).hexdigest(),
 "dimensions":[extent,extent],"alpha128_box":out.getchannel("A").point(lambda v:255 if v>=128 else 0).getbbox(),
 "approxGroundCenterAtlas":[round(x,3) for x in scaledGround],"visualFootprintReferenceDiameterPx":round(footprintDiameter*u,3),
 "rawArtistSurveyCenter":groundCenter,"rawArtistSurveyDiameter":footprintDiameter,"collisionSource":"CHAPTER_TERRAIN_04 center and radius only",
 "notes":"Anchors are artistic visual estimates, not geometry proof. Preserve circles and runtime opacity independently of asset."},indent=2))
