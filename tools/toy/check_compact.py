"""Validate compact ZIP and its derivative manifest, with independent media decodes."""
import argparse, hashlib, json, re, zipfile, subprocess, wave
from io import BytesIO
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
def sha(x):return hashlib.sha256(x).hexdigest()
def main():
    version=json.loads(Path("package.json").read_text())["version"]
    a=argparse.ArgumentParser();a.add_argument('manifest',type=Path);a.add_argument('output',type=Path);opt=a.parse_args()
    m=json.loads(opt.manifest.read_text());out=opt.output;out.mkdir(parents=True,exist_ok=True);z=zipfile.ZipFile(f"RogueLab-V{version}-Bilibili-Toy-50MB.zip");zs=set(z.namelist())
    orig=zipfile.ZipFile(f"RogueLab-V{version}-Bilibili-Toy.zip")
    assert len([n for n in m if n.startswith('ost/')])==24 and len([n for n in m if n.startswith('sfx/')])==200
    assert all(v['physical'] in zs for v in m.values())
    for logical,v in m.items():
        x=z.read(v['physical']);assert sha(x)==v['content_sha256'] and len(x)==v['bytes'],logical
        if logical.startswith('assets/'):
            before=Image.open(BytesIO(orig.read(logical))).convert("RGBA")
            after=Image.open(BytesIO(x)).convert("RGBA")
            assert before.size==after.size and before.getchannel("A").tobytes()==after.getchannel("A").tobytes(),logical
    original_images={n for n in orig.namelist() if re.search(r'\.(webp|gif|svg)$',n,re.I)}
    assert original_images=={n for n in zs if re.search(r'\.(webp|gif|svg)$',n,re.I)}
    for n in original_images-set(m):assert z.read(n)==orig.read(n)
    assert z.testzip() is None and not any(re.match(r'^(ost|sfx)/.*\.(mp3|wav)$',n) for n in zs)
    a=[(p,v) for p,v in m.items() if p.startswith(('ost/','sfx/'))]
    def check(pair):
        p,v=pair;file=Path("dist-toy-compact")/v["physical"];source=Path("media")/("ost/"+Path(p).name if p.startswith("ost/") else "sfx/"+Path(p).name)
        assert sha(source.read_bytes())==v['source_sha256']
        def duration(f):
            return float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',str(f)]))
        d0,d1=duration(source),duration(file)
        # Original MP3 may include encoder padding; short AAC frames add up to ~43 ms.
        assert abs(d0-d1)<.12,(p,d0,d1)
        subprocess.check_call(["ffmpeg","-v","error","-nostdin","-i",str(file),"-f","null","-"],stdout=subprocess.DEVNULL)
        return p,d0,d1
    with ThreadPoolExecutor(max_workers=4) as pool:checked=list(pool.map(check,a))
    # Verify runtime URL+SRI table against every derivative's *new* bytes, not old media.
    js="".join(z.read(n).decode('utf-8') for n in zs if n.endswith(".js"))
    import base64
    for logical,v in m.items():
        if logical.startswith(('ost/','sfx/')):assert v["physical"] in js,logical
        assert base64.b64encode(bytes.fromhex(v['content_sha256'])).decode() in js,logical
    im=[v for p,v in m.items() if p.startswith("assets/")]
    report={"zip_bytes":Path(f"RogueLab-V{version}-Bilibili-Toy-50MB.zip").stat().st_size,"sha256":sha(Path(f"RogueLab-V{version}-Bilibili-Toy-50MB.zip").read_bytes()),"uncompressed_bytes":sum(i.file_size for i in z.infolist()),"files":len(zs),"images_retained":len(original_images),"images_reencoded":len(im),"minimum_psnr_db":min(v["psnr"] for v in im),"minimum_luma_ssim":min(v["ssim"] for v in im),"dimensions_and_alpha_exact":True,"music_fully_decoded":24,"sfx_fully_decoded":200,"max_duration_delta":max(abs(a-b) for _,a,b in checked),"all_hashes_and_paths_verified":True}
    assert report['zip_bytes']<=48_000_000
    (out/'compact-integrity.json').write_text(json.dumps(report,indent=2));print(json.dumps(report),flush=True)
if __name__=='__main__':main()
