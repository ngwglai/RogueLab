"""Offline only: screen-space compositing probe for the approved Liv A and novel leg slices."""
from PIL import Image,ImageDraw
from pathlib import Path
import math,sys
master,parts,boots,target=map(Path,sys.argv[1:])
body=Image.open(master).convert('RGBA')
sheet=Image.open(parts).convert("RGBA")
foot_sheet=Image.open(boots).convert("RGBA")
mask=Image.new('L',body.size,255)
# Retain upper shorts overlap, hand, and every bow pixel; discard baked limbs only.
cuts=ImageDraw.Draw(mask)
cuts.polygon([(467,829),(517,824),(558,838),(606,835),(629,850),(590,946),
 (491,984),(399,1151),(299,1162),(272,1012),(362,886),(433,864)],fill=0)
cuts.polygon([(609,843),(651,822),(710,815),(751,826),(766,893),(768,958),
 (802,1024),(804,1060),(877,1084),(941,1148),(951,1240),(687,1245),
 (649,1180),(629,1053),(637,965)],fill=0)
import PIL.ImageChops
body.putalpha(PIL.ImageChops.multiply(body.getchannel('A'),mask))
# Per-piece independently inspected endpoints (sheet coordinates): hip-to-knee / knee-to-ankle.
assets=[
 (sheet,(115,42,502,604),(305,135),(346,511)),
 (foot_sheet,(145,45,405,599),(285,126),(266,521)),
 (foot_sheet,(625,220,1010,648),(750,345),(927,345)),
 (sheet,(1105,41,1477,597),(1285,152),(1193,503)),
 (foot_sheet,(1188,45,1445,600),(1320,126),(1306,522)),
 (foot_sheet,(1650,227,2050,645),(1782,350),(1955,350)),
]
def part(index,a,b):
 atlas,box,p,q=assets[index]; sr=atlas.crop(box);x,y=p[0]-box[0],p[1]-box[1]
 dx,dy=b[0]-a[0],b[1]-a[1]
 ang=math.atan2(dy,dx)-math.atan2(q[1]-p[1],q[0]-p[0])
 scale=math.hypot(dx,dy)/math.hypot(q[0]-p[0],q[1]-p[1])
 u,v=math.cos(ang)/scale,math.sin(ang)/scale
 aa,bb=a
 return sr.transform(body.size,Image.Transform.AFFINE,(u,v,x-u*aa-v*bb,-v,u,y+v*aa-u*bb),Image.Resampling.BICUBIC)
def knee(h,f,a,b,sign):
 dx,dy=f[0]-h[0],f[1]-h[1]
 d=math.hypot(dx,dy)
 assert abs(a-b)<d<a+b,(h,f,d)
 along=(a*a-b*b+d*d)/(2*d); across=sign*math.sqrt(a*a-along*along)
 return (h[0]+(along*dx-across*dy)/d,h[1]+(along*dy+across*dx)/d)
def wave(t): return (1-math.cos(math.pi*t))/2
atlas=target.suffix==".webp"
count=16 if atlas else 8
strip=Image.new("RGBA",(1536,1024) if atlas else (count*190,190))
for i in range(count):
 # A planted ankle covers 290 master pixels during 58% of the stride.
 # Distance-driven phase: support world position = travelled + local support.
 stride=290/.58
 travelled=i*stride/count
 cy=(travelled/stride)%1
 canvas=Image.new('RGBA',body.size)
 for j,h in ((1,(530,843)),(0,(668,837))):
  t=(cy+j*.5)%1
  if t<.58: x=746-290*t/.58;y=1077
  else:
   u=(t-.58)/.42;x=456+290*wave(u);y=1077-115*math.sin(math.pi*u)
  f=(x,y);k=knee(h,f,171,164,-1)
  angle=0 if t<.58 else -.32*math.sin(math.pi*(t-.58)/.42)
  fw=(f[0]+98*math.cos(angle),f[1]+98*math.sin(angle))
  canvas.alpha_composite(part(j*3+2,f,fw))
  canvas.alpha_composite(part(j*3+1,k,f));canvas.alpha_composite(part(j*3,h,k))
 canvas.alpha_composite(body)
 if atlas:
  scale=.188
  frame=canvas.transform((384,256),Image.Transform.AFFINE,
       (1/scale,0,625-192/scale,0,1/scale,1218-242/scale),Image.Resampling.BICUBIC)
  strip.paste(frame,(384*(i%4),256*(i//4)))
 else: strip.paste(canvas.resize((190,190),Image.Resampling.LANCZOS),(190*i,0))
if atlas:
 strip.save(target,"WEBP",lossless=True,exact=True,method=6)
 assert Image.open(target).convert("RGBA").tobytes()==strip.tobytes()
else: strip.save(target)
