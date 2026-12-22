import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const policy = [
  ["phaser", "LICENSE.md", "phaser.txt", "Copyright (c) 2024 Richard Davey, Phaser Studio Inc.", "Permission is hereby granted"],
  ["eventemitter3", "LICENSE", "eventemitter3.txt", "Copyright (c) 2014 Arnout Kazemier", "Permission is hereby granted"],
  ["phaser", "src/physics/matter-js/lib/license.js", "matter-js.txt", "Copyright (c) Liam Brummitt and contributors.", "Permission is hereby granted", true],
  ["phaser", "src/geom/polygon/Earcut.js", "earcut.txt", "Copyright (c) 2016, Mapbox", "Permission to use, copy, modify"],
  ["phaser", "src/geom/polygon/Simplify.js", "simplify-js.txt", "Copyright (c) 2017, Vladimir Agafonkin", "Redistribution and use in source and binary forms"],
];

/** Resolve the allowlisted public notices from the installed, lockfile-matched packages only. */
export async function readPagesRuntimeNotices() {
  const lock = JSON.parse(await readFile(new URL("../package-lock.json", import.meta.url), "utf8"));
  const phaser = require.resolve("phaser/package.json");
  const installed = {phaser, eventemitter3: createRequire(phaser).resolve("eventemitter3/package.json")};
  for (const [name, filename] of Object.entries(installed)) {
    const packageJson = JSON.parse(await readFile(filename, "utf8"));
    const pinned = lock.packages[`node_modules/${name}`];
    if (packageJson.name !== name || !pinned || pinned.version !== packageJson.version || pinned.license !== "MIT" || packageJson.license !== "MIT")
      throw Error("Runtime notice package does not match the reviewed lockfile: " + name);
  }
  const notices = new Map();
  for (const [pkg, local, filename, copyright, permission, standaloneComment] of policy) {
    const source = await readFile(join(dirname(installed[pkg]), local));
    let bytes = source;
    if (local.endsWith(".js") && !standaloneComment) {
      const marker = source.indexOf(copyright);
      const start = marker < 0 ? -1 : source.lastIndexOf("/*", marker);
      const end = marker < 0 ? -1 : source.indexOf("*/", marker);
      if (start < 0 || end < 0) throw Error("Cannot find original runtime notice: " + filename);
      bytes = source.subarray(start, end + 2);
    }
    if (!bytes.includes(copyright) || !bytes.includes(permission) ||
      !bytes.includes("SOFTWARE IS PROVIDED"))
      throw Error("Missing or incomplete runtime copyright notice: " + filename);
    if (local.endsWith(".js")) {
      const comment = bytes.toString("utf8").trim();
      if (!comment.startsWith("/*") || comment.indexOf("*/", 2) !== comment.length - 2)
        throw Error("Only a single license comment may be copied: " + filename);
    }
    notices.set(filename, bytes);
  }
  return notices;
}

export async function writePagesRuntimeNotices(directory) {
  const notices = await readPagesRuntimeNotices();
  const target = join(directory, "licenses");
  await mkdir(target, { recursive: true });
  for (const [name, bytes] of notices) await writeFile(join(target, name), bytes);
}

export async function verifyPagesRuntimeNotices(directory) {
  const expected = await readPagesRuntimeNotices();
  for (const [name, bytes] of expected) {
    const actual = await readFile(join(directory, "licenses", name)).catch(() => undefined);
    if (!actual?.equals(bytes))
      throw Error("Pages runtime copyright notice is absent or byte-mismatched: " + name);
  }
}
