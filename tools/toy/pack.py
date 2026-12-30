"""Write a reproducible root-index ZIP from only a selected build directory."""
from pathlib import Path
import json, hashlib, re, zipfile,sys
compact="--compact" in sys.argv; release="--release" in sys.argv
root=Path("dist-toy-release" if release else "dist-toy-compact" if compact else "dist-toy")
version=json.loads(Path("package.json").read_text())["version"]
files=sorted(root.rglob("*"));dst=Path(f"RogueLab-V{version}-Bilibili-Toy-Release.zip" if release else f"RogueLab-V{version}-Bilibili-Toy-50MB.zip" if compact else f"RogueLab-V{version}-Bilibili-Toy.zip")
with zipfile.ZipFile(dst,"w") as z:
    for p in files:
        if p.is_dir(): continue
        name=p.relative_to(root).as_posix()
        if p.is_symlink() or name.startswith(".") or re.search(r"(^|/)(?:\.env|battle-\d+\.mp3|[^/]+\.map)$",name): raise ValueError(name)
        i=zipfile.ZipInfo(name,(2026,1,1,0,0,0));i.external_attr=0o644<<16
        i.compress_type=zipfile.ZIP_DEFLATED
        z.writestr(i,p.read_bytes(),compresslevel=6)
with zipfile.ZipFile(dst) as z:
    assert z.testzip() is None and "index.html" in z.namelist()
    suffix="m4a" if compact else "mp3"
    assert all(any(re.fullmatch(r"ost/%d\.[0-9a-f]{16}\.%s"%(i,suffix),n) for n in z.namelist()) for i in range(1,25))
    if compact:
        assert sum(n.startswith("sfx/") and n.endswith(".m4a") for n in z.namelist())==200
        assert sum(i.file_size for i in z.infolist())<=49_500_000,"Expanded compact package exceeds safety budget"
print(dst, dst.stat().st_size,hashlib.file_digest(dst.open("rb"),"sha256").hexdigest())
if compact and dst.stat().st_size>48_000_000:
    raise SystemExit("Exceeds 48 MB safety budget; do not upload.")
