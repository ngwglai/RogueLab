"""Alpha-safe artwork export, render infrastructure only. Usage: python script master.png output.webp"""
from hashlib import sha256
from pathlib import Path
from PIL import Image
import json,sys
src,out=map(Path,sys.argv[1:])
source=Image.open(src).convert("RGBA")
assert source.width==source.height and source.width>256
A=source.getchannel("A")
core=A.point(lambda a: 255 if a>=128 else 0).getbbox()
assert core and min(core[0],core[1],source.width-core[2],source.height-core[3])>0
# The untrimmed design master and anatomical coordinates are preserved. Remove
# the low-alpha canvas haze without changing shape or any alpha >= 16.
source.putalpha(A.point(lambda a: a if a>=16 else 0))
sprite=source.resize((256,256),Image.Resampling.LANCZOS)
sprite.save(out,format="WEBP",lossless=True,method=6,exact=True)
decoded=Image.open(out).convert("RGBA")
assert decoded.tobytes()==sprite.tobytes()
assert decoded.getchannel("A").getpixel((0,0))==0
print(json.dumps({"input_sha256":sha256(src.read_bytes()).hexdigest(),"output_sha256":sha256(out.read_bytes()).hexdigest(),
   "master_dimensions":source.size,"output_dimensions":decoded.size,"master_alpha128_bbox":core,"output_alpha128_bbox":decoded.getchannel("A").point(lambda a:255 if a>=128 else 0).getbbox()},indent=2))
