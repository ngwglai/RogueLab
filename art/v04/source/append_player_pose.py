"""Append one audited authored cell while preserving all earlier decoded pixels."""
from pathlib import Path
from PIL import Image
import hashlib,json,sys,subprocess,tempfile
root=Path.cwd()
role,pose,src,x,y,root_x=sys.argv[1:]
target=root/f"qa/assets/v04-players/{role}.webp"
receipt=root/f"art/v04/players/{role}.json"
m=json.loads(receipt.read_text())
old=Image.open(target).convert("RGBA")
assert old.size==(384*len(m["frames"]),256)
with tempfile.TemporaryDirectory() as t:
 p=Path(t); cfg=p/"in.json"; cell=p/"cell.webp"
 cfg.write_text(json.dumps(dict(role=role,scale=m["scale"],frames=[
     dict(pose=pose,path=str(Path(src).resolve()),shoe=[int(x),int(y)],root=[int(root_x),int(y)])])))
 r=json.loads(subprocess.check_output([sys.executable,str(Path(__file__).with_name("pack_ground_frames.py")),str(cfg),str(cell)]))
 new=Image.new("RGBA",(old.width+384,256));new.paste(old,(0,0));new.paste(Image.open(cell),(old.width,0))
 new.save(target,"WEBP",lossless=True,exact=True,method=6)
 with Image.open(target) as result:
  assert result.convert("RGBA").tobytes()==new.tobytes()
 f=r["frames"][0];f["index"]=len(m["frames"]);m["frames"].append(f)
 m["atlas_sha256"]=hashlib.sha256(target.read_bytes()).hexdigest()
 receipt.write_text(json.dumps(m,indent=2)+"\n")
