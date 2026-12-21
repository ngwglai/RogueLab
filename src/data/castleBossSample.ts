/** Encounter-owned metadata only; does not introduce a stage or mutate legacy eclipse. */
export const CASTLE_BOSS_SAMPLE=[
 {wave:5,id:"eina",name:"幽灵画师·绘奈",art:"castle.enemy.eina",candidate:true},
 {wave:10,id:"shion",name:"幽冥乐师·希音",art:"castle.enemy.shion",candidate:true},
 {wave:15,id:"mia",name:"镜中少女·米娅",art:"castle.enemy.mia",candidate:true},
 {wave:20,id:"selena",name:"永夜女王·塞蕾娜",art:"castle.enemy.selena",candidate:true},
] as const;
export const castleQaOnlyEnemy = (id: unknown) => CASTLE_BOSS_SAMPLE.some(boss => boss.id === id);
