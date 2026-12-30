import "./chapterTalentAtlas.css";
import { prerequisite } from "../core/campaign";
import { chapterTalentPath, type ChapterForestTalent, type ChapterForestTrack } from "../core/chapterForestTalents";
import { glyph } from "./chapterProgressArt";

type Row = ReturnType<typeof chapterTalentPath>[number];
type Rows = Readonly<Record<ChapterForestTrack, readonly Row[]>>;
const tracks = ["expedition", "armament", "guardian"] as const;
const meta = {
  expedition: { title: "远征", guide: "收益与成长", numeral: "I", list: "chapter-talent-list" },
  armament: { title: "武装", guide: "武器与攻势", numeral: "II", list: "chapter-talent-armament-list" },
  guardian: { title: "守护", guide: "生存与支援", numeral: "III", list: "chapter-talent-guardian-list" },
} as const;
const stateText = { learned: "已满级", locked: "未解锁", unfunded: "星尘不足", ready: "可升级" } as const;
const svgNS = "http://www.w3.org/2000/svg";
const mounts = new WeakMap<HTMLDetailsElement, ReturnType<typeof mount>>();

export function paintChapterTalentAtlas(host: HTMLDetailsElement, rows: Rows, preview: boolean) {
  let paint = mounts.get(host);
  if (!paint) { paint = mount(host); mounts.set(host, paint); }
  paint(rows, preview);
}

function mount(host: HTMLDetailsElement) {
  const doc = host.ownerDocument;
  function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", label = "") {
    const element = doc.createElement(tag);
    if (cls) element.className = cls;
    if (label) element.textContent = label;
    return element;
  }
  const byId = (id: string) => doc.getElementById(id)!;
  const reset = byId("chapter-talent-reset"), confirmation = byId("chapter-talent-confirmation");
  const info = el("div", "ct-summary"), actionBar = el("div", "ct-actions");
  info.append(byId("chapter-talent-balance"), byId("chapter-talent-scope"));
  const jump = el("nav", "ct-jump");
  jump.setAttribute("aria-label", "快速跳至天赋分支");
  const heading = el("div", "ct-heading");
  heading.append(el("span", "ct-eyebrow", "CONSTELLATIONS"), el("h2", "", "三系星轨"),
    el("p", "", "沿连线由上至下点亮天赋。选择任一节点，即可查看效果、等级与所需星尘。"));
  const header = el("div", "ct-header");
  header.append(heading, info);
  const forest = el("div", "ct-forest");
  const actionsHome = el("div", "ct-confirm-home");
  actionBar.append(jump, reset); actionsHome.append(confirmation);
  const dialog = el("dialog", "ct-detail");
  dialog.setAttribute("aria-labelledby", "ct-detail-name");
  const close = el("button", "ct-close", "关闭"); close.type = "button";
  const detailBody = el("div", "ct-detail-body");
  dialog.append(close, detailBody);
  host.classList.add("ct-atlas");

  type Entry = {row: Row; track: ChapterForestTrack; inspect: HTMLButtonElement; train: HTMLButtonElement};
  const entries = new Map<ChapterForestTalent, Entry>();
  const sections = tracks.map(track => {
    const definition = meta[track], list = byId(definition.list);
    const section = el("section", "ct-track"); section.dataset.track = track;
    const title = el("h3", "", definition.title);
    title.id = "ct-title-" + track; title.tabIndex = -1; section.setAttribute("aria-labelledby", title.id);
    const sub = el("span", "ct-kicker", definition.guide);
    const sequence = el("span", "ct-numeral", definition.numeral);
    sequence.setAttribute("aria-hidden", "true");
    const count = el("small", "ct-count");
    const head = el("header", "ct-track-head");
    head.append(sequence, title, sub, count);
    const graphic = el("div", "ct-graph");
    const edges = doc.createElementNS(svgNS, "svg");
    edges.setAttribute("aria-hidden", "true"); edges.setAttribute("class", "ct-edges");
    list.classList.add("ct-nodes"); list.setAttribute("aria-labelledby", title.id);
    graphic.append(edges, list); section.append(head, graphic); forest.append(section);
    const go = el("button", "", definition.title); go.type = "button";
    go.setAttribute("aria-label", "跳至" + definition.title + "天赋");
    go.onclick = () => { title.scrollIntoView({ block: "start" }); title.focus({ preventScroll: true }); };
    jump.append(go);
    return {track, list, graphic, edges, count};
  });
  host.replaceChildren(host.querySelector("summary")!, header, actionBar, actionsHome, forest, dialog);
  let selected: ChapterForestTalent | undefined;
  let preview = false;

  function renderDetail() {
    const entry = selected && entries.get(selected);
    if (!entry) return;
    const {row, track, train} = entry;
    const name = el("h3", "", row.name); name.id = "ct-detail-name";
    const art = el("span", "ct-detail-icon"); art.innerHTML = glyph(row.key, "talent");
    const cap = el("div", "ct-detail-cap");
    cap.append(art, el("small", "ct-eyebrow", meta[track].title + "　/　" + row.branch), name);
    const facts = el("dl", "ct-facts");
    const fact = (key: string, value: string) => facts.append(el("dt", "", key), el("dd", "", value));
    fact("等级", row.rank + " / " + row.max + "　·　" + stateText[row.state]);
    fact("前置", row.previous ? row.previous + "　Lv. 1" : "无 · 可从此起步");
    fact("升级", row.state === "learned" ? (preview ? "开发预览中已满级" : "已达最高等级") : row.fee + " 星尘 / 下一级");
    const effect = el("p", "ct-effect", (row.max > 1 ? "每级：" : "") + row.effect);
    train.classList.add("ct-train");
    train.textContent = row.state === "ready" ? "点亮 · " + row.fee + " 星尘" : stateText[row.state];
    detailBody.replaceChildren(cap, effect, facts, train);
    if (confirmation.parentElement !== dialog) dialog.append(confirmation);
    dialog.dataset.track = track;
  }

  function dismiss() {
    if (!confirmation.hidden) {
      const cancel = doc.getElementById("chapter-talent-cancel") as HTMLButtonElement | null;
      if (!cancel || cancel.disabled) return;
      cancel.click(); // use the existing confirmation transaction, never silently abandon it
    }
    dialog.close();
    actionsHome.append(confirmation);
    if (selected) entries.get(selected)?.inspect.focus({ preventScroll: true });
  }
  close.onclick = dismiss;
  dialog.addEventListener("cancel", event => { event.preventDefault(); dismiss(); });

  // The lists themselves own the layout and contribute their full intrinsic height to the
  // page. The SVG only annotates already-laid-out cards, never constraining their bounds.
  function draw() {
    for (const {track, graphic, edges} of sections) {
      const box = graphic.getBoundingClientRect();
      if (!box.width || !box.height) continue;
      const paths: SVGPathElement[] = [];
      for (const entry of entries.values()) {
        if (entry.track !== track) continue;
        const key = prerequisite(entry.row.key);
        const parent = key && entries.get(key);
        if (!parent) continue;
        const p = parent.inspect.getBoundingClientRect(), q = entry.inspect.getBoundingClientRect();
        const x1 = p.left + p.width / 2 - box.left, x2 = q.left + q.width / 2 - box.left;
        const y1 = p.bottom - box.top, y2 = q.top - box.top, mid = (y1 + y2) / 2;
        const path = doc.createElementNS(svgNS, "path");
        path.setAttribute("d", "M" + x1 + "," + y1 + " C" + x1 + "," + mid + " " + x2 + "," + mid + " " + x2 + "," + y2);
        path.dataset.edge = key + "-" + entry.row.key;
        path.dataset.lit = String(parent.row.rank > 0);
        paths.push(path);
      }
      edges.replaceChildren(...paths);
    }
  }
  let frame = 0;
  function scheduleDraw() {
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; draw(); });
  }
  const observer = new ResizeObserver(scheduleDraw);
  for (const {graphic} of sections) observer.observe(graphic);
  host.addEventListener("toggle", scheduleDraw);

  return (rows: Rows, isPreview: boolean) => {
    preview = isPreview;
    const focusId = (doc.activeElement as HTMLElement | null)?.id;
    entries.clear();
    for (const {track, list, count} of sections) {
      const depths = new Map<ChapterForestTalent, number>();
      const depth = (key: ChapterForestTalent): number => {
        const known = depths.get(key);
        if (known) return known;
        const parent = prerequisite(key);
        const result = parent ? depth(parent) + 1 : 1;
        depths.set(key, result);
        return result;
      };
      count.textContent = rows[track].length + " 节点";
      for (const [i, row] of rows[track].entries()) {
        const item = list.children[i] as HTMLLIElement;
        const train = item.querySelector("button")!;
        const inspect = el("button", "ct-node"); inspect.id = "cp-node-" + row.key; inspect.type = "button";
        inspect.setAttribute("aria-haspopup", "dialog");
        inspect.setAttribute("aria-label", row.name + "，" + row.rank + "/" + row.max + "级，" + stateText[row.state]);
        const icon = el("span", "ct-node-icon"); icon.innerHTML = glyph(row.key, "talent");
        const labels = el("span", "ct-node-labels");
        labels.append(el("strong", "", row.name), el("small", "", row.rank + "/" + row.max + " · " + stateText[row.state]));
        inspect.append(icon, labels);
        const entry = {row, track, inspect, train};
        entries.set(row.key, entry);
        inspect.onclick = () => {
          selected = row.key; renderDetail(); dialog.showModal(); close.focus();
        };
        item.style.gridRow = String(depth(row.key));
        item.dataset.node = row.key; item.dataset.state = row.state;
        item.dataset.invested = String(row.rank > 0); item.replaceChildren(inspect);
      }
    }
    if (dialog.open) renderDetail();
    const focus = focusId && doc.getElementById(focusId);
    if (focus instanceof HTMLElement && host.contains(focus) &&
      !(focus instanceof HTMLButtonElement && focus.disabled)) focus.focus({preventScroll:true});
    scheduleDraw();
  };
}
