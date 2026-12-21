#!/usr/bin/env python3
"""Verify private C22 output versus the frozen AV and ordinary output. Reads existing trees only."""
from pathlib import Path
import hashlib
import json
import re
import sys

baseline_private, frozen_ordinary, before_json, new_private, rebuilt_original, older_normal, older_before, receipt = map(Path, sys.argv[1:])
def sha(path):
    return hashlib.file_digest(path.open("rb"), "sha256").hexdigest()
def inventory(root):
    assert root.is_dir()
    return {p.relative_to(root).as_posix(): sha(p) for p in sorted(root.rglob("*")) if p.is_file()}
before = json.loads(before_json.read_text())
normal = inventory(frozen_ordinary)
assert inventory(older_normal) == json.loads(older_before.read_text())
assert normal == before and "index.html" in normal and "ai.html" in normal
old = inventory(baseline_private)
new = inventory(new_private)
legacy = inventory(rebuilt_original)
assert [p for p in new if p.endswith(".html")] == ["chapters-qa.html"]
assert [p for p in old if p.endswith(".html")] == ["chapters-qa.html"]
assert not any(p.endswith((".wav",".flac",".map","-sw.js",".zip",".bundle")) for p in new)
def runtime_assets(paths):
    return {n: h for n, h in paths.items() if not n.endswith((".html",".js"))}
assert runtime_assets(new) == runtime_assets(old) == runtime_assets(legacy)
assert [p for p in legacy if p.endswith(".html")] == ["chapters-qa.html"]
assert sum(n.endswith(".mp3") for n in new) == 8 and sum(n.endswith(".ogg") for n in new) == 4
assert {n:h for n,h in old.items() if n.startswith("assets/phaser-")} == {n:h for n,h in new.items() if n.startswith("assets/phaser-")}
js = [n for n in new if re.fullmatch(r"assets/chaptersQa-[^.]+\.js",n)]
assert len(js) == 1
bundle = (new_private / js[0]).read_bytes()
for b in (b"forest-life-c22-v1", b"roguelab-private-four-chapters-c22-v1", "生命溢出".encode(),
          b"original-music:v1", b"sample-bow", b"cavern-recurring-70-complete",
          b"garden-recurring-70-complete", b"castle-recurring-35-complete"):
    assert b in bundle, b
previous_js = [n for n in legacy if re.fullmatch(r"assets/chaptersQa-[^.]+\.js",n)]
assert len(previous_js) == 1
previous = (rebuilt_original / previous_js[0]).read_bytes()
for text in ("此森林新局可获得生命溢出", "C22 独立存档："):
    assert text.encode() in bundle and text.encode() not in previous
assert "roguelab-private-four-chapters-c22-v1".encode() not in b"".join(
    (frozen_ordinary/n).read_bytes() for n in normal if n.endswith(".js"))
summary = {
  "frozenOrdinaryFileCount":len(normal), "ordinaryFileDigestsUnchanged":True, "ordinaryNotRebuilt":True, "olderFrozenOrdinaryFileCount":len(inventory(older_normal)),
  "privateOutputEntries":[n for n in new if n.endswith(".html")],
  "privateFileCount":len(new), "samePrivateStaticAssetsAsBaseline":len(runtime_assets(new)),
  "privateEntrypointAndChunks":{n:h for n,h in new.items() if n.endswith((".html",".js"))},
   "privateOriginalEntryAndChunks":{n:h for n,h in legacy.items() if n.endswith((".html",".js"))},
  "originalShortSounds":8, "originalMapLoops":4, "fullInventorySource":"frozen 37a4295d AV/ordinary build trees",
  "browserLaunched":False, "published":False,
}
with receipt.open("x") as output:
    json.dump(summary,output,ensure_ascii=False,indent=2)
    output.write("\n")
print(json.dumps(summary,ensure_ascii=False))
