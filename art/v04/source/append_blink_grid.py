"""Import just the verified seventh cell from the author's strip, retaining the current grid."""
from pathlib import Path
from io import BytesIO
from PIL import Image
import hashlib
import json
import subprocess
import sys

source_ref = sys.argv[1]
for target in map(Path, sys.argv[2:]):
    receipt = Path("art/v04/players") / (target.stem + ".json")
    meta = json.loads(receipt.read_text())
    donor_meta = json.loads(subprocess.check_output(["git","show",f"{source_ref}:{receipt}"]))
    donor_bytes = subprocess.check_output(["git","show",f"{source_ref}:{target}"])
    old = Image.open(target).convert("RGBA")
    donor = Image.open(BytesIO(donor_bytes)).convert("RGBA")
    w,h = meta["frameSize"]
    assert old.size == (3*w,2*h) and donor.size == (7*w,h)
    assert meta["frames"] == donor_meta["frames"][:6]
    assert donor_meta["frames"][6]["name"] == "blink"
    assert hashlib.sha256(donor_bytes).hexdigest() == donor_meta["atlas_sha256"]
    for i in range(6):
        x,y = (i%3)*w,(i//3)*h
        assert old.crop((x,y,x+w,y+h)).tobytes() == donor.crop((i*w,0,(i+1)*w,h)).tobytes()
    blink = donor.crop((6*w,0,7*w,h))
    atlas = Image.new("RGBA",(3*w,3*h))
    atlas.paste(old,(0,0))
    atlas.paste(blink,(0,2*h))
    atlas.save(target,"WEBP",lossless=True,exact=True,method=6)
    actual = Image.open(target).convert("RGBA")
    assert actual.crop((0,0,3*w,2*h)).tobytes() == old.tobytes()
    assert actual.crop((0,2*h,w,3*h)).tobytes() == blink.tobytes()
    assert not actual.crop((w,2*h,3*w,3*h)).getbbox()
    meta["frames"].append(donor_meta["frames"][6])
    meta["grid"] = [3,3]
    meta["atlas_sha256"] = hashlib.sha256(target.read_bytes()).hexdigest()
    receipt.write_text(json.dumps(meta,indent=2)+"\n")
