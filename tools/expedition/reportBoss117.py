"""Summarize the public-simulation lab, not player telemetry. Only confirmed lethal events are kills."""

import argparse
import csv
import json
import statistics
from pathlib import Path

NAMES = {
    "warden": "古木守望",
    "wolfKing": "狼群之王",
    "witch": "黑猫蒂娜（蚀月女巫）",
    "flora": "森之精灵·芙萝拉",
    "titan": "星骸巨像",
    "alice": "晶铠骑士·艾莉丝",
    "narlie": "双生镜灵·奈莉茜",
    "noya": "双生镜灵·诺娅",
    "twins": "双生镜灵（两人全部击杀）",
    "crystalQueen": "水晶女王·克莉丝缇娜",
    "mimi": "糖果魔女·蜜蜜",
    "pudding": "贪食公主·布丁",
    "nicole": "发条兔少女·妮可",
    "aili": "人偶师·爱莉",
    "eina": "幽灵画师·绘奈",
    "shion": "幽冥乐师·希音",
    "mia": "镜中少女·米娅",
    "selena": "永夜女王·塞蕾娜",
}
MAPS = {"forest": "森林", "cavern": "洞窟", "garden": "庭院", "castle": "城堡"}


LABELS = {
    "baseline": "V1.16 满天赋",
    "natural": "本轮满天赋",
    "earned-baseline": "V1.16 正式新档",
    "earned": "本轮正式新档",
    "garden-extra": "独立庭院种子",
    "duel-60hz": "60Hz 定额交叉检查",
}
HEROES = {
    "ranger": "莉芙（游侠）",
    "warrior": "艾琳（战士）",
    "forest-luna": "露娜（法师）",
    "forest-meilu": "莓露（骑士）",
    "forest-feiye": "绯夜（术士）",
}


def avg(xs):
    return round(statistics.mean(xs), 1) if xs else None


def med(xs):
    return round(statistics.median(xs), 1) if xs else None


def pct(n, d):
    return round(n * 100 / d, 1) if d else None


def fmt(n):
    return "—" if n is None else str(n)


def gaps(xs):
    return [b - a for a, b in zip(xs, xs[1:])]


def q90(xs):
    if not xs:
        return None
    xs = sorted(xs)
    return round(xs[round(0.9 * (len(xs) - 1))], 1)


def save_csv(p, rows):
    with p.open("w", encoding="utf-8", newline="") as f:
        wr = csv.DictWriter(
            f, list(dict.fromkeys(k for r in rows for k in r)), lineterminator="\n"
        )
        wr.writeheader()
        wr.writerows(rows)


def means(appear):
    kills = [b for b in appear if b["cause"] == "player"]
    same = [b for b in kills if b["death_wave"] == b["wave"]]
    attack = [x for b in appear for x in b["gaps"]]
    return {
        "seen": len(appear),
        "killed": len(kills),
        "not_killed": len(appear) - len(kills),
        "mean_ttk": avg([b["ttk"] for b in kills]),
        "median_ttk": med([b["ttk"] for b in kills]),
        "min_ttk": min((b["ttk"] for b in kills), default=None),
        "max_ttk": max((b["ttk"] for b in kills), default=None),
        "mean_engaged_kills": avg([b["engaged"] for b in kills])
        if kills and kills[0]["engaged"] is not None
        else None,
        "same_wave_kills": len(same),
        "same_wave_mean": avg([b["ttk"] for b in same]),
        "same_wave_median": med([b["ttk"] for b in same]),
        "move_pct": pct(
            sum(b["moving"] or 0 for b in appear),
            sum(b["observed"] or 0 for b in appear),
        ),
        "attack_gap_p50": med(attack),
        "attack_gap_p90": q90(attack),
        "pressure_volleys": sum(b["pressure_volleys"] or 0 for b in appear),
        "min15": sum(b["ttk"] < 15 for b in kills),
        "kill_lt45": sum(b["ttk"] < 45 for b in kills),
        "no_measured_volley": sum(b["attacks"] == 0 for b in appear),
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("out", type=Path)
    parser.add_argument("groups", nargs="+", help="LABEL=path/to/runs.json")
    a = parser.parse_args()
    a.out.mkdir(parents=True, exist_ok=True)
    encounters = []
    runs = []
    summary = []
    for arg in a.groups:
        label, path = arg.split("=", 1)
        for r in json.loads(Path(path).read_text()):
            bs = r["bosses"]
            kills = [
                b for b in bs if b.get("cause") == "player" and b["ttk"] is not None
            ]
            common = {
                "cohort": label,
                "map": r["map"],
                "seed": r["seed"],
                "hero": r["hero"],
                "strategy": r["strategy"],
            }
            runs.append(
                {
                    **common,
                    "duel_wave": r.get("wave"),
                    "outcome": r["phase"],
                    "last_wave": r.get("final", {}).get("wave"),
                    "stars": r.get("stars"),
                    "talent_preset": "earned-only" if label.startswith("earned") else "preview-full",
                    "spent_talent_currency": r.get("spent"),
                    "build_budget": r.get("budget"),
                    "power": r.get("power", r.get("final", {}).get("power")),
                    "max_hit": r.get("maxHit"),
                    "damage_taken": sum(w["taken"] for w in r["waves"])
                    if "waves" in r
                    else None,
                    "seconds": round(r["seconds"], 2) if "seconds" in r else None,
                    "first_boss_wave_taken": sum(
                        w["taken"] for w in r["waves"] if w["wave"] == 5
                    )
                    if "waves" in r and any(w["wave"] == 5 for w in r["waves"])
                    else None,
                    "bosses_seen": len(bs),
                    "bosses_credited": len(kills),
                    "all_map_bosses_killed": int(
                        len(kills) == (5 if r["map"] == "cavern" else 4)
                    )
                    if "final" in r
                    else None,
                }
            )

            def add(b):
                k = b.get("cause") == "player" and b["ttk"] is not None
                return {
                    **common,
                    "wave": b["wave"],
                    "boss": b["kind"],
                    "spawn": round(b["spawn"], 2),
                    "cause": "player"
                    if k
                    else b.get(
                        "cause",
                        {
                            "dead": "player_died",
                            "victory": "time_victory",
                            "playing": "observation_timeout",
                        }.get(r["phase"], "end_unresolved"),
                    ),
                    "death_wave": b.get("deathWave"),
                    "ttk": b["ttk"] if k else None,
                    "engaged": b.get("engagedSeconds"),
                    "observed": b["observedSeconds"],
                    "remaining_hp": b.get("remainingHp"),
                    "moving": b["movingSeconds"],
                    "path": b["path"],
                    "attacks": len(b["attackStarts"]),
                    "pressure_volleys": len(b.get("pressureStarts", [])),
                    "gaps": gaps(b["attackStarts"]),
                    "dash_blinks": b.get("blinks", 0),
                }

            encounters.extend(add(b) for b in bs)
            twins = [b for b in bs if b["kind"] in ("narlie", "noya")]
            if len(twins) == 2:
                k = all(
                    b.get("cause") == "player" and b["ttk"] is not None for b in twins
                )
                first = min(b["spawn"] for b in twins)
                end = max(b["spawn"] + b["ttk"] for b in twins) if k else None
                row = add(twins[0])
                row.update(
                    boss="twins",
                    spawn=round(first, 2),
                    ttk=round(end - first, 2) if k else None,
                    cause="player" if k else "incomplete_pair",
                    death_wave=max(b["deathWave"] for b in twins) if k else None,
                    observed=None,
                    engaged=None,
                    remaining_hp=None,
                    moving=None,
                    path=None,
                    attacks=None,
                    pressure_volleys=None,
                    gaps=[],
                    dash_blinks=None,
                )
                encounters.append(row)
        for name in NAMES:
            v = [b for b in encounters if b["cohort"] == label and b["boss"] == name]
            stats = means(v)
            if name == "twins":
                for metric in [
                    "move_pct",
                    "attack_gap_p50",
                    "attack_gap_p90",
                    "pressure_volleys",
                    "no_measured_volley",
                ]:
                    stats[metric] = None
            summary.append(
                {"cohort": label, "boss": name, "name": NAMES[name], **stats}
            )
    save_csv(
        a.out / "encounters.csv",
        [{k: v for k, v in e.items() if k != "gaps"} for e in encounters],
    )
    save_csv(a.out / "runs.csv", runs)
    save_csv(a.out / "summary.csv", summary)
    index = {(r["cohort"], r["boss"]): r for r in summary}
    labels = list(dict.fromkeys(r["cohort"] for r in runs))
    lookup = lambda l, k: index.get((l, k), {})
    md = [
        "# Boss AI 对照测试：逐名结果",
        "",
        "所有秒数均为游戏有效时间，不含升级暂停。只把实战伤害造成 Boss 生命归零记为击杀。每项击杀分母都是实际出现次数；玩家死亡、其他来源消失、时限生存和未出现均不冒充击杀。",
        "",
        "## 固定成长样本：战斗本体（五职业、三种策略、三颗种子）",
        "",
        "同种子旧 → 新。每名 Boss 各有 15 次机会；双生灵整组只在两只都被真实击杀时计算。每次单独生成一场真实 World 战斗，模拟上限 145 秒；不生成普通波次，保留召唤物和地图。装备、技能和锻体按预设合法预算配置；不是普通玩家通关率。",
        "",
        "|首领|旧均值 s|新击杀/出现|新均值 / 中位 s|新有效接战 s|新移动时间占比|可归属弹幕/区域间隔 P50 / P90 s|",
        "|---|---:|---:|---:|---:|---:|---:|",
    ]
    if all(label in labels for label in ("duel", "natural", "baseline")):
        names = [k for k in NAMES if k != "twins"]
        nat = [lookup("natural", k) for k in names]
        duel_rows = [lookup("duel", k) for k in names]
        met = lambda rs: sum(
            r["mean_ttk"] is not None and r["mean_ttk"] >= 45 for r in rs
        )
        time_band = lambda rows, field: "～".join(
            fmt(op(r[field] for r in rows if r[field] is not None)) for op in (min, max)
        )
        outcomes = lambda label: [r for r in runs if r["cohort"] == label]
        old, new = outcomes("baseline"), outcomes("natural")
        wins = lambda rs: sum(r["outcome"] == "victory" for r in rs)
        sweep = lambda rs: sum(r["all_map_bosses_killed"] or 0 for r in rs)
        thin = "、".join(
            f"{r['name']}（{r['killed']}/{r['seen']}）" for r in nat if r["killed"] < 5
        )
        md[4:4] = [
            "## 先看结论",
            "",
            f"- 完整自然局：17 个个体中 **{met(nat)}/17** 的成功击杀均值达到 45 秒。各 Boss 均值范围 **{time_band(nat, 'mean_ttk')} 秒**；扣除远距离未接战后，接战均值范围 **{time_band(nat, 'mean_engaged_kills')} 秒**。{sum(r['kill_lt45'] for r in nat)}/{sum(r['killed'] for r in nat)} 次个体成功击杀仍快于 45 秒，未设强制最低时间。",
            f"- 固定成长对照：**{met(duel_rows)}/17** 达到目标，均值范围 **{time_band(duel_rows, 'mean_ttk')} 秒**。完整自然局中，双生灵两只都击杀为 {lookup('natural', 'twins')['killed']}/{lookup('natural', 'twins')['seen']} 次，最后一只倒下的均值 {fmt(lookup('natural', 'twins')['mean_ttk'])} 秒。",
            f"- 同样的 {len(new)} 局真实满天赋行程，达到存活通关由 **{wins(old)}/{len(old)}** 变成 **{wins(new)}/{len(new)}**，四轮 Boss 全击杀由 **{sweep(old)}/{len(old)}** 变成 **{sweep(new)}/{len(new)}**。这是一种 AI、有限种子和多种购置策略的实测，不是玩家通关率。",
            f"- 自然路线成功样本不足五次：{thin or '无'}。固定战与独立复测单列，不把罕见成功、时限存活或跨波的空等当作平衡保证。",
            "",
        ]
    for k, n in NAMES.items():
        b = lookup("duel-before", k)
        r = lookup("duel", k)
        if not r:
            continue
        md.append(
            f"|{n}|{fmt(b.get('mean_ttk'))}|{r['killed']}/{r['seen']}|{fmt(r['mean_ttk'])} / {fmt(r['median_ttk'])}|{fmt(r['mean_engaged_kills'])}|{fmt(r['move_pct'])}|{fmt(r['attack_gap_p50'])} / {fmt(r['attack_gap_p90'])}|"
        )
    md += [
        "",
        "## 完整远征：自然掉落、经济、升级、普通怪与最终时限",
        "",
        "同一波出场的 Boss 可以带入下一波。下面把“击杀窗口内的时长”和“实际有战斗接触”分开。有效接战只累计玩家在 550 世界单位内且无地形遮挡，或此前 2 秒有可归属的命中；并非每一秒都在输出。仅看同波击杀会偏向最快的样本（常规 Boss 波窗口只有 55 秒）。",
        "",
        "|首领|旧击杀/遇见|旧均值 s|新击杀/遇见|新均值 / 中位 s|新有效接战均值 s|同波击杀 n / 均值 s|",
        "|---|---:|---:|---:|---:|---:|---:|",
    ]
    for k, n in NAMES.items():
        b = lookup("baseline", k)
        r = lookup("natural", k)
        if not r:
            continue
        md.append(
            f"|{n}|{b.get('killed', 0)}/{b.get('seen', 0)}|{fmt(b.get('mean_ttk'))}|{r['killed']}/{r['seen']}|{fmt(r['mean_ttk'])} / {fmt(r['median_ttk'])}|{fmt(r['mean_engaged_kills'])}|{r['same_wave_kills']} / {fmt(r['same_wave_mean'])}|"
        )
    md += [
        "",
        "## 自然局通关与完整击杀（地图达到通关条件不等于清掉全部 Boss）",
        "",
        "|队列|地图|进入|通关|败北|时限未终结|全部 Boss 真实击杀|",
        "|---|---|---:|---:|---:|---:|---:|",
    ]
    for label in labels:
        if label.startswith("duel"):
            continue
        for key, m in MAPS.items():
            rs = [r for r in runs if r["cohort"] == label and r["map"] == key]
            if rs:
                md.append(
                    f"|{LABELS.get(label, label)}|{m}|{len(rs)}|{sum(r['outcome'] == 'victory' for r in rs)}|{sum(r['outcome'] == 'dead' for r in rs)}|{sum(r['outcome'] not in ('victory', 'dead') for r in rs)}|{sum(r['all_map_bosses_killed'] or 0 for r in rs)}|"
                )
    md += [
        "",
        "## 自然局的职业表现（胜场 / 实际进入；不把未进入的后图当作失败）",
        "",
        "|队列|职业|胜场 / 场数|每分钟承伤中位数（含普通怪）|",
        "|---|---|---:|---:|",
    ]
    for label in labels:
        if label.startswith("duel"):
            continue
        for hero in [
            "ranger",
            "warrior",
            "forest-luna",
            "forest-meilu",
            "forest-feiye",
        ]:
            rs = [
                r
                for r in runs
                if r["cohort"] == label and r["hero"] == hero and r["seconds"]
            ]
            if rs:
                md.append(
                    f"|{LABELS.get(label, label)}|{HEROES[hero]}|{sum(r['outcome'] == 'victory' for r in rs)} / {len(rs)}|{fmt(med([r['damage_taken'] / r['seconds'] * 60 for r in rs]))}|"
                )
    md += [
        "",
        "## 补充复核（不混入主表）",
        "",
        "|队列|首领|击杀 / 出现|均值 / 中位 s|",
        "|---|---|---:|---:|",
    ]
    for label in ("garden-extra", "duel-60hz"):
        for k, n in NAMES.items():
            r = lookup(label, k)
            if r and r["seen"]:
                md.append(
                    f"|{LABELS.get(label, label)}|{n}|{r['killed']} / {r['seen']}|{fmt(r['mean_ttk'])} / {fmt(r['median_ttk'])}|"
                )
    md += [
        "",
        "### 如何复核",
        "",
        "- `runs.csv` 保留每个种子、职业、策略、地图和结局；`encounters.csv` 保留每名 Boss 的实际击杀、有效接战、非瞬移路程、出招和未击杀原因；`summary.csv` 有均值、中位、极值、击杀小于45秒的个数、分位数和跨波分解。",
        "- 移动比例按观察时长加权，按速度 >2 世界单位/秒，排除 >1300 单位/秒的跳转。出招是成功创建的敌对弹幕/判定区，每 0.38 秒归并一次；不含未用通用弹幕接口的冲锋、射线等，所以不能解读为全部招式的绝对间隔。",
        "- natural/baseline 是分图独立的完整行程，预览环境、满天赋、每张地图同起点。earned 是正式解锁环境，从全新零天赋存档起步，按游戏真实解锁条件进入后续地图。固定战、自然局、正式存档样本不能混在一起求平均。",
        "",
    ]
    (a.out / "MEASUREMENTS.md").write_text("\n".join(md), encoding="utf-8")


if __name__ == "__main__":
    main()
