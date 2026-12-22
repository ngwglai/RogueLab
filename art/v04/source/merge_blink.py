"""Two locally registered eye patches; original non-eye artwork remains bit-exact."""
from PIL import Image
from pathlib import Path
import sys, math
role,base,donor,dst=sys.argv[1:]
# Coord in 200px alignment display, full source then lifted by fixed scale.
data={
 "ranger":((560,265),[(68,66,64,73,35,25),(142,60,144,68,17,23)]),
 "warrior":((525,210),[(120,63,112,74,34,25),(190,61,191,73,13,23)]),
 "forest-luna":((530,290),[(114,42,108,50,34,22),(178,28,181,36,13,22)]),
 "forest-meilu":((535,230),[(96,84,87,94,34,25),(162,74,161,85,16,24)]),
 "forest-feiye":((560,244),[(67,90,64,99,35,23),(136,83,136,91,16,22)]),
}
anchor,eyes=data[role]; orig=Image.open(base).convert("RGBA"); closed=Image.open(donor).convert("RGBA")
assert orig.size==closed.size==(1254,1254)
final=orig.copy()
for x,y,sx,sy,rx,ry in eyes:
 sc=1.45
 cx,cy=round(anchor[0]+x*sc),round(anchor[1]+y*sc)
 ux,uy=round((sx-x)*sc),round((sy-y)*sc)
 rw,rh=round(rx*sc),round(ry*sc)
 box=(cx-rw,cy-rh,cx+rw+1,cy+rh+1)
 a=orig.crop(box); b=closed.crop((box[0]+ux,box[1]+uy,box[2]+ux,box[3]+uy))
 mask=Image.new("L",a.size); pp=mask.load(); aa=a.getchannel("A").load(); bb=b.getchannel("A").load()
 for j in range(a.height):
  for i in range(a.width):
   d=math.hypot((i-rw)/rw,(j-rh)/rh)
   t=max(0,min(1,(1-d)/.22))
   pp[i,j]=round(255*t*t*(3-2*t)) if min(aa[i,j],bb[i,j])>=248 else 0
 mixed=Image.composite(b,a,mask)
 # Registration can edit only RGB under the unchanged original silhouette.
 mixed.putalpha(a.getchannel("A"))
 final.paste(mixed,box[:2])
assert final.getchannel("A").tobytes()==orig.getchannel("A").tobytes()
final.save(dst)
