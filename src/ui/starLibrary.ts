import {toyScope} from "../toy/context";
import {figure05} from "../data/art05";
import {icon05} from "./icons05";
import {v04ChapterHeroPortrait} from "../data/v04LibraryArt";
import { chapterPreview } from "../core/chapterEdition";
import {
  CHAPTER_ENCOUNTERS,
  PRIVATE_CHAPTERS,
  PRIVATE_CHAPTER_HEROES,
  type ChapterHero,
  type ChapterId,
} from "../core/chapterRules";
import { chapterBest, type ChapterProgress } from "../core/chapterProgress";
import type { Run, EnemyId } from "../core/types";
import { FOREST_CHARACTERS } from "../data/characters";
import { FOREST_SKILLS } from "../data/forestSkills";
import {
  MASTERY,
  FOREST_CARDS,
  FOREST_WEAPONS,
  universalIds,
} from "../data/cards/starlight";
import { ENEMIES, ENEMY_BEHAVIORS } from "../data/enemies";
import { mapDefinition } from "../data/maps";
import {
  VISUALS,
  EXPERIMENTAL_VISUALS,
  CAVERN_QA_VISUALS,
  GARDEN_QA_VISUALS,
  CASTLE_QA_VISUALS,
} from "../data/visuals";
import { resourceUrl } from "../services/resourceUrl";
import { forestWeaponIcon } from "./forestWeaponIcons";

const registry = {
  ...VISUALS,
  ...EXPERIMENTAL_VISUALS,
  ...CAVERN_QA_VISUALS,
  ...GARDEN_QA_VISUALS,
  ...CASTLE_QA_VISUALS,
};
const art = (...keys: string[]) => {
  const path = keys.map((k) => registry[k]).find(Boolean);
  return path ? resourceUrl("assets/" + path) : "";
};
const picture = (src: string) => (src ? '<img alt="" src="' + src + '">' : "✦");
const portrait = (h: ChapterHero) => {
  const path=v04ChapterHeroPortrait(h)?.path;
  return path?resourceUrl("assets/"+path):art("forest.portrait." + h, "portrait." + h);
};
const backdrop = (id: ChapterId) => art(mapDefinition(id).preview, "ui.world");
const storageKey =
  (import.meta.env?.VITE_ROGUELAB_TOY==="1"?toyScope("library-"):"starfall-library-v1-") + (chapterPreview() ? "preview" : "release");
const seen = new Set<string>();
try {
  for (const k of JSON.parse(localStorage.getItem(storageKey) || "[]"))
    if (typeof k === "string") seen.add(k);
} catch {}
function remember(keys: string[]) {
  if (chapterPreview()) return;
  const n = seen.size;
  for (const k of keys) seen.add(k);
  if (n !== seen.size)
    try {
      localStorage.setItem(storageKey, JSON.stringify([...seen]));
    } catch {}
}
export function observeRun(s: Run) {
  if (chapterPreview()) return;
  if (!s.environment) return;
  const keys = [
    "map:" + s.environment?.mapId,
    ...Object.keys(s.player.upgrades).map((k) => "card:" + k),
  ];
  for (const e of s.enemies) if (e.bossOrdinal) keys.push("boss:" + e.kind);
  remember(keys);
}
export const campaignDiscovered=(key:string)=>chapterPreview()||seen.has(key);
export function discoveredCard(id: string) {
  remember(["card:" + id]);
}
export function discoveredKill(kind: EnemyId) {
  remember(["enemy:" + kind, "boss:" + kind]);
}
const types = {
  forge: "锻体",
  positive: "常驻",
  negative: "负面",
  instant: "即时",
  "mastery-part": "合成素材",
  "mastery-result": "合成结果",
};
const rarity = { common: "寻常", rare: "稀有", legend: "传说" };
type Entry = {
  name: string;
  tag: string;
  body: string;
  image?: string;
  key?: string;
  hint?: string;
  links?: string[];
  grade?: string;
  type?: string;
};
function catalogue(progress?: ChapterProgress) {
  const groups: Record<string, Entry[]> = {
    少女: [],
    技能: [],
    卡牌: [],
    武器: [],
    怪物: [],
    首领: [],
    地图: [],
    机制: [],
  };
  for (const id of PRIVATE_CHAPTER_HEROES) {
    const c = FOREST_CHARACTERS[id],
      skills = FOREST_SKILLS[id];
    const desc =
      c.desc +
      "\n生命 " +
      c.hp +
      "　无相之力 " +
      c.power +
      "　移速 " +
      c.speed +
      "\n攻速 " +
      c.attackFrequency +
      "　射程 " +
      c.attackRange +
      "　减伤 " +
      Math.round(c.reduction * 100) +
      "%　回复 " +
      c.regen;
    groups.少女.push({
      name: c.name,
      tag: c.role,
      image: picture(portrait(id)),
      body:
        desc +
        "\n\n" +
        skills
          .map((s, i) => "QER"[i] + " · " + s.name + "　" + s.desc)
          .join("\n"),
    });
    groups.武器.push({
      name: c.role.split(" · ")[0] + " · 普攻",
      tag: c.name,
      image: picture(figure05(id,"-face")?resourceUrl("assets/"+figure05(id,"-face")):art("avatar." + id)),
      body: desc,
    });
    skills.forEach((s, i) =>
      groups.技能.push({
        name: s.name,
        tag: c.name + " / " + "QER"[i],
        image: picture(figure05(id)?resourceUrl("assets/v05/skill-"+id+"-"+i+".webp"):art(s.icon)),
        body:
          s.desc +
          "\n冷却时间 " +
          s.cooldown.join(" / ") +
          " 秒" +
          ("base" in s ? "\n基础值 " + s.base?.join(" / ") : "") +
          ("power" in s ? "\n无相之力倍率 " + s.power?.join(" / ") : ""),
      }),
    );
  }
  for (const c of FOREST_CARDS.values()) {
    const links = [
      ...c.requires,
      ...[...FOREST_CARDS.values()]
        .filter((x) => x.requires.includes(c.id))
        .map((x) => x.id),
    ];
    for (const path of Object.values(MASTERY)) {
      if (path.result === c.id) links.push(...path.parts);
      if (path.parts.includes(c.id)) links.push(path.result);
    }
    const row = {
      name: c.name,
      key: "card:" + c.id,
      hint: "首次获得后解锁",
      tag: rarity[c.rarity] + " · " + types[c.category],
      grade: rarity[c.rarity],
      type: types[c.category],
      image: icon05(c.id)??(c.universal ? forestWeaponIcon(c.universal) : undefined),
      body: c.desc + "\n叠加上限 " + (c.maxStacks ?? "不限"),
      links,
    };
    groups.卡牌.push(row);
    if (c.category.startsWith("mastery")) groups.机制.push(row);
  }
  for (const id of universalIds) {
    const w = FOREST_WEAPONS[id];
    groups.武器.push({
      name: w.name,
      tag: "通用 · " + (w.damageType === "attack" ? "普攻" : "技能"),
      key: "card:" + w.card,
      hint: "首次持有后解锁",
      image: icon05(w.card)??forestWeaponIcon(id),
      body:
        FOREST_CARDS.get(w.card)?.desc +
        "\n基础倍率 " +
        w.coefficient +
        "　周期 " +
        w.period +
        " 秒",
    });
  }
  const monsters = new Map<EnemyId, string[]>();
  for (const id of PRIVATE_CHAPTERS) {
    const m = mapDefinition(id),
      bosses = CHAPTER_ENCOUNTERS[id];
    const list = new Set([...m.spawns.map((x) => x.kind), ...m.elite]);
    for (const kind of list)
      monsters.set(kind, [...(monsters.get(kind) ?? []), m.name]);
    const records = progress?.results.filter((r) => r.chapter === id) ?? [];
    groups.地图.push({
      name: m.name,
      key: "map:" + id,
      hint: "进入关卡后解锁",
      tag: "最佳 " + (progress ? chapterBest(progress, id) : 0) + " 星",
      image: picture(backdrop(id)),
      body:
        m.description +
        "\n" +
        m.mechanic +
        "\n首领　" +
        bosses
          .map((b) =>
            [b.leader, ...(b.partner ? [b.partner] : [])]
              .map((k) => ENEMIES[k].name)
              .join(" & "),
          )
          .join(" → ") +
        "\n怪物　" +
        [...list].map((k) => ENEMIES[k].name).join("、") +
        "\n无尽最长生存 " +
        Math.floor(
          Math.max(
            0,
            ...records
              .filter((r) => r.mode === "endless")
              .map((r) => r.seconds),
          ),
        ) +
        " 秒",
    });
    bosses.forEach((b, i) => {
      for (const k of b.partner ? [b.leader, b.partner] : [b.leader]) {
        const e = ENEMIES[k],
          defeated = chapterPreview() || seen.has("enemy:" + k);
        groups.首领.push({
          name: k==="witch"?"黑猫蒂娜":e.name,
          key: "boss:" + k,
          hint: "遭遇首领后解锁",
          tag: m.name + " · 第 " + (i + 1) * 5 + " 波",
          image: picture(figure05(k)?resourceUrl("assets/"+figure05(k)):art(id + ".enemy." + k, "enemy." + k)),
          body:
            ENEMY_BEHAVIORS[k] +
            "\n" +
            (defeated
              ? "基础生命 " + e.hp + "　伤害 " + e.damage + "　移速 " + e.speed
              : "击败后显示基础属性"),
        });
      }
    });
  }
  for (const [k, maps] of monsters) {
    const e = ENEMIES[k];
    if (!e.boss)
      groups.怪物.push({
        name: k==="witch"?"黑猫蒂娜":e.name,
        key: "enemy:" + k,
        hint: "首次击败后解锁",
        tag: maps.join(" · "),
        image: picture(art("enemy." + k, "forest.enemy." + k)),
        body:
          ENEMY_BEHAVIORS[k] +
          "\n基础生命 " +
          e.hp +
          "　伤害 " +
          e.damage +
          "　移速 " +
          e.speed,
      });
  }
  return groups;
}
const el = (id: string) => document.getElementById(id)!;
const known = (e: Entry) => chapterPreview() || !e.key || seen.has(e.key);
export function openBook(progress?: ChapterProgress, host?: HTMLElement) {
  const book = host ? document.createElement("div") : document.createElement("dialog");
  book.className = "starBook";
  book.innerHTML =
    '<header><strong>✧ 星夜图书馆</strong><span></span><button aria-label="关闭图鉴">关闭 ×</button></header><nav></nav><div class="filters"><input type="search" placeholder="搜索名称或效果" aria-label="搜索图鉴"><select aria-label="收集状态"><option>全部状态</option><option>已解锁</option><option>未解锁</option></select></div><div class="pages"><section></section><article></article></div>';
  (host??document.body).append(book);
  if(book instanceof HTMLDialogElement){
    book.onclose=()=>book.remove();
    book.querySelector("button")!.onclick=()=>book.close();
  }else{
    book.classList.add("starBookEmbedded");
    book.querySelector("button")!.remove();
  }
  const groups = catalogue(progress),
    nav = book.querySelector("nav")!,
    input = book.querySelector("input")!,
    state = book.querySelector("select")!,
    list = book.querySelector("section")!,
    detail = book.querySelector("article")!;
  let tab = "少女";
  function filter(title: string, options: string[]) {
    const select = document.createElement("select");
    select.ariaLabel = title;
    select.add(new Option(title, ""));
    for (const o of options) select.add(new Option(o, o));
    state.parentElement!.append(select);
    select.onchange = paint;
    return select;
  }
  const grade = filter("全部稀有度", Object.values(rarity)),
    type = filter("全部类型", Object.values(types));
  function select(e: Entry, b: HTMLButtonElement) {
    list.querySelector("[aria-current]")?.removeAttribute("aria-current");
    b.setAttribute("aria-current", "true");
    detail.innerHTML = known(e) && e.image ? e.image : "";
    const title = document.createElement("h3"),
      p = document.createElement("p");
    title.textContent = e.name;
    p.textContent = e.tag + "\n\n" + (known(e) ? e.body : e.hint);
    detail.append(title, p);
    const img = detail.querySelector("img");
    if (img) {
      const zoom = document.createElement("button");
      zoom.textContent = "放大鉴赏";
      zoom.onclick = () => {
        if(host){ img.classList.toggle("starBookImageExpanded");zoom.textContent=img.classList.contains("starBookImageExpanded")?"缩小图像":"放大鉴赏";return; }
        const view = document.createElement("dialog");
        view.className = "artView";
        view.append(img.cloneNode());
        view.onclick = () => view.close();
        view.onclose = () => view.remove();
        document.body.append(view);
        view.showModal();
      };
      detail.append(zoom);
    }
    if (known(e))
      for (const k of e.links ?? []) {
        const link = document.createElement("button");
        link.textContent = "关联 · " + (FOREST_CARDS.get(k)?.name ?? k);
        link.onclick = () => change("卡牌", "card:" + k);
        detail.append(link);
      }
    detail.scrollTop = 0;
  }
  function paint(key?: unknown) {
    const all = groups[tab],
      q = input.value.trim().toLowerCase();
    book.querySelector("header span")!.textContent =
      (chapterPreview() ? "开发版 · " : "") +
      all.filter(known).length +
      " / " +
      all.length;
    list.replaceChildren();
    detail.textContent = "没有匹配的条目";
    for (const e of all) {
      if (
        (state.selectedIndex === 1 && !known(e)) ||
        (state.selectedIndex === 2 && known(e)) ||
        (grade.value && grade.value !== e.grade) ||
        (type.value && type.value !== e.type) ||
        !(e.name + e.tag + (known(e) ? e.body : "")).toLowerCase().includes(q)
      )
        continue;
      const b = document.createElement("button");
      b.innerHTML = known(e) ? e.image || "✦" : "◇";
      const label = document.createElement("span");
      label.textContent = e.name + "\n" + e.tag;
      b.append(label);
      b.onclick = () => select(e, b);
      list.append(b);
      if (
        list.childElementCount === 1 ||
        (typeof key === "string" && key === e.key)
      )
        select(e, b);
    }
    list.scrollTop = 0;
    if (typeof key === "string")
      list
        .querySelector("[aria-current]")
        ?.scrollIntoView({ block: "nearest" });
  }
  function change(name: string, key?: string) {
    tab = name;
    input.value = grade.value = type.value = "";
    state.selectedIndex = 0;
    grade.hidden = type.hidden = tab !== "卡牌";
    for (const b of Array.from(nav.querySelectorAll("button")))
      b.setAttribute("aria-pressed", String(b.textContent === tab));
    paint(key);
  }
  for (const name of Object.keys(groups)) {
    const b = document.createElement("button");
    b.textContent = name;
    b.onclick = () => change(name);
    nav.append(b);
  }
  input.oninput = state.onchange = paint;
  if(book instanceof HTMLDialogElement)book.showModal();
  change(tab);
  return ()=>book.remove();
}
export function mountCamp(camp: HTMLElement) {
  document.documentElement.classList.add("starEdition");
  const maps = el("chapter-maps"),
    heroes = el("chapter-heroes"),
    modes = el("chapter-standard").parentElement!,
    actions = el("chapter-start").parentElement!;
  const title = document.querySelector("main > h1")!;
  title.textContent = "星夜少女弹幕录";
  const pane = document.createElement("div");
  pane.className = "starPane";
  const top = document.createElement("nav");
  top.className = "starTop";
  const info = document.createElement("details");
  info.innerHTML = "<summary>远征规则与存档</summary>";
  info.append(camp.querySelector("p")!, el("chapter-mode-scope"));
  if (chapterPreview())
    info.querySelector("p")!.firstChild!.textContent =
      "开发版 · 全关卡、无尽、图鉴与天赋已开放。战绩与正式版分开保存。 ";
  const [a, b] = Array.from(camp.querySelectorAll(":scope > h2"));
  a.textContent = "章节选择";
  b.textContent = "角色选择";
  pane.append(modes, a, maps, b, heroes, actions);
  camp.prepend(top, pane);
  camp.append(info);
  const badge = document.createElement("small");
  badge.className = "starBadge";
  badge.textContent = chapterPreview() ? "开发版 · 全解锁" : "正式远征";
  top.append(badge);
  const heroArt = document.createElement("img");
  heroArt.className = "starPortrait";
  heroArt.alt = "";
  camp.prepend(heroArt);
  let progress: ChapterProgress | undefined;
  function add(name: string, fn: () => void) {
    const btn = document.createElement("button");
    btn.textContent = name;
    btn.onclick = fn;
    top.append(btn);
  }
  add("✧ 图鉴", () => openBook(progress));
  for (const [name, id] of [
    ["天赋", "chapter-talents"],
    ["设置", "chapter-desktop-keyboard"],
    ["记录", "chapter-records"],
  ])
    add(name, () => {
      const panel = el(id);
      if (panel instanceof HTMLDetailsElement) panel.open = true;
      panel.scrollIntoView({ block: "start" });
      panel.tabIndex = -1;
      panel.focus({ preventScroll: true });
    });
  for (const id of PRIVATE_CHAPTERS)
    el("chapter-map-" + id).style.setProperty(
      "--preview",
      'url("' + backdrop(id) + '")',
    );
  for (const h of PRIVATE_CHAPTER_HEROES) {
    const btn = el("chapter-hero-" + h);
    btn.title = btn.textContent!;
    btn.ariaLabel = btn.title;
    btn.textContent = btn.title.split(" · ").pop()!;
    btn.style.setProperty("--face", 'url("' + art("avatar." + h) + '")');
  }
  const back = document.createElement("button");
  back.className = "starBack";
  back.textContent = "↑ 返回选关";
  back.onclick = () => window.scrollTo(0, 0);
  camp.append(back);
  let current = "";
  return (hero: ChapterHero, chapter: ChapterId, p?: ChapterProgress) => {
    progress = p;
    maps.ariaLabel = "当前章节 · " + mapDefinition(chapter).name;
    if (current !== hero) {
      current = hero;
      camp.dataset.hero = hero;
      heroArt.hidden = hero === "ranger";
      heroArt.src = portrait(hero);
    }
  };
}
