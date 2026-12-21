import { FOREST_CHARACTERS } from "../data/characters";
import { FOREST_SKILLS } from "../data/forestSkills";
import { FOREST_SAMPLE_CHARACTERS, type ForestSampleCharacter } from "../core/rulesets";

export function forestSelectionPage(
  selected: ForestSampleCharacter,
  image: (id: string, css?: string) => string,
  hasActiveSave: boolean,
) {
  return `<main class="page">
    <div class="page-heading"><div><div class="eyebrow">星轨手册 / 机制样板</div>
    <h2>新版星光森林</h2><p>扇面压制与近身破阵，两位伙伴拥有不同的固定技能和专属武器。</p></div>
    <button data-action="home" class="subtle">← 返回营地</button></div>
    <div class="character-grid">${FOREST_SAMPLE_CHARACTERS.map((id) => {
      const c = FOREST_CHARACTERS[id];
      return `<button type="button" data-action="forest-character:${id}" class="character-card ${selected === id ? "selected" : ""}" aria-pressed="${selected === id}">
        <div class="portrait">${image("forest.portrait." + id, "portrait-img")}<span>${selected === id ? "已选择" : "选择角色"}</span></div>
        <small>${c.role}</small><h3>${c.name}</h3><p>${c.desc}</p>
        <div class="character-meta">生命 ${c.hp}<span>移速 ${c.speed}</span></div></button>`;
    }).join("")}</div>
    <div class="loadout">${FOREST_SKILLS[selected].map((skill, i) => `<div class="ultimate">${image(skill.icon)}<span><b>${["Q", "E", "R"][i]} · ${skill.name}</b><small>${skill.desc}</small></span></div>`).join("")}</div>
    <div class="launch-row"><p>${hasActiveSave ? "开启新样板会替换当前样板进度，保留上一份备份。普通远征不受影响。" : "样板和普通远征使用独立进度。Esc 暂停，B 打开星铺。"}</p>
    <button type="button" data-action="forest-launch" class="primary">踏入星光森林 →</button></div></main>`;
}
