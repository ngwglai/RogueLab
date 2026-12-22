"""Art-only 4x4 gait generator: authored detached limb segments and fixed-length joints."""
import json,math,sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageChops

role,master,parts,receipt,output,preview=sys.argv[1:]
base=Image.open(master).convert('RGBA'); sheet=Image.open(parts).convert('RGBA')
A=np.asarray(sheet.getchannel('A'))
values=np.where((A>=128).max(axis=0))[0]
groups=np.split(values,np.where(np.diff(values)>1)[0]+1)
groups=[g for g in groups if len(g)>36]
assert len(groups)==6,[len(g) for g in groups]
cfg={
 'forest-feiye':([(446,831),(540,829),(571,888),(636,859),(657,825),(777,835),(805,1228),(446,1244)],[(530,865),(697,865)],(177,176),1208),
 'forest-luna': ([(465,796),(556,807),(603,850),(643,807),(760,796),(798,1222),(482,1228)],[(575,842),(720,842)],(178,180),1195),
 'forest-meilu':([(438,803),(560,824),(592,915),(654,914),(672,835),(791,814),(838,1228),(448,1228)],[(541,839),(708,839)],(179,180),1202),
 'warrior': ([(451,823),(546,814),(605,850),(655,819),(808,799),(894,1248),(454,1248)],[(537,845),(754,843)],(180,183),1206),
}
cut,hips,lengths,ground=cfg[role]
mask=Image.new('L',base.size,255)
cuts=ImageDraw.Draw(mask)
cuts.polygon(cut,fill=0)
low_left={"forest-luna":490,"warrior":455,"forest-feiye":405,"forest-meilu":445}[role]
cuts.rectangle((low_left,1080,1010,1253),fill=0)
if role=="forest-meilu": cuts.rectangle((360,1100,1010,1253),fill=0)
base.putalpha(ImageChops.multiply(base.getchannel('A'),mask))
linked=json.loads(Path(receipt).read_text())
scale=linked['scale']; ox,oy=linked['frames'][0]['source_root_px']
pieces=[]
for n,g in enumerate(groups):
 x,z=int(g[0]),int(g[-1])+1
 ys=np.where((A[:,x:z]>=128).max(axis=1))[0];y,h=int(ys[0]),int(ys[-1])+1
 box=(max(0,x-3),max(0,y-3),min(sheet.width,z+3),min(sheet.height,h+3))
 im=sheet.crop(box)
 # Axis endpoints are sampled from actual occupied rows rather than the full canvas/section bounds.
 def row(r):
  p=round(y+(h-y-1)*r); xs=np.where(A[p,x:z]>=128)[0]
  return (x+float(np.median(xs))-box[0],p-box[1])
 if n%3==2:
  a=row(.25); b=(a[0]+.60*(z-x),a[1]); sole=(h-box[1])-a[1]
 else:a,b=row(.16),row(.82); sole=0
 pieces.append((im,a,b,sole))
def layer(i,a,b):
 im,p,q,_=pieces[i]
 dx,dy=b[0]-a[0],b[1]-a[1]; angle=math.atan2(dy,dx)-math.atan2(q[1]-p[1],q[0]-p[0])
 sc=math.hypot(dx,dy)/math.hypot(q[0]-p[0],q[1]-p[1]); u,v=math.cos(angle)/sc,math.sin(angle)/sc
 x,y=a
 return im.transform(base.size,Image.Transform.AFFINE,(u,v,p[0]-u*x-v*y,-v,u,p[1]+v*x-u*y),Image.Resampling.BICUBIC)
def joints(h, ankle, a,b):
 x,y=h;dx,dy=ankle[0]-x,ankle[1]-y
 d=math.hypot(dx,dy)
 assert abs(a-b)<d<a+b,(role,h,ankle,d,a+b)
 l=(a*a-b*b+d*d)/(2*d); r=math.sqrt(a*a-l*l)
 return x+(l*dx+r*dy)/d,y+(l*dy-r*dx)/d
atlas=Image.new('RGBA',(1536,1024)); review=Image.new('RGBA',(8*142,142))
for i in range(16):
 canvas=Image.new('RGBA',base.size)
 for j in (1,0):
  h=hips[j]; t=(i/16+j*.5)%1; u=max(0,(t-.58)/.42)
  airborne=t>=.58
  # Each half-cycle covers the same 290px stance excursion converted to world stride.
  local=(1-math.cos(math.pi*u))*.5 if airborne else 1-t/.58
  ankle=(h[0]+48-145+290*local,ground-(95*math.sin(math.pi*u) if airborne else 0))
  toe=-.23*math.sin(math.pi*u) if airborne else 0
  im,p,q,sole=pieces[j*3+2]
  size=96
  origin=(ankle[0],ankle[1]-sole*size/(q[0]-p[0]))
  k=joints(h,origin,*lengths)
  bound=(origin[0]+math.cos(toe)*size,origin[1]+math.sin(toe)*size)
  canvas.alpha_composite(layer(j*3+2,origin,bound))
  canvas.alpha_composite(layer(j*3+1,k,origin))
  canvas.alpha_composite(layer(j*3,h,k))
 canvas.alpha_composite(base)
 frame=canvas.transform((384,256),Image.Transform.AFFINE,(1/scale,0,ox-192/scale,0,1/scale,oy-242/scale),Image.Resampling.BICUBIC)
 atlas.paste(frame,(i%4*384,i//4*256))
 if i%2==0:review.paste(canvas.resize((142,142),Image.Resampling.LANCZOS),(i//2*142,0))
atlas.save(output,"WEBP",lossless=True,exact=True,method=6)
assert Image.open(output).convert("RGBA").tobytes()==atlas.tobytes()
review.save(preview)
