import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FORMS, prismCommand, statusForm } from '../src/atom/sphere/atom-prism.mjs';
import { NEBULA, nebulaForm } from '../src/atom/sphere/nebula.mjs';

const requests = {
  cosmicCat: ['Атом, стань котиком!', 'Покажи космического кота', 'Превратись в котика'],
  husky: ['Стань собачкой', 'Стань хаски', 'Покажи мне щенка хаски'],
  supercar: ['Стань машинкой', 'Покажи спорткар', 'Превратись в гоночную машину'],
  phoenix: ['А теперь стань фениксом', 'Стань жар-птицей', 'Изобрази огненного феникса'],
  goldGalaxy: ['Стань золотой галактикой', 'Покажи золотую галактику'],
  aurora: ['Покажи северное сияние', 'Стань полярным сиянием'],
  singularity: ['Покажи чёрную дыру', 'Стань черной дырой'],
  fireworks: ['Атом, запусти салют', 'Покажи фейерверк'],
  car: ['покажи машину'], dog: ['стань собакой', 'покажи собачку'],
  run: ['Покажи, как человек бежит', 'Беги'], sport: ['Покажи баскетбол', 'Займись спортом'],
  read: ['Покажи, как ты читаешь книгу'], movie: ['Покажи как человек смотрит фильм'],
  gaming: ['Покажи, как человек играет в игры на ПК'], bed: ['Покажи как человек ложится спать'],
  tree: ['покажи ёлку'], drone: ['стань дроном'], rain: ['Покажи дождь'],
  cloud: ['покажи облака'], snow: ['Покажи снег'], storm: ['покажи грозу'],
};
test('Every local scene has a typed key, a title and an unambiguous command', () => {
  const dts = readFileSync(new URL('../src/atom/sphere/atom-prism.d.mts', import.meta.url), 'utf8');
  for (const [k, list] of Object.entries(requests)) {
    assert.ok(FORMS[k] && dts.includes('"'+k+'"'), k);
    for (const phrase of list) assert.equal(prismCommand(phrase), k, phrase);
  }
  for (const k of Object.keys(NEBULA)) assert.equal(FORMS[k], NEBULA[k]);
});
test('Commands never capture normal questions, navigation, quotes or media generation', () => {
  for (const q of [
    'Покажи спорткар за 2 миллиона', 'Сделай фото хаски', 'Создай видео про салют',
    'Сгенерируй феникса', 'Нарисуй картинку с котиком', 'Какой прогноз погоды в Москве?',
    'Покажи погоду в Калуге', 'Сегодня будет дождь?', 'Покажи дождь на карте',
    'Сколько стоит спорткар', 'Покажи мои фото', 'Открой сайт', 'Подтверждаю',
    'Купи щенка хаски', 'Покажи баланс', 'Покажи хаски и оплати', 'стоп',
    'стань котиком и ответь на вопрос', 'превратись в кошку для фото', 'покажи __proto__',
  ]) assert.equal(prismCommand(q), null, q);
  assert.equal(prismCommand('верни шар'), 'idle');
  assert.equal(statusForm('speaking','quote'), 'confirm');
  assert.equal(statusForm('speaking','error'), 'error');
});
test('Fields are deterministic at rest, animated with time and finite on low density', () => {
  const noop=()=>{};
  const ctx=new Proxy({}, {get:(_,k)=>k==='createRadialGradient'||k==='createLinearGradient'?()=>({addColorStop:noop}):noop});
  for (const k of ['goldGalaxy','aurora','singularity','fireworks']) {
    const art=nebulaForm(k, 680, null, noop);
    function frame(t, loudness) {
      const sample=art.scene(ctx,t,loudness,1,true);
      return Array.from({length:680},(_,i)=>[...sample(i)]);
    }
    const a=frame(2,0), b=frame(2.4,.65);
    assert.deepEqual(frame(2,0),a);
    assert.notDeepEqual(a,b);
    assert.notDeepEqual(frame(2,.8),a,k);
    assert.notDeepEqual(frame(3,0),a,k);
    for (const q of [...a,...b]) {
      assert.ok(q.every(Number.isFinite),k);
      assert.ok(q[3]>=0 && q[3]<=9 && q[4]>=0,k);
    }
  }
});
test('Unmounted portraits release callbacks, failed loading can be retried', () => {
  const prev = globalThis.Image;
  let loads = 0, img;
  globalThis.Image = class {set src(value){ assert.equal(value,'/atom-ai/sphere/nebula.webp'); loads++; img=this; }};
  const fallback = key => ({key,dots:[{x:1}],lines:[1]});
  try {
    const a=nebulaForm('cosmicCat',40,fallback,assert.fail);
    const b=nebulaForm('supercar',40,fallback,assert.fail);
    assert.equal(loads,1);
    a.release(); b.release(); img.onerror();
    const c=nebulaForm('husky',40,fallback,assert.fail);
    assert.equal(loads,2); assert.equal(c.dots.length,1); c.release(); img.onerror();
    assert.equal(nebulaForm('picture',40,fallback,assert.fail),null);
  } finally { if (prev) globalThis.Image=prev; else delete globalThis.Image; }
});
