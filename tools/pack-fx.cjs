// Offline only. Run from the repository root with sharp 0.35 installed.
// CI checks source hashes, so routine builds never need an image encoder.
const sharp = require("sharp"),
  fs = require("node:fs"),
  crypto = require("node:crypto");
const dir = "public/assets/v1.9.0/effects/",
  out = "qa/assets/fx/common.webp";
const hash = (b) => crypto.createHash("sha256").update(b).digest("hex");
(async () => {
  const frames = {},
    layers = [],
    cell = 192,
    columns = 7,
    padding = 2,
    stride = cell + 2 * padding;
  for (const file of fs
    .readdirSync(dir)
    .filter((x) => x.endsWith(".webp"))
    .sort()) {
    const data = fs.readFileSync(dir + file),
      { width, height } = await sharp(data).metadata();
    if (height !== cell || width % cell) throw Error(file);
    frames["vfx." + file.slice(0, -5)] = {
      start: layers.length,
      count: width / cell,
      sha: hash(data),
    };
    for (let i = 0; i < width / cell; i++) {
      const input = await sharp(data)
        .extract({ left: i * cell, top: 0, width: cell, height: cell })
        .png()
        .toBuffer();
      layers.push({
        input,
        left: (layers.length % columns) * stride + padding,
        top: Math.floor(layers.length / columns) * stride + padding,
      });
    }
  }
  const atlas = await sharp({
    create: {
      width: columns * stride,
      height: Math.ceil(layers.length / columns) * stride,
      channels: 4,
      background: "#00000000",
    },
  })
    .composite(layers)
    .webp({ quality: 94, alphaQuality: 100 })
    .toBuffer();
  fs.writeFileSync(out, atlas);
  fs.writeFileSync(
    "src/render/fx/common.json",
    JSON.stringify(
      { cell, padding, columns, sha: hash(atlas), frames },
      null,
      2,
    ) + "\n",
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
