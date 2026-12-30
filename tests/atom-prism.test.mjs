import { strict as assert } from 'node:assert';
import { FORMS, angleTo, prismCommand, statusForm } from '../src/atom/sphere/atom-prism.mjs';
let tests=0;
function check(a,b){assert.equal(a,b);tests++}
check(Object.keys(FORMS).length,70);
for (const [phrase,key] of [
 ['Атом, улыбнись!', 'smile'],['подмигни мне','wink'],['А теперь стань котом','cat'],
 ['покажи лицо','face'],['стань роботом','robot'],['изобрази котёнка','cat'],
 ['Превратись в бабочку','butterfly'],['Стань лисой','fox'],['покажи сову','owl'],
 ['стань кроликом','bunny'],['стань пандой','panda'],['стань китом','whale'],
 ['покажи сердце','heart'],['покажи звезду','star'],['Атом, верни шар','idle'],
 ['укажи влево','left'],['покажи вниз','down'],['атом, пожалуйста, удивись','wow'],
 ['Покажи Сатурн','planet'],['Атом, засни','sleep'],['Стань ракетой','rocket'],
 ['Сделай фото кота для Авито',null],['покажи фото кота',null],['Создай сайт для салона',null],
 ['сгенерируй видео про лису',null],['стань золотой галактикой','goldGalaxy'],
 ['оплати заказ',null],['подтверждаю',null],['стоп',null],['Сделай портрет',null],
 ['покажи модели',null],['как дела',null],['',null],['покажи фотоаппарат в каталоге',null],
 ['Покажи кота в космосе',null],['ответь здесь',null]
])check(prismCommand(phrase),key);
for (const [s,target] of Object.entries({idle:'idle',listening:'listen',speaking:'talk',thinking:'think',processing:'think',transcribing:'think',executing:'working',success:'done',interrupted:'stop',error:'error'}))check(statusForm(s.toUpperCase()),target);
for(const [p,target] of Object.entries({photo:'photo',wait:'working',quote:'confirm',result:'done',error:'error'}))check(statusForm('speaking',p),target);
for(const [k,target] of Object.entries({image:'photo',music:'music',video:'video',site:'site',text:'text',code:'code'}))check(statusForm('idle','wait','',k),target);
check(statusForm('idle',undefined,'quoting'),'think');check(statusForm('idle',undefined,'confirm'),'confirm');
check(statusForm('idle',undefined,'sending'),'think');check(statusForm('idle',undefined,'error'),'error');
const rect=(left,top)=>({getBoundingClientRect:()=>({left,top,width:10,height:10})});
check(angleTo(rect(0,0),rect(0,10)),Math.PI/2);check(angleTo(rect(0,0),rect(10,0)),0);
console.log('OK · '+tests+' проверок правил команд, статусов и направления подсказок');

const {replyForm} = await import("../src/atom/sphere/signals.ts");
for (const [emotion, key] of Object.entries({JOYFUL:"smile", CELEBRATION:"smile",CURIOUS:"wow",SUPPORTIVE:"heart",EMPATHETIC:"heart",ENERGETIC:"rocket",SERIOUS:"done",NEUTRAL:"done"})){
  assert.equal(replyForm(emotion),key);
  assert.ok(Object.hasOwn(FORMS,key));
}
console.log("OK · 8 вариантов реакции на ответ");

