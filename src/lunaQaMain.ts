import Phaser from "phaser";
import { createRun } from "./core/create";
import { FOREST_SAMPLE_RULESET } from "./core/rulesets";
import { begin } from "./core/market";
import { lunaState } from "./core/forestLunaState";
import { FOREST_CARDS } from "./data/cards/starlight";
import { FOREST_LUNA_ID } from "./data/characters";
import { FOREST_SKILLS } from "./data/forestSkills";
import { artUrl } from "./data/visuals";
import { GameScene } from "./render/scene";
import { World } from "./core/world";
import { DEFAULT_PROFILE, DEFAULT_SETTINGS } from "./services/storage";
import { decodeQaRun, openQaRuns } from "./services/qaRunStorage";
import type { Run } from "./core/types";

const status = document.querySelector<HTMLOutputElement>("#status")!;
if (import.meta.env.MODE !== "private-qa") {
  document.querySelector("#startup")?.remove();
  status.textContent = "此页仅限私有验收构建，正式入口不可使用。";
} else {
  const scene = new GameScene();
  const slots = openQaRuns("luna");
  scene.settings = { ...DEFAULT_SETTINGS };
  scene.lunaQaArt = true;

  const button = (id: string) => document.querySelector<HTMLButtonElement>("#" + id)!;
  const field = document.querySelector<HTMLSelectElement>("#cast")!;
  const game = document.querySelector<HTMLDivElement>("#game")!;
  const skills = document.querySelector<HTMLDivElement>("#skills")!;
  const choices = document.querySelector<HTMLDivElement>("#choices")!;
  let world: World | undefined;
  let label = "准备就绪", busy = false, ready = false, prior = "";
  const controls = ["new", "load", "backup", "pause", "save"].map(button);

  const paint = () => {
    for (const b of controls) b.disabled = !ready || busy || (!world && (b.id === "pause" || b.id === "save"));
    if (!world) { status.textContent = label; return; }
    const s = world.s, power = lunaState(s);
    const states = [
      power?.q && "Q 蓄力",
      power && power.ampUntil > s.time && "E 强化",
      power?.r && "R 落点已锁",
    ].filter(Boolean);
    const next = [label, "露娜", "第 " + (s.wave?.number ?? 1) + " 波",
      "HP " + Math.ceil(s.player.hp), scene.paused ? "暂停" : s.phase, ...states].join(" · ");
    if (status.textContent !== next) status.textContent = next;
    const ids = s.phase === "upgrade" ? s.choices : [];
    const key = ids.join(",");
    if (key === prior) return;
    prior = key;
    choices.replaceChildren(...ids.map(id => {
      const item = document.createElement("button");
      item.textContent = FOREST_CARDS.get(id)?.name ?? id;
      item.onclick = () => { world?.choose(id); paint(); };
      return item;
    }));
  };

  const set = (s: Run, source: string) => {
    const checked = decodeQaRun("luna", s);
    world = new World(checked);
    scene.setWorld(world);
    scene.showWorld = true;
    scene.paused = false;
    label = source;
    paint();
  };
  const exclusive = async (op: () => void | Promise<void>) => {
    if (!ready || busy) return;
    busy = true;
    paint();
    try { await op(); }
    catch (error) { label = error instanceof Error ? error.message : String(error); }
    finally { busy = false; paint(); }
  };
  field.onchange = () => {
    scene.settings.desktopCast = field.value === "indicator" ? "indicator" : "instant";
    scene.clearQueuedInput();
  };
  button("new").onclick = () => { void exclusive(() => set(begin(
    createRun("standard", FOREST_LUNA_ID, undefined, undefined, "ward", "forest", FOREST_SAMPLE_RULESET),
    DEFAULT_PROFILE,
  ), "全新露娜验收对局")); };
  button("save").onclick = () => { void exclusive(async () => {
    if (!world) return;
    scene.paused = true;
    scene.clearQueuedInput();
    await slots.save(world.s);
    label = "已保存露娜验收档";
  }); };
  for (const key of ["load", "backup"] as const) button(key).onclick = () => {
    void exclusive(async () => {
      const s = await slots.load(key === "backup");
      if (s) set(s, key === "backup" ? "露娜验收备份" : "露娜验收当前档");
      else label = "没有露娜验收档";
    });
  };
  scene.onPause = () => {
    if (!world || busy) return;
    scene.paused = !scene.paused;
    scene.clearQueuedInput();
    paint();
  };
  button("pause").onclick = () => scene.onPause?.();
  scene.onPrepared = warnings => {
    for (const [index, skill] of FOREST_SKILLS[FOREST_LUNA_ID].entries()) {
      const row = document.createElement("span");
      const img = document.createElement("img");
      img.alt = "";
      img.src = artUrl(skill.icon)!;
      row.append(img, ["Q", "E", "R"][index] + " · " + skill.name);
      skills.append(row);
    }
    ready = true;
    if (warnings.length) label += "（" + warnings.length + " 项可选资源使用备用图）";
    paint();
  };
  let last = 0;
  scene.onFrame = () => {
    if (performance.now() - last < 140) return;
    last = performance.now();
    paint();
  };
  new Phaser.Game({
    type: Phaser.CANVAS, parent: game, backgroundColor: "#101b38",
    scale: { mode: Phaser.Scale.RESIZE, width: game.clientWidth, height: game.clientHeight },
    scene: [scene], fps: { target: 60, smoothStep: false },
    audio: { noAudio: true }, banner: false,
  });
}
