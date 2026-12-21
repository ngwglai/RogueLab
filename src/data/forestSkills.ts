import type { Run } from "../core/types";
import { FOREST_LUNA_ID, FOREST_MEILU_ID, FOREST_FEIYE_ID, type ForestCharacterId } from "./characters";
export type ForestSkillSlot = 0 | 1 | 2;
export type SkillAimMode = "direction" | "area" | "self";
type Template = {
  key: string;
  name: string;
  desc: string;
  icon: string;
  aim: SkillAimMode;
  cooldown: readonly number[];
  duration?: readonly number[];
  base?: readonly number[];
  power?: readonly number[];
  shield?: readonly number[];
  heal?: readonly number[];
  reduction?: readonly number[];
  range?: number;
  radius?: number;
  radiusLevels?: readonly number[];
  arc?: number;
  count?: number;
  width?: number;
  charge?: readonly number[];
  amplify?: readonly number[];
};
export const FOREST_SKILLS = {
  [FOREST_FEIYE_ID]:[
    {key:"feiye:q",name:"灼热之地",desc:"指定圆心留置四秒火坑，每半秒一跳；重叠火坑不重复灼烧。",
      icon:"skill.forest.feiye.q",aim:"area",cooldown:[8],base:[15,22,29,36,43],power:[.20],
      duration:[4],range:460,radiusLevels:[100,115,130,145,160]},
    {key:"feiye:e",name:"恐惧",desc:"让周围非首领敌人暂时远离并停止追击、主动瞄准；已发弹幕仍飞行。",
      icon:"skill.forest.feiye.e",aim:"self",cooldown:[16],duration:[1,1.25,1.5,1.75,2],radius:190},
    {key:"feiye:r",name:"炽焰狂热",desc:"八秒增伤，优先获得三次无视普通冷却的额外火坑；原冷却照常推进。",
      icon:"skill.forest.feiye.r",aim:"self",cooldown:[65],duration:[8],amplify:[.20,.30,.40]},
  ],
  [FOREST_MEILU_ID]: [
    {
      key:"meilu:q",name:"坚守",desc:"维持4秒坚守，提高减伤，不改变逆转守护的回复量。",
      icon:"skill.forest.meilu.q",aim:"self",cooldown:[14],duration:[4],
      reduction:[.15,.20,.25,.30,.35],
    },
    {
      key:"meilu:e",name:"圣光震荡",desc:"立即治疗自己，并对周围敌人各造成一次技能伤害，两者互不依赖。",
      icon:"skill.forest.meilu.e",aim:"self",cooldown:[12],
      base:[60,95,130,165,200],power:[.60],heal:[70,100,130,160,190],radius:180,
    },
    {
      key:"meilu:r",name:"逆转守护",desc:"将期间有效来袭伤害按减伤前数值转化成治疗，不扣盾或生命。",
      icon:"skill.forest.meilu.r",aim:"self",cooldown:[75],duration:[2,2.5,3],
    },
  ],
  [FOREST_LUNA_ID]: [
    {
      key: "luna:q",
      name: "聚光",
      desc: "移动蓄力、转向后发射穿透光柱；继承普攻，攻速加快蓄力。",
      icon: "skill.forest.luna.q",
      aim: "direction",
      cooldown: [7],
      charge: [0.8, 0.7, 0.6, 0.5, 0.4],
      base: [40, 65, 90, 115, 140],
      power: [1],
      range: 620,
      width: 72,
    },
    {
      key: "luna:e",
      name: "强化魔力",
      desc: "五秒内提高落地结算的普攻和技能伤害；蓄力期间可以开启。",
      icon: "skill.forest.luna.e",
      aim: "self",
      cooldown: [16],
      duration: [5],
      amplify: [0.15, 0.20, 0.25, 0.30, 0.35],
    },
    {
      key: "luna:r",
      name: "星界坠击",
      desc: "确认时锁定地面圆心，1.5秒后对圆内每名敌人各造成一次技能伤害。",
      icon: "skill.forest.luna.r",
      aim: "area",
      cooldown: [60, 50, 40],
      charge: [1.5],
      base: [300, 400, 500],
      power: [1, 1.2, 1.4],
      range: 600,
      radius: 250,
    },
  ],
  ranger: [
    {
      key: "lief:q",
      name: "箭岚",
      desc: "沿瞄准方向发射七支箭；同一目标至多承受一箭。",
      icon: "skill.lance",
      aim: "direction",
      cooldown: [9],
      base: [20, 40, 60, 80, 100],
      power: [0.7, 0.8, 0.9, 1, 1.1],
      range: 550,
      arc: Math.PI / 3,
      count: 7,
    },
    {
      key: "lief:e",
      name: "疾风",
      desc: "移速提高25%、攻速提高40%，暂时免疫临时负面。",
      icon: "skill.ward",
      aim: "self",
      cooldown: [18],
      duration: [3, 3.5, 4, 4.5, 5],
    },
    {
      key: "lief:r",
      name: "环天齐射",
      desc: "立即获得1.2秒无敌，释放帧对圆内每名敌人各造成一次普攻伤害。",
      icon: "skill.storm",
      aim: "self",
      cooldown: [70, 55, 40],
      duration: [1.2],
      base: [180, 280, 380],
      power: [1.5],
      radius: 420,
    },
  ],
  warrior: [
    {
      key: "eirin:q",
      name: "蓄势重斩",
      desc: "强化下一次有效横斩或风暴一轮，扩大覆盖并附加伤害。",
      icon: "skill.lance",
      aim: "self",
      cooldown: [7],
      base: [30, 50, 70, 90, 110],
      power: [0.2, 0.3, 0.4, 0.5, 0.6],
    },
    {
      key: "eirin:e",
      name: "护身战意",
      desc: "清除临时负面，护盾存在期间免疫新的临时负面；护盾最多持续4秒。",
      icon: "skill.ward",
      aim: "self",
      cooldown: [14],
      duration: [4],
      shield: [100, 145, 190, 235, 280],
    },
    {
      key: "eirin:r",
      name: "剑刃风暴",
      desc: "四秒内以移动周身斩击取代常规横斩并减免伤害。",
      icon: "skill.storm",
      aim: "self",
      cooldown: [55],
      duration: [4],
      base: [35, 55, 75],
      power: [0.7],
      radius: 190,
      reduction: [0.2, 0.3, 0.4],
    },
  ],
} as const satisfies Record<
  ForestCharacterId,
  readonly [Template, Template, Template]
>;
export function forestSkill(
  s: Pick<Run, "character" | "player"> & { ruleset?: string },
  slot: number,
) {
  if (
    s.ruleset !== "forest-sample-v1" ||
    !Object.hasOwn(FOREST_SKILLS, s.character) ||
    !Number.isInteger(slot) ||
    slot < 0 ||
    slot > 2
  )
    return;
  const def: Template = FOREST_SKILLS[s.character as ForestCharacterId][slot as ForestSkillSlot];
  const level = Math.min(
    slot === 2 ? 3 : 5,
    Math.max(1, Math.floor(s.player.skillLevels[s.player.skills[slot]] || 1)),
  );
  const at = (v?: readonly number[]) =>
    v ? v[Math.min(v.length - 1, level - 1)] : 0;
  return {
    ...def,
    level,
    cooldown: at(def.cooldown),
    duration: at(def.duration),
    base: at(def.base),
    power: at(def.power),
    shield: at(def.shield),
    heal: at(def.heal),
    radius: def.radiusLevels ? at(def.radiusLevels) : def.radius,
    reduction: at(def.reduction),
    charge: at(def.charge),
    amplify: at(def.amplify),
  };
}
