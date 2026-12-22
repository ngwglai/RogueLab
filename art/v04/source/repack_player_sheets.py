"""Repack the six signed-off horizontal cells, without changing any decoded pixel."""
from pathlib import Path
from PIL import Image
import hashlib
import json
import sys

for target in map(Path, sys.argv[1:]):
    receipt = Path("art/v04/players") / (target.stem + ".json")
    meta = json.loads(receipt.read_text())
    old = Image.open(target).convert("RGBA")
    w, h = meta["frameSize"]
    assert len(meta["frames"]) == 6 and old.size == (6 * w, h)
    cells = [old.crop((i * w, 0, (i + 1) * w, h)) for i in range(6)]
    new = Image.new("RGBA", (3 * w, 2 * h))
    for i, cell in enumerate(cells):
        new.paste(cell, (i % 3 * w, i // 3 * h))
    new.save(target, "WEBP", lossless=True, exact=True, method=6)
    actual = Image.open(target).convert("RGBA")
    for i, cell in enumerate(cells):
        x, y = i % 3 * w, i // 3 * h
        assert actual.crop((x, y, x + w, y + h)).tobytes() == cell.tobytes()
    meta["grid"] = [3, 2]
    meta["atlas_sha256"] = hashlib.sha256(target.read_bytes()).hexdigest()
    receipt.write_text(json.dumps(meta, indent=2) + "\n")
