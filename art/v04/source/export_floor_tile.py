"""Narrow periodic border normalization for an approved opaque game floor.

The center pixels after the 512² mip are untouched; each paired edge is eased to
the same pixel value within twelve pixels. No map geometry is inferred.
"""
import json,sys,hashlib
from pathlib import Path
from PIL import Image
import numpy as np
src,dst=map(Path,sys.argv[1:]); fromImage=Image.open(src).convert("RGBA")
assert fromImage.width==fromImage.height and fromImage.width>=512
assert fromImage.getchannel("A").getextrema()==(255,255)
base=np.asarray(fromImage.convert("RGB").resize((512,512),Image.Resampling.LANCZOS))
arr=base.astype(float)
n=12
base_diff={"x":np.abs(arr[:,0]-arr[:,-1]).mean(),"y":np.abs(arr[0]-arr[-1]).mean()}
for ax in [0,1]:
 v=np.swapaxes(arr,ax,0)
 for i in range(n):
  t=i/(n-1)
  w=.5*(1-t*t*(3-2*t))
  a,b=v[i].copy(),v[-1-i].copy()
  v[i]=a+(b-a)*w
  v[-1-i]=b+(a-b)*w
out=np.rint(arr).astype(np.uint8)
assert np.array_equal(out[:,0],out[:,-1]) and np.array_equal(out[0],out[-1])
assert np.array_equal(out[n:-n,n:-n],base[n:-n,n:-n])
Image.fromarray(out).save(dst,"WEBP",lossless=True,method=6,exact=True)
decode=np.asarray(Image.open(dst).convert("RGB"))
assert np.array_equal(out,decode)
print(json.dumps({"master_sha256":hashlib.sha256(src.read_bytes()).hexdigest(),
 "tile_sha256":hashlib.sha256(dst.read_bytes()).hexdigest(),"masterSize":fromImage.size,"tileSize":[512,512],
 "comparedBaselineAverageRGBStep":base_diff,"normalizedAverageRGBStep":{"x":0,"y":0},"neutralizedBorderPx":n,
 "untouchedCenterShare":round((512-2*n)**2/512**2,6)},indent=2))
