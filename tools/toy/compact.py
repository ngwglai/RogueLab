"""Create build-only 50 MB Toy derivatives; original asset bytes stay untouched.
Inputs are the full build's resolved art and source-owned original audio, which
are validated by Vite before this script can run. Audio is AAC-LC in MP4.
"""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
import argparse, hashlib,json, math, os, re, subprocess, wave
import numpy as np
from PIL import Image
def cmd(*a):return subprocess.check_output(a,stderr=subprocess.STDOUT)
def sha(x):return hashlib.sha256(x).hexdigest()
def img_stats(old,new):
    # RGB weighted by alpha. Hidden RGB is irrelevant, but actual alpha must be exact.
    assert old.size==new.size
    a=np.asarray(old.convert('RGBA'),dtype=np.uint8);b=np.asarray(new.convert('RGBA'),dtype=np.uint8)
    if not np.array_equal(a[:,:,3],b[:,:,3]):return None
    alpha=a[:,:,3].astype(np.float32)/255
    p=(a[:,:,:3].astype(np.float32)-b[:,:,:3].astype(np.float32))*alpha[:,:,None]
    mse=np.mean(p*p)
    # 8x8 local similarity on luma; catches topology/detail losses invisible in global PSNR.
    l=np.array([.299,.587,.114]);x=(a[:,:,:3]@l)*alpha;y=(b[:,:,:3]@l)*alpha
    h,w=x.shape;hh,ww=h//8*8,w//8*8
    if not hh or not ww:return None
    x=x[:hh,:ww].reshape(hh//8,8,ww//8,8);y=y[:hh,:ww].reshape(hh//8,8,ww//8,8)
    mean=lambda z:z.mean(axis=(1,3))
    ux,uy=mean(x),mean(y);vx=mean(x*x)-ux*ux;vy=mean(y*y)-uy*uy;cov=mean(x*y)-ux*uy
    score=((2*ux*uy+6.5025)*(2*cov+58.5225)/((ux*ux+uy*uy+6.5025)*(vx+vy+58.5225))).mean()
    return round(10*math.log10(65025/max(mse,1e-10)),3),round(float(score),5)
def preserve_art(manifest,budget=4_200_000):
    """Spend headroom to retain original pixels for faces and battle actors first."""
    kept=[];saved=0
    high=("assets/v04-players/","assets/v04-bosses/","assets/v04-portraits/","assets/v04-twins/")
    def priority(pair):
        p,v=pair
        return (0 if p.startswith(high) else 1 if "portrait" in p or "characters/" in p else 2,v["ssim"],v["psnr"],p)
    for path,v in sorted(((p,v) for p,v in manifest.items() if p.startswith("assets/")),key=priority):
        size=v["source_bytes"]-v["bytes"]
        if saved+size>budget:continue
        saved+=size;kept.append(path);del manifest[path]
    return kept,saved
def main():
    q=argparse.ArgumentParser();q.add_argument('full',type=Path);q.add_argument('out',type=Path);q.add_argument('--music-kbps',type=int,default=48);opt=q.parse_args()
    base=opt.full;out=opt.out;out.mkdir(parents=True,exist_ok=True);(out/'files').mkdir(exist_ok=True)
    jobs=[('art',p) for p in (base/'assets').rglob('*.webp') if p.stat().st_size>=20000 and p.parent!=base/'assets']
    jobs += [('ost',p) for p in Path('media/ost').glob('*.mp3')]+[('sfx',p) for p in Path('media/sfx').glob('*.wav')]
    assert sum(k=='ost' for k,p in jobs)==24 and sum(k=='sfx' for k,p in jobs)==200
    def one(job):
        kind,p=job;b=p.read_bytes();old_hash=sha(b)
        if kind=='art':
            logical=p.relative_to(base).as_posix();original=Image.open(BytesIO(b));best=None
            if getattr(original,'is_animated',False):return
            # Keep existing fine textures, dimensions and transparency. Prefer highest
            # quality that saves room; never touch GIF animation or SVG graphics.
            for quality in (87,82):
                sink=BytesIO();original.save(sink,'WEBP',quality=quality,method=4,exact=True)
                data=sink.getvalue()
                if len(data)>len(b)*.9:continue
                stats=img_stats(original,Image.open(BytesIO(data)))
                if stats and stats[0]>=34 and stats[1]>=.975:
                    best=(data,stats,quality)
                    if len(data)<=len(b)*.70:break
            if not best:return
            data,(psnr,ssim),quality=best;row={'psnr':psnr,'ssim':ssim,'quality':quality,'size':original.size}
            physical=logical
        else:
            logical=kind+'/'+p.name
            # Keep stereo music and stereo ambience; mono cues stay mono. Preserve
            # pitch/duration; do not truncate a track or delete a sound event.
            if kind=='ost': channels=2;samplerate=32000;kbps=opt.music_kbps
            else:
                with wave.open(str(p)) as w:channels=w.getnchannels();samplerate=w.getframerate()
                kbps=44 if channels==2 else 32
            tmp=out/'files'/('tmp-'+kind+'-'+str(p.stem)+'.m4a')
            cmd('ffmpeg','-v','error','-nostdin','-y','-threads','1','-i',str(p),'-map_metadata','-1','-vn','-ac',str(channels),'-ar',str(samplerate),'-c:a','aac','-profile:a','aac_low','-b:a',str(kbps)+'k','-movflags','+faststart',str(tmp))
            data=tmp.read_bytes();codec=json.loads(cmd('ffprobe','-v','error','-select_streams','a:0','-show_entries','stream=codec_name,profile,channels,sample_rate,duration','-of','json',str(tmp)))['streams'][0]
            assert codec['codec_name']=='aac' and codec['profile']=='LC' and codec['channels']==channels
            row={'codec':codec,'kbps':kbps};tmp.unlink()
            physical=kind+'/'+p.stem+'.'+sha(data)[:16]+'.m4a'
        h=sha(data);f=out/'files'/h;f.write_bytes(data)
        return logical,{'physical':physical,'source_sha256':old_hash,'content_sha256':h,'source_bytes':len(b),'bytes':len(data),**row}
    with ThreadPoolExecutor(max_workers=4) as ex:results=[r for r in ex.map(one,jobs) if r]
    manifest=dict(sorted(results));kept,unchanged=preserve_art(manifest);print("quality headroom:",len(kept),unchanged,flush=True);(out/'manifest.json').write_text(json.dumps(manifest,indent=2))
    for k in ['art','ost','sfx']:
        x=[v for p,v in manifest.items() if p.startswith({'art':'assets/','ost':'ost/','sfx':'sfx/'}[k])]
        print(k,len(x),sum(r['source_bytes'] for r in x),sum(r['bytes'] for r in x),flush=True)
if __name__=='__main__':main()
