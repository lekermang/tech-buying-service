// Run: node scripts/atom/economics.mjs. Scenario only, no payment or provider calls.
import { writeFileSync } from 'node:fs';
const price = { minute:0.39, prompt:12.36, completion:49.45, speech:7466.35 };
const use = { turns:3, recorded:8, chars:140, input:800, output:120 };
export function voice(minutes, p=price, u=use) {
 const n=minutes*u.turns;
 const stt=n*u.recorded/60*p.minute;
 const llm=n*(u.input*p.prompt+u.output*p.completion)/1e6;
 const tts=n*u.chars*p.speech/1e6;
 return {minutes,stt,llm,tts,total:stt+llm+tts,roundedStt:llm+tts+n*Math.ceil(u.recorded/60)*p.minute};
}
const assumption = { conversion:0.08, arppu:990, acquiring:0.04, paidText:100, freeText:3, paidMinutes:45, freeMinutes:0, paidExtra:65, fixed:55000, marketingPerNew:450, churn:0.08 };
const msg=(use.input*price.prompt+use.output*price.completion)/1e6;
export function scenario(users,a=assumption) {
 const paying=users*a.conversion;
 const paid=a.arppu*a.acquiring+a.paidText*msg+a.paidMinutes*voice(1).total+a.paidExtra;
 const free=a.freeText*msg+a.freeMinutes*voice(1).total;
 const mrr=a.arppu*paying, arr=12*mrr, freeSpend=(users-paying)*free;
 const gross=mrr-paid*paying-freeSpend;
 const replacement=paying*a.churn*a.marketingPerNew;
 const contribution=gross-replacement;
 return {users,paying,paid,free,mrr,arr,freeSpend,gross,margin:gross/mrr,ltv:(a.arppu-paid)/a.churn,replacement,newCash:paying*a.marketingPerNew,result:contribution-a.fixed,breakEven:contribution>0?Math.ceil(a.fixed*users/contribution):null};
}
if(process.argv[1]?.endsWith('/economics.mjs')) {
 const money=n=>n.toFixed(2).replace('.',',');
 const rows=(items)=>items.map(row=>'| '+row.map(money).join(' | ')+' |').join('\n');
 const s=scenario(1000);
 const report=`# Сценарная модель V11 на 31.12.2026

Все суммы в рублях. Расчёты показывают, как меняется экономика при заданных допущениях. Это не счёт провайдера и не показатели действующего магазина. Запуск из корня проекта через node scripts/atom/economics.mjs.

## Сколько стоит разговор

На минуту диалога заложены три хода. На каждый приходится восемь секунд записи клиента, 800 входных токенов, 120 выходных и 140 озвученных символов. В расчёте нет повторов. Для денежного резерва дополнительно показан вариант с округлением каждой записи вверх до полной минуты. Правила округления проверяются по фактическим списаниям.

| Минуты | Распознавание | Ответ | Синтез | Итого | Если округлять каждую запись |
|---:|---:|---:|---:|---:|---:|
${rows([1,10,30,60].map(n=>Object.values(voice(n))))}

Публичные цены Polza, использованные в сценарии

- [GPT-4o-mini-transcribe](https://polza.ai/models/openai/gpt-4o-mini-transcribe) — 0,39 ₽ за минуту записи.
- [GPT-4o-mini](https://polza.ai/models/openai/gpt-4o-mini) — 12,36 и 49,45 ₽ за миллион входных и выходных токенов.
- [MiniMax Speech 2.8 Turbo](https://polza.ai/models/minimax/speech-2.8-turbo) — 7 466,35 ₽ за миллион символов. Для Deep_Voice_Man отдельная надбавка в модели не заложена.

Внутренний каталог может отставать от публичного. При изменении цены заново запросить смету. Прямой [MiniMax](https://platform.minimax.io/docs/pricing/overview) при ставке 60 USD за миллион символов даст 0,0252 USD за минуту такого синтеза, 1,512 USD за час без STT, LLM и инфраструктуры. Конвертация требует реального курса и условий оплаты. Совпадение голоса и качество русского нужно подтвердить до перехода.

## Подписка и привлечение

Гипотезы для проверки спроса. Платят 8% активных пользователей, средний платёж 990 ₽ в месяц. Эквайринг 4%, ежемесячный отток 8%, постоянные расходы 55 000 ₽ в месяц. Привлечение одного платящего заложено по 450 ₽. Это тестовый CAC, например 45 000 ₽ при 100 новых оплатах. Инфраструктура на больших объёмах потребует пересмотра постоянной части.

Бесплатный пользователь в модели получает три текстовых ответа за месяц без облачного голоса. Оценка API ${money(s.free)} ₽ на такого пользователя. Пять бесплатных минут добавят ${money(voice(5).total)} ₽ каждому. Для 100 000 активных пользователей при доле бесплатных 92% это дополнительные ${money(92000*voice(5).total)} ₽ в месяц. Локальные команды обходятся без запросов к модели.

У платящего заложены 100 текстовых ответов сверх голосовых, 45 минут диалога, резерв 65 ₽ для других инструментов. Переменная стоимость с эквайрингом ${money(s.paid)} ₽. Вклад одного платящего до распределения бесплатных расходов ${money(990-s.paid)} ₽. Условный LTV по вкладу равен этой сумме, делённой на отток, то есть ${money(s.ltv)} ₽. Отношение LTV к CAC равно ${money(s.ltv/450)}. Стоимость возврата утраченных подписок вычитается из результата каждый месяц. Полное первичное привлечение показано отдельно.

| Активны | Оплатили | MRR | ARR | Расходы FREE | Валовой вклад | Замещение оттока | Результат за месяц | Первичное привлечение |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
${rows([100,1000,10000,100000].map(n=>{const x=scenario(n);return [n,x.paying,x.mrr,x.arr,x.freeSpend,x.gross,x.replacement,x.result,x.newCash]}))}

Валовая маржа по сценарию ${money(100*s.margin)}%. Расчётная точка безубыточности ${s.breakEven} активных при заданной конверсии. При конверсии 4% она сдвигается до ${scenario(1000,{...assumption,conversion:.04}).breakEven} активных. MRR — платежи по подпискам за месяц, ARR — MRR × 12. Прибыль после налогов, возвраты, комиссии за конвертацию валюты, зарплаты сверх указанной постоянной суммы и реальный CAC по когортам неизвестны. Баланс и пополнение не признаются повторной выручкой.
`;
 writeFileSync('docs/atom/FINANCIAL_MODEL.md',report);
}
