import {
  blank,
  paths,
  cost,
  level,
  prerequisite,
  talents,
  type Progress,
  type Talent,
} from "../core/campaign";
import type { Profile } from "../core/types";
import "./talentTree.css";

const tracks = Object.entries(paths);
const total = Object.values(talents).reduce((sum, t) => sum + t[1], 0);
const colors = ["#ffcf79", "#c7adff", "#83e6cd"];

// One stroke drawing per talent, in a 24 × 24 view box.
const glyphs: Record<Talent, string> = {
  rapid: "M3 7l6 5-6 5m7-10 6 5-6 5m7-10 5 5-5 5",
  precision: "M12 2l8 10-8 10-8-10ZM12 6v12M4 12h16",
  capital: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 6l4 6-4 6-4-6Z",
  bounty:
    "M19 12a7 7 0 1 1-7-7M12 12l9-9m-5 5V4l3-2v3h3l-2 3ZM9 11a3 3 0 1 0 4 4",
  interest:
    "M3 9c0-4 13-4 13 0s-13 4-13 0Zm0 0v8c0 3 9 4 12 2m-12-6c0 2 6 3 9 2m4-6v3m3-8v5m-2.5-2.5h5M18 13v6m-3-3h6",
  trophy:
    "M6 4h12v4q0 7-6 8-6-1-6-8ZM6 6H2q0 6 6 7M18 6h4q0 6-6 7m-4 3v4m-4 1h8",
  body: "M12 21 4 13C-3 5 7 0 12 7c5-7 15-2 8 6Z M6 12h3l2-3 2 6 2-3h3",
  discount: "M4 8v8m3-11v14m10-14v14m3-11v8M2 12h20",
  fortune: "M12 2 4 7l-1 8 9 7 9-7-1-8ZM4 7l8 5 8-5M12 12v10m-5-9 2 2m6 1 2-2",
  breath: "M3 8h9a3 3 0 1 0-3-3M2 12h17a3 3 0 1 0-3-3M4 16h9a3 3 0 1 1-3 3",
  study: "M12 7Q7 4 2 5v14q5-1 10 2 5-3 10-2V5q-5-1-10 2v14M5 10l4 1m6 0 4-1",
  draw: "M3 10a9 9 0 0 1 16-4l2 3m0-5v5h-5M21 14a9 9 0 0 1-16 4l-2-3m0 5v-5h5M12 9l2 3-2 3-2-3Z",
  rewrite:
    "M3 21 6 12 18 2l4 4-10 12ZM6 12l6 6m-9 3 5-5M3 4h6M6 1v6m10 13h6m-3-3v6",
  magnet: "M4 4h5v10a3 3 0 0 0 6 0V4h5v10a8 8 0 0 1-16 0ZM4 9h5m6 0h5",
  power: "M7 14 17 4l4-1-1 5-10 9M5 12l7 7m-4-3-5 5m-1-2 3 3M4 4v5M2 6h5",
  smith: "M5 4h12l5 5-5 3-4-4-5 1ZM12 9l-8 9 3 3 8-10",
  arsenal:
    "M3 3l5 1 12 16m-5-1 5-5M3 3l1 5 6 5M21 3l-5 1-4 5m9-6-1 5-3 4M4 20l5-6m-5 0 5 5",
  salvage:
    "M12 2C13 7 5 8 8 14q1-4 4-5c-1 4 5 4 5 8q3-2 2-7c6 15-18 16-16 3Q4 7 12 2Z",
  speed: "M3 21 16 8M6 18C4 9 10 3 21 3l-1 8-6 2 4 1q-4 5-12 4Z",
  crit: "M2 12Q12-3 22 12 12 27 2 12ZM12 8l3 4-3 4-3-4Z",
  omen: "M12 2l2.5 7 7.5 3-7.5 3L12 22l-2.5-7L2 12l7.5-3ZM4 3v4M2 5h4m12 14h4m-2-2v4",
  haste: "M14 2 4 14h7l-1 8 10-13h-8Z",
  affinity: "M10 8a6 6 0 1 0 0 8M14 8a6 6 0 1 1 0 8M12 8l3 4-3 4-3-4Z",
  ritual: "M12 2 2 19h20Zm0 5-8 14m8-14 8 14M6 12h12m-6 3v6",
  sacrifice:
    "M20 16A9 9 0 1 1 9 4q-3 13 11 12ZM17 2l1 4 4 1-4 2-1 4-2-4-4-2 4-1Z",
  oracle:
    "M6 18h12l2 3H4Zm13-8a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM12 6l1 3 3 1-3 1-1 3-1-3-3-1 3-1Z",
  renew: "M12 22V10m0 9Q3 19 3 9q9 0 9 10Zm0-6q0-10 9-10 0 10-9 10Z",
  shield: "M12 2 3 6q0 12 9 16 9-4 9-16ZM12 6v12M7 9h10",
  rescue:
    "M12 2Q11 8 6 10C-4 22 22 28 20 12l-4 2q1-7-4-12ZM12 13q-7 8 0 9 7-1 0-9Z",
  aegis: "M2 16h20M6 16a6 6 0 0 1 12 0M12 3v4m-9 0 3 3m15-3-3 3M5 20h14",
};
function icon(key: Talent) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="${glyphs[key]}"/></svg>`;
}
function status(p: Progress, key: Talent) {
  const rank = level(p.ranks, key),
    max = talents[key][1],
    parent = prerequisite(key);
  const fee = cost(key, p.ranks);
  const locked = parent && !level(p.ranks, parent);
  const state =
    rank === max
      ? "full"
      : locked
        ? "locked"
        : p.dust >= fee
          ? "ready"
          : "short";
  return { rank, max, fee, parent, state };
}
function node(p: Progress, key: Talent, selected: Talent) {
  const { rank, max, state, parent, fee } = status(p, key);
  const [title, , desc] = talents[key];
  const label =
    state === "locked"
      ? "需" + talents[parent!][0] + " 1 级"
      : state === "full"
        ? "已满级"
        : fee + " 星尘";
  const mark =
    state === "locked"
      ? '<i class="node-lock"></i>'
      : state === "full"
        ? "✓"
        : state === "ready"
          ? "+"
          : "";
  return `<button class="star-node ${state} ${rank ? "lit" : ""}" data-action="inspect-${key}" aria-pressed="${selected === key}" aria-label="${title} ${rank}/${max}，${label}，${desc}">
    <span class="node-orb">${icon(key)}${mark ? `<span>${mark}</span>` : ""}</span>
    <span>${title}</span><small>${rank}/${max}</small></button>`;
}
function detail(p: Progress, selected: Talent, confirm: boolean) {
  if (confirm)
    return `<div><strong>重置全部天赋？</strong><p>地图、战绩和进行中的远征都会保留。</p></div>
    <div class="tree-actions"><button data-action="tree">取消</button><button class="primary" data-action="refund">确认返还 ${p.spent} 星尘</button></div>`;
  const { rank, max, fee, state, parent } = status(p, selected);
  const [title, , desc] = talents[selected];
  const route = [selected];
  for (let prev = parent; prev; prev = prerequisite(prev)) route.unshift(prev);
  const path = route.map((k) => talents[k][0]).join(" → ");
  const next = route.find((k) => !level(p.ranks, k)) || selected;
  const action =
    state === "locked"
      ? `<button data-action="jump-${next}">先点亮「${talents[next][0]}」</button>`
      : `<button class="primary" data-action="learn-${selected}" ${state === "ready" ? "" : "disabled"}>${
          state === "full"
            ? "✦ 已满级"
            : (rank ? "升级" : "点亮") + " · " + fee + " 星尘"
        }</button>`;
  return `<div class="tree-info"><strong>${title} <small>${rank}/${max}</small></strong>
    <span>${max > 1 ? "每级 · " : ""}${desc}</span>
    <small>${parent ? path : "起始天赋"}${state === "locked" ? "　·　需" + talents[parent!][0] + " 1 级　·　" + fee + " 星尘" : ""}</small></div>
    <div class="tree-actions">${state === "short" ? `<small>还差 ${fee - p.dust} 星尘</small>` : ""}${action}</div>`;
}
export function skillTree(profile: Profile, selected: Talent, confirm = false) {
  const p = profile.progress || blank();
  const ranks = Object.values(p.ranks).reduce((a, b) => a + b, 0);
  const current = tracks.findIndex(([, { trunk, left, right }]) =>
    [...trunk, ...left, ...right].some((k) => k === selected),
  );
  const center = tracks.length * 50;
  const lines = tracks
    .map(([, { trunk: ids }], i) => {
      const x = i * 100 + 50;
      return `<path d="M${center} 12 C${center} 37 ${x} 14 ${x} 60" stroke="${colors[i]}" opacity="${i === current || level(p.ranks, ids[0]) ? 1 : 0.45}"/>`;
    })
    .join("");
  return `<main class="page talent">
    <div class="tree-heading"><h2>星轨天赋</h2><span>✦ 星尘 ${p.dust}</span><small>已投入 ${p.spent}　·　${ranks} / ${total} 级</small>
      <button data-action="reset-tree" ${p.spent ? "" : "disabled"}>免费重置</button><button data-action="home">返回营地</button></div>
    <div class="constellation" style="--tracks:${tracks.length}">
      <div class="tree-crown" aria-hidden="true">
        <svg viewBox="0 0 ${center * 2} 60" preserveAspectRatio="none" fill="none">${lines}</svg>
        <span>✦</span>
      </div>
      <div class="tree-tracks">${tracks
        .map(
          (
            [
              name,
              {
                trunk: [root],
              },
            ],
            i,
          ) =>
            `<button style="--tint:${colors[i]}" data-action="track-${root}" aria-pressed="${current === i}">${name}</button>`,
        )
        .join("")}</div>
      <svg class="track-link" viewBox="0 0 ${center * 2} 24" preserveAspectRatio="none" aria-hidden="true">
        <path d="M${current * 100 + 50} 0 C${current * 100 + 50} 18 ${center} 6 ${center} 24" fill="none" stroke="${colors[current]}" stroke-width="2" vector-effect="non-scaling-stroke"/>
      </svg>
      <div class="tree-canopy">${tracks
        .map(([name, { trunk, left, right }], i) => {
          const lane = (items: readonly Talent[]) =>
            items
              .map(
                (k, j) =>
                  `${j ? `<div class="tree-stem ${edge(k)}"></div>` : ""}${node(p, k, selected)}`,
              )
              .join("");
          const edge = (k: Talent) =>
            level(p.ranks, k)
              ? "lit"
              : level(p.ranks, prerequisite(k)!)
                ? "open"
                : "";
          return `<section aria-label="${name}" class="tree-limb ${current === i ? "current" : ""}" style="--tint:${colors[i]}">
          ${lane(trunk)}
          <svg class="tree-fork" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
            <path class="${edge(left[0])}" d="M50 0 C50 16 25 12 25 30"/>
            <path class="${edge(right[0])}" d="M50 0 C50 16 75 12 75 30"/>
          </svg>
          <div class="tree-leaves"><div class="tree-lane">${lane(left)}</div><div class="tree-lane">${lane(right)}</div></div>
        </section>`;
        })
        .join("")}</div>
      <div class="tree-key"><span>＋ 可升级</span><span>✓ 已满级</span><span>前置 1 级解锁，两路均可点满</span></div>
    </div>
    <div class="tree-detail" aria-live="polite">${detail(p, selected, confirm)}</div>
    <p class="tree-help">全角色共享，下次新开局生效。击败敌人、首领或获得新星级，可在结算时领取星尘。</p>
  </main>`;
}
