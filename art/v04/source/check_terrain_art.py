"""Report seam energy and alpha anchoring for an approved v04 floor/prop PNG/WebP, no edits."""
from pathlib import Path
from PIL import Image
import argparse,hashlib,json
import numpy as np
p=argparse.ArgumentParser();p.add_argument("kind",choices=["tile","landmark"]);p.add_argument("path");a=p.parse_args()
im=Image.open(a.path).convert("RGBA");m=np.asarray(im); rgb=m[:,:,:3].astype(float)
report={"source":Path(a.path).name,"sha256":hashlib.sha256(Path(a.path).read_bytes()).hexdigest(),"size":im.size}
if a.kind=="tile":
 def reportaxis(x,y,base):
  dif=np.abs(x-y).mean(axis=-1)
  return {"seam_avg":round(float(dif.mean()),2),"seam_p95":round(float(np.percentile(dif,95)),2),
    "internal_neighbor_p95":round(float(np.percentile(base,95)),2),"seam_ratio_mean":round(float(dif.mean()/max(.1,base.mean())),3)}
 A=np.abs(rgb[:,1:]-rgb[:,:-1]).mean(axis=-1)
 B=np.abs(rgb[1:]-rgb[:-1]).mean(axis=-1)
 report.update(x=reportaxis(rgb[:,0],rgb[:,-1],A),y=reportaxis(rgb[0],rgb[-1],B),opaque=bool(np.all(m[:,:,3]==255)))
else:
 yy,xx=np.nonzero(m[:,:,3]>=128)
 assert len(xx)>0,"empty asset"
 report.update(alpha128_box=[int(xx.min()),int(yy.min()),int(xx.max()+1),int(yy.max()+1)],
               transparent_fraction=round(float((m[:,:,3]<16).mean()),4),
               bbox_center_px=[round(float((xx.max()+xx.min())*.5),2),round(float((yy.max()+yy.min())*.5),2)])
print(json.dumps(report,indent=2))
