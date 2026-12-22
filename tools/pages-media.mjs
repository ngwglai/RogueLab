import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { verifyPagesRuntimeNotices } from "./pages-runtime-notices.mjs";

export const isRogueLabPagesBuild = () =>
  process.env.GITHUB_WORKFLOW === "RogueLab Pages" || process.env.ROGUELAB_PAGES === "1";
export const isLegacyTrack = (path) => /(?:^|\/)audio\/[^/]+\.mp3$/i.test(path.replaceAll("\\", "/"));
const digest = (bytes, encoding) => createHash("sha256").update(bytes).digest(encoding);

async function* files(directory, prefix = "") {
  for (const item of await readdir(directory, { withFileTypes: true })) {
    const path = prefix + item.name, physical = join(directory, item.name);
    if (item.isDirectory()) yield* files(physical, path + "/");
    else if (item.isFile()) yield [path, physical];
    else throw Error("Unexpected Pages asset type: " + path);
  }
}

/** Block the Pages artifact before CI can upload it, even if a future build copies an alias. */
export async function verifyPagesMedia(directory = "dist", oldAudio = "public/audio") {
  const old = new Map(), lengths = new Set();
  const references = ["audio/battle-", "audio\\/battle-", "pack-one"];
  for (const entry of await readdir(oldAudio, { withFileTypes: true })) {
    if (!entry.isFile() || !isLegacyTrack("audio/" + entry.name)) continue;
    const bytes = await readFile(join(oldAudio, entry.name));
    lengths.add(bytes.length);
    const sum = digest(bytes, "hex");
    old.set(sum, entry.name);
    references.push(entry.name, sum, digest(bytes, "base64"));
  }
  let count = 0;
  for await (const [path, physical] of files(directory)) {
    if (isLegacyTrack(path)) throw Error("Legacy music in Pages artifact: " + path);
    const bytes = await readFile(physical);
    if (lengths.has(bytes.length)) {
      const match = old.get(digest(bytes, "hex"));
      if (match) throw Error("Duplicate legacy music in Pages artifact: " + path + " (" + match + ")");
    }
    if (/\.(?:[cm]?js|html|json|map|css|webmanifest|xml|txt)$/i.test(path)) {
      const match = references.find(value => bytes.includes(value));
      if (match) throw Error("Legacy music fingerprint, URL, or downloader in Pages artifact: " + path);
    }
    count++;
  }
  const worker = await readFile(join(directory, "music-cache-sw.js"), "utf8");
  if (!worker.includes("retire the former optional music cache") || /\bfetch\s*\(/.test(worker))
    throw Error("Pages did not install the non-serving media worker");
  await verifyPagesRuntimeNotices(directory);
  return { filesChecked: count, excludedSourceTracks: old.size };
}
