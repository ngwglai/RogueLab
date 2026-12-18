import {
  route,
  level,
  rating,
  payout,
  blank,
  cost,
  branches,
  talents,
  prerequisite,
  available,
} from "../core/campaign";
import { batchSize, price, ready } from "../core/market";
import { catalogue, recipes } from "../data/contracts";
import { WEAPONS } from "../data/content";
import { detail } from "../data/cards/descriptions";
import { MAPS, type MapId } from "../data/maps";
import type { Profile, Run, WeaponId } from "../core/types";
import { GROWTH_RULES } from "../data/growth";
const btn = (id: string, label: string, disabled = false) =>
  `<button data-action="${id}" ${disabled ? "disabled" : ""}>${label}</button>`;
export const stars = (n: number) => "★".repeat(n) + "☆".repeat(3 - n);
export function mapLabel(p: Profile, id: MapId, mode: Run["mode"]) {
  const i = route.indexOf(id);
  return `<b class="chapter">0${i + 1} · ${stars(p.progress?.stars[id] || 0)} · ${available(p, id, mode) ? ["启程", "进阶", "险境", "极限"][i] : mode === "endless" ? "本关三星开启" : "通关" + MAPS[route[i - 1]].name + "开启"}</b>`;
}
export function skillTree(p: Profile, confirm = false) {
  const q = p.progress || blank();
  const ranks = Object.values(q.ranks).reduce((a, b) => a + b, 0);
  return `<main class="page talent"><div class="page-heading"><div><div class="eyebrow">星尘 ${q.dust}　·　已投入 ${q.spent}　·　${ranks} / ${Object.values(talents).reduce((a, b) => a + b[1], 0)} 级</div><h2>星轨天赋</h2></div>${btn("home", "返回营地")}</div>
 <p>每条星轨从左到右点亮，前置 1 级即可。效果按每级显示，全部可点满，全角色共享。下次新开局生效。</p>
 <p>击败敌人、挑战首领和获得新星级都能在结算时获得星尘。重置保留地图与战绩。</p>
 ${confirm ? btn("refund", "确认返还 " + q.spent + " 星尘") + btn("tree", "取消") : btn("reset-tree", "免费重置 · 返还 " + q.spent, !q.spent)}
 ${Object.entries(branches)
   .map(
     ([name, ids]) =>
       `<section class="branch"><h3>${name}</h3><div class="star-grid">${ids
         .map((k) => {
           const [title, max, desc] = talents[k],
             n = level(q.ranks, k),
             prev = prerequisite(k),
             fee = cost(k, q.ranks),
             locked = prev && !level(q.ranks, prev);
           return btn(
             "learn-" + k,
             `<b>${title} · ${n}/${max}</b><span>${desc}</span><small>${n === max ? "✦ 已圆满" : locked ? "需 " + talents[prev!][0] + " 1 级" : fee + " 星尘"}</small>`,
             n === max || locked || q.dust < fee,
           );
         })
         .join("")}</div></section>`,
   )
   .join("")}</main>`;
}
export type Tab = "forge" | "weapon" | "pact";
export function shop(s: Run, tab: Tab) {
  const a = s.journey!,
    fee = price(s);
  const batch = batchSize(s);
  const grid =
    tab === "weapon"
      ? (Object.keys(WEAPONS) as WeaponId[])
          .map((id) => {
            const w = WEAPONS[id],
              lv = s.player.weapons[id] || 0,
              full = lv >= GROWTH_RULES.weaponMax;
            return btn(
              "buy-" + id,
              `<b>${w.name} · ${lv} 阶</b><span>${w.desc}</span><small>${detail(s, "weapon_" + id)}</small><strong>${full ? "已进化" : (lv ? "强化" : "购入") + " · " + price(s, id) + " 金"}</strong>`,
              full || a.gold < price(s, id),
            );
          })
          .join("")
      : tab === "forge"
        ? a.offers
            .map(({ id, layers }, i) => {
              const u = catalogue.find((u) => u.id === id)!;
              return `<div class="tier-${layers}">${btn("forge-" + i, `<b>${u.name} ×${layers}</b><span>${u.desc}</span><small>持有 ${s.player.upgrades[id] || 0} → ${(s.player.upgrades[id] || 0) + layers} 层</small><strong>锻体 · ${fee} 金</strong>`, a.gold < fee)}
   ${a.ranks.rewrite ? btn("swap-" + i, a.changed.includes(i) ? "本位已换" : "免费换一张", a.changed.includes(i)) : ""}</div>`;
            })
            .join("")
        : recipes
            .map((r, i) => {
              const done = a.fused.includes(i);
              return btn(
                "fuse-" + i,
                `<b>${r.name}</b>${r.pair.map((id) => "<span>" + (done || s.player.upgrades[id] ? "✓ " : "○ ") + catalogue.find((x) => x.id === id)!.name + "</span>").join("")}<small>${r.effect}</small><strong>${done ? "✦ 已合成" : ready(s, i) ? "消耗两张契约合成" : "尚缺契约"}</strong>`,
                !ready(s, i),
              );
            })
            .join("");
  return `<div class="star-shop"><div class="shop-head"><h2>星铺 · ${a.gold} 金</h2>${btn("resume", "返回战斗")}</div>
 <div class="shop-nav">${(["forge", "weapon", "pact"] as const).map((k, i) => btn("tab-" + k, ["锻体", "武器", "契约合成"][i] + (i === 2 && recipes.some((_, i) => ready(s, i)) ? " ✦" : ""), k === tab)).join("")}</div>
 <p>${tab === "forge" ? "已锻体 " + a.rolls + " 次 · 任选一张，购买或换波后刷新。下次价格逐步上涨至上限。" : tab === "weapon" ? "初始武器之外，所有武器均在此购买。三阶获得进化。" : "从升级抽选收集配对契约，合成后保留收益并移除代价。普通诅咒需单独净化。"}</p>
 <div class="star-grid">${grid}</div>
 ${tab === "forge" && batch.count > 1 ? btn("batch-5", "连续锻体 ×" + batch.count + " · " + batch.total + " 金（自动选最高层，同层取左）") : ""}
 <div class="shop-log" role="status">${(s.fate?.log.at(-1) || "").replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</div>
 <p>击杀获得金币与经验。${s.mode === "standard" ? "普通波 36 秒，首领波 55 秒，坚持 20 波通关。" : ""}${s.mode === "endless" ? "无尽共鸣 · 当前锻体与合成提供 " + (1 + (a.rolls / 25) ** 2 * (1 + a.fused.length * 0.5)).toFixed(2) + " 倍伤害。" : ""}</p>
 </div>`;
}
export function summary(s: Run, p: Profile) {
  if (!s.journey) return "";
  const n = rating(s),
    j = s.journey,
    id = s.environment!.mapId,
    next = route[route.indexOf(id) + 1];
  const best = Math.max(n, p.progress?.stars[id] || 0);
  return `<section class="scorecard"><b>${MAPS[id].name} · ${s.mode === "standard" ? stars(n) : "无尽星夜"}　+ ${p.records.find((r) => r.id === s.recordId + "-" + s.mode)?.dust ?? payout(s, p.progress || blank())} 星尘</b>
 <p>${s.mode === "standard" ? `生存 ${n ? "✓" : "未达标"} · 首领 ${s.stats.bosses}/4 · 死亡 ${s.revival!.deaths} 次 · 最佳 ${stars(best)}<br>${best && next ? MAPS[next].name + " 已开放 · " : ""}${best === 3 ? "本关无尽已开启" : "同局通关、全击破且无死亡开启无尽"}` : "击杀 " + s.stats.kills + " · 首领 " + s.stats.bosses}</p>
 锻体 ${j.rolls} 次 · 余金 ${j.gold} · ${j.fused.map((i) => recipes[i].name).join(" / ") || "未合成契约"}</section>`;
}
