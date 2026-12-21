/** Private candidate roster; no ordinary MAPS/event/entry changes. */
export const GARDEN_SAMPLE=[
 {wave:5,id:"mimi",name:"糖果魔女·蜜蜜",art:"garden.enemy.mimi",candidate:true},
 {wave:10,id:"pudding",name:"贪食公主·布丁",art:"garden.enemy.pudding",candidate:true},
 {wave:15,id:"nicole",name:"发条兔少女·妮可",art:"garden.enemy.nicole",candidate:true},
 {wave:20,id:"aili",name:"人偶师·爱莉",art:"garden.enemy.aili",candidate:true},
] as const;
export const gardenQaOnlyEnemy = (id: unknown) => GARDEN_SAMPLE.some(boss => boss.id === id);
