import Phaser from "phaser";
import { begin } from "./core/market";
import { createRun } from "./core/create";
import { feiyeExtraQ, feiyeState } from "./core/forestFeiyeState";
import { meiluState } from "./core/forestMeiluState";
import { FOREST_PRIVATE_ROLE, FOREST_SAMPLE_RULESET } from "./core/rulesets";
import type { Run } from "./core/types";
import { World } from "./core/world";
import { FOREST_CARDS } from "./data/cards/starlight";
import { FOREST_SKILLS } from "./data/forestSkills";
import { artUrl } from "./data/visuals";
import { TouchControls } from "./input/touchControls";
import { GameScene } from "./render/scene";
import { decodeQaRun, openQaRuns } from "./services/qaRunStorage";
import { DEFAULT_PROFILE, DEFAULT_SETTINGS } from "./services/storage";

const status = document.querySelector<HTMLOutputElement>("#status")!;
if (import.meta.env.MODE !== "private-qa") {
  document.querySelector("#startup")?.remove();
  status.textContent = "仅限私有验收构建，正式入口不可使用。";
} else {
  const lanes = ["meilu", "feiye"] as const;
  type Lane = (typeof lanes)[number];
  const titles = { meilu: "莓露", feiye: "绯夜" } as const;
  const slots = { meilu: openQaRuns("meilu"), feiye: openQaRuns("feiye") };
  const scene = new GameScene();
  scene.settings = { ...DEFAULT_SETTINGS };
  const button = (id: string) => document.querySelector<HTMLButtonElement>("#" + id)!;
  const field = document.querySelector<HTMLSelectElement>("#cast")!;
  const game = document.querySelector<HTMLDivElement>("#game")!;
  const abilities = document.querySelector<HTMLDivElement>("#skills")!;
  const choices = document.querySelector<HTMLDivElement>("#choices")!;
  const controls = ["new", "load", "backup", "pause", "save"].map(button);
  const sessions = new Map<Lane, World>();
  let selected: Lane | undefined;
  let world: World | undefined;
  let label = "请选择角色", ready = false, busy = false, priorChoices = "";
  const skillUi: { element: HTMLButtonElement; value: HTMLElement }[] = [];
  const touch = new TouchControls(() => world?.s, () => scene.game?.canvas,
    () => ({ x: scene.scale.width, y: scene.scale.height }), () => {});
  scene.touch = touch;
  touch.configure();

  function paint() {
    for (const lane of lanes) {
      const tab = button(lane + "-role");
      tab.disabled = !ready || busy;
      tab.setAttribute("aria-pressed", String(lane === selected));
    }
    for (const b of controls)
      b.disabled = !ready || !selected || busy || (!world && (b.id === "pause" || b.id === "save"));
    const s = world?.s;
    const active = !!s && s.phase === "playing" && !scene.paused && !busy;
    touch.setActive(active);
    const extra = s ? feiyeExtraQ(s) : 0;
    for (const [i, {element, value}] of skillUi.entries()) {
      const cooldown = i === 3 ? s?.player.dashCd : s?.player.cooldowns[i];
      const charges = i === 0 ? extra : 0;
      const next = charges > 0 ? "×" + charges : cooldown && cooldown > .05 ? cooldown.toFixed(1) : "";
      if (next !== value.textContent) value.textContent = next;
      element.setAttribute("aria-disabled", String(!active || ((cooldown ?? 0) > 0 && !charges)));
    }
    const words = [label];
    if (s && selected) {
      const meilu = meiluState(s), feiye = feiyeState(s);
      words.push(titles[selected], "第 " + (s.wave?.number ?? 1) + " 波",
        "HP " + Math.ceil(s.player.hp), scene.paused ? "暂停" : s.phase);
      if (meilu?.qUntil && meilu.qUntil > s.time) words.push("Q 坚守");
      if (meilu?.rUntil && meilu.rUntil > s.time) words.push("R 逆转守护");
      if (feiye?.frenzyUntil && feiye.frenzyUntil > s.time) words.push("R 狂热");
      if (extra) words.push("Q 额外 " + extra + " 次");
    }
    const next = words.join(" · ");
    if (status.textContent !== next) status.textContent = next;
    const ids = s?.phase === "upgrade" ? s.choices : [];
    const key = ids.join(",");
    if (key === priorChoices) return;
    priorChoices = key;
    choices.replaceChildren(...ids.map(id => {
      const item = document.createElement("button");
      item.textContent = FOREST_CARDS.get(id)?.name ?? id;
      item.onclick = () => { world?.choose(id); paint(); };
      return item;
    }));
  }

  function renderSkills(lane: Lane) {
    skillUi.length = 0;
    const role = FOREST_PRIVATE_ROLE[lane];
    const actions = FOREST_SKILLS[role];
    abilities.replaceChildren(...[...actions, undefined].map((skill, i) => {
      const element = document.createElement("button");
      element.type = "button";
      element.title = skill?.desc ?? "空格或拖拽闪避";
      const key = ["Q", "E", "R", "闪避"][i];
      if (skill) {
        element.setAttribute("data-skill-slot", String(i));
        const img = document.createElement("img");
        img.alt = "";
        img.src = artUrl(skill.icon)!;
        element.append(img, key+" · "+skill.name);
      } else { element.setAttribute("data-dash",""); element.append(key); }
      const value = document.createElement("b");
      value.setAttribute("data-cooldown","");
      element.append(value);
      skillUi.push({ element, value });
      return element;
    }));
  }
  function choose(lane: Lane) {
    if (!ready || busy || lane === selected) return;
    selected = lane;
    world = sessions.get(lane);
    scene.privateQaRoleArt = FOREST_PRIVATE_ROLE[lane];
    scene.paused = true;
    scene.showWorld = !!world;
    touch.reset();
    if (world) scene.setWorld(world);
    else { scene.world = undefined; scene.clearQueuedInput(); scene.needsPaint = true; }
    label = world ? "切回本角色内存对局" : "已选择" + titles[lane];
    renderSkills(lane);
    paint();
  }
  function adopt(lane: Lane, s: Run, next: string) {
    if (selected !== lane) return;
    world = new World(decodeQaRun(lane, s));
    sessions.set(lane, world);
    scene.setWorld(world);
    scene.showWorld = true;
    scene.paused = false;
    label = next + titles[lane] + "验收档";
  }
  async function exclusive(op: (lane: Lane) => void | Promise<void>) {
    if (!ready || busy || !selected) return;
    const lane = selected;
    busy = true;
    paint();
    try { await op(lane); }
    catch (error) { label = error instanceof Error ? error.message : String(error); }
    finally { busy = false; paint(); }
  }

  field.onchange = () => {
    scene.settings.desktopCast = field.value === "indicator" ? "indicator" : "instant";
    scene.clearQueuedInput();
  };
  for (const lane of lanes) button(lane + "-role").onclick = () => choose(lane);
  button("new").onclick = () => { void exclusive(lane => adopt(lane, begin(
    createRun("standard", FOREST_PRIVATE_ROLE[lane], undefined, undefined, "ward", "forest", FOREST_SAMPLE_RULESET), DEFAULT_PROFILE,
  ), "全新")); };
  button("save").onclick = () => { void exclusive(async lane => {
    if (!world) return;
    scene.paused = true;
    scene.clearQueuedInput();
    await slots[lane].save(world.s);
    label = "已保存" + titles[lane] + "验收档";
  }); };
  for (const key of ["load", "backup"] as const) button(key).onclick = () => {
    void exclusive(async lane => {
      const found = await slots[lane].load(key === "backup");
      if (found) adopt(lane, found, key === "backup" ? "已读回备份 · " : "已读回当前 · ");
      else label = "没有" + titles[lane] + "验收档";
    });
  };
  scene.onPause = () => {
    if (busy || !world) return;
    scene.paused = !scene.paused;
    scene.clearQueuedInput();
    paint();
  };
  button("pause").onclick = () => scene.onPause?.();
  scene.onPrepared = warnings => {
    ready = true;
    if(warnings.length) label += "（" + warnings.length + " 项通用资源使用备用图）";
    paint();
  };
  let last = 0;
  scene.onFrame = () => {
    if (performance.now() - last < 120) return;
    last = performance.now();
    paint();
  };
  new Phaser.Game({
    type: Phaser.CANVAS, parent: game, backgroundColor: "#101b38",
    scale: { mode: Phaser.Scale.RESIZE, width: game.clientWidth, height: game.clientHeight },
    scene: [scene], fps: { target: 60, smoothStep: false }, audio: { noAudio: true }, banner: false,
  });
}
