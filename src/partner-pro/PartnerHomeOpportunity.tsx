import { useState } from "react";
import { ArrowRight, BadgeCheck, CalendarDays, Gem, Smartphone, Users, Wrench, Laptop, Copy, CheckCircle2, ShoppingBag } from "lucide-react";
import { WORK_CARDS, EASY_STEPS, estimateOwnDeals, estimateReferralScenario, type ScenarioCounts } from "./partnerHomeContent";
import { money, rateLabel, type Kind, type Tariffs } from "./partnerSupport";
import { moneyKopecks, ratePercent } from "./referralPresentation";
const section = "rounded-2xl border border-[#3b3426] bg-[#171613] p-4 text-[#f4efe6] sm:p-6";
const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#e6bd67] px-4 py-2.5 font-semibold text-[#17120a] hover:bg-[#f1cc85] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e6bd67]";
const outline = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#6e5c38] px-4 py-2.5 text-[#eed6a0] hover:bg-[#2f281b]";
const muted = "text-sm leading-relaxed text-[#b8b2a7]";
const icons = {apple: Smartphone,other:Laptop,repair: Wrench,gold: Gem};
const stepsIcons = [Users,CalendarDays,BadgeCheck];
export type HomeSnapshot = {
  monthAccruedKopecks: number; monthGoalKopecks: number;
  availableKopecks: number; pendingKopecks:number; paidMonthKopecks:number;
  openLeads: number; nextVisitLabel?: string;
};
type HomeProps = {
  tariffs: Tariffs; snapshot: HomeSnapshot; firstName?: string; 
  canCreateLead: boolean; referralEnabled:boolean; referralRateBps:number;
  onCreateLead: (kind?: Kind)=>void; onOpenLeads:()=>void; onOpenReferrals:()=>void; onOpenGoal:()=>void;
  salesEnabled?: boolean; onOpenSales?:()=>void;
  salesReferralEnabled?: boolean;
};
type LandingProps = {
  tariffs: Tariffs; referralEnabled:boolean; referralRateBps:number;
  /** Existing approved photograph from the recruitment page, not a random product image. */
  heroImageSrc?:string; onSignup?:()=>void; salesEnabled?:boolean;
  salesReferralEnabled?: boolean;
};
/** Existing /partner dashboard hero only. All displayed balances come from canonical server DTO. */
export function PartnerHomeOpportunity(props:HomeProps) {
  const {snapshot,tariffs} = props;
  const progress=snapshot.monthGoalKopecks>0 && Number.isSafeInteger(snapshot.monthGoalKopecks) && Number.isSafeInteger(snapshot.monthAccruedKopecks)
    ? Math.max(0,Math.min(100,Math.floor(snapshot.monthAccruedKopecks/snapshot.monthGoalKopecks*100))) : 0;
  return <section className="space-y-4 sm:space-y-6" aria-label="Главная Partner PRO">
    <div className="overflow-hidden rounded-3xl border border-[#665238] bg-gradient-to-br from-[#302618] via-[#1a1814] to-[#11110f] p-5 text-[#f4efe6] sm:p-8">
      <div className="grid items-start gap-6 lg:grid-cols-[1.14fr_0.86fr]">
        <div>
          <p className="text-sm font-medium text-[#e6bd67]">{props.firstName ? "Привет, "+props.firstName+"!" : "Ваш кабинет Скупка24 Partner PRO"}</p>
          <h1 className="mt-3 max-w-xl text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">Найди клиента.<br/><span className="text-[#efca7b]">Остальное сделаем мы.</span></h1>
          <p className="mt-4 max-w-lg text-base leading-relaxed text-[#d0c7b6]">Не нужно разбираться в ремонте, проверять смартфоны или определять пробу золота. Найдите человека, договоритесь о визите — оценку и оформление проведём в магазине.</p>
          {props.canCreateLead ? <button className={button+" mt-6 w-full sm:w-auto"} type="button" onClick={()=>props.onCreateLead()}>Создать заявку <ArrowRight size={18}/></button> : <p className="mt-5 rounded-xl border border-[#665238] p-3 text-sm text-[#efca7b]">Дождитесь подтверждения анкеты владельцем, чтобы создавать реальные заявки.</p>}
          <button type="button" onClick={props.onOpenLeads} className={outline+" mt-3 w-full sm:ml-3 sm:mt-6 sm:w-auto"}>Мои заявки</button>
        </div>
        <div className="rounded-2xl border border-[#6e5937] bg-[#151411]/90 p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3"><span className={muted}>Начислено в этом месяце</span><button type="button" className="text-sm text-[#e6bd67] underline" onClick={props.onOpenGoal}>Моя цель</button></div>
          <p className="mt-2 text-3xl font-semibold tabular-nums text-[#efca7b] sm:text-4xl">{moneyKopecks(snapshot.monthAccruedKopecks)}</p>
          <div className="mt-4 flex justify-between gap-2 text-sm"><span>Цель {moneyKopecks(snapshot.monthGoalKopecks)}</span><strong>{progress}%</strong></div>
          <progress aria-label="Прогресс месячной цели" value={progress} max={100} className="mt-2 h-3 w-full accent-[#e6bd67]"/>
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#3d3628] pt-4">
            <div><p className={muted}>Доступно</p><strong className="text-lg text-[#edc978]">{moneyKopecks(snapshot.availableKopecks)}</strong></div>
            <div><p className={muted}>На проверке</p><strong className="text-lg">{moneyKopecks(snapshot.pendingKopecks)}</strong></div>
            <div><p className={muted}>Выплачено за месяц</p><strong>{moneyKopecks(snapshot.paidMonthKopecks)}</strong></div>
            <div><p className={muted}>Открытые заявки</p><strong>{snapshot.openLeads}</strong></div>
          </div>
          {snapshot.nextVisitLabel && <p className="mt-4 flex items-center gap-2 rounded-xl bg-[#282318] p-3 text-sm"><CalendarDays size={18} className="text-[#e6bd67]"/> Ближайший визит: {snapshot.nextVisitLabel}</p>}
        </div>
      </div>
    </div>
    {props.salesEnabled&&props.onOpenSales&&<SalesOpportunity onOpen={props.onOpenSales}/>}
    <WorkOpportunities tariffs={tariffs} create={props.canCreateLead ? props.onCreateLead:undefined} />
    <EasyWorkflow/>
    <IncomeExamples tariffs={tariffs} referralEnabled={props.referralEnabled} rateBps={props.referralRateBps}/>
    <ReferralOpportunity tariffs={tariffs} referralEnabled={props.referralEnabled} rateBps={props.referralRateBps} salesReferralEnabled={props.salesReferralEnabled} onAction={props.onOpenReferrals}/>
  </section>;
}
export function EasyWorkflow() {
  return <section className={section}>
    <h2 className="text-xl font-semibold">Три простых шага</h2>
    <div className="mt-4 grid gap-3 md:grid-cols-3">{EASY_STEPS.map(([title,desc],i)=>{
      const Icon=stepsIcons[i]; return <div key={title} className="rounded-xl border border-[#3b3426] bg-[#201d17] p-4"><Icon size={24} className="text-[#e6bd67]"/><h3 className="mt-3 font-semibold">{title}</h3><p className={"mt-2 "+muted}>{desc}</p></div>;
    })}</div>
  </section>;
}
export function WorkOpportunities({tariffs,create,signup}:{tariffs:Tariffs;create?:(kind:Kind)=>void;signup?:boolean}) {
  const [copied,setCopied]=useState<Kind|null>(null);
  const [copyError,setCopyError]=useState(false);
  async function copy(kind:Kind,message:string) {
    try { await navigator.clipboard.writeText(message);setCopied(kind);setCopyError(false); }
    catch {setCopied(kind);setCopyError(true);}
  }
  return <section className={section}>
    <h2 className="text-xl font-semibold sm:text-2xl">На чём можно заработать?</h2>
    <p className={"mt-1 "+muted}>Выберите знакомую ситуацию. Специальные знания и своя диагностика не нужны.</p>
    <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {WORK_CARDS.map(card=>{
        const Icon=icons[card.kind];const rate=tariffs[card.kind];return <article key={card.kind} className="flex min-w-0 flex-col rounded-2xl border border-[#4e4230] bg-gradient-to-b from-[#292318] to-[#1b1915] p-4">
          <div className="flex justify-between gap-2"><div className="rounded-xl border border-[#6e5937] bg-[#33281a] p-2.5"><Icon size={25} className="text-[#e6bd67]"/></div><span className="text-xs text-[#b8b2a7]">За подтверждённую сделку</span></div>
          <h3 className="mt-4 text-xl font-semibold">{card.title}</h3><p className="mt-1 text-xs text-[#b8b2a7]">{card.subtitle}</p>
          <p className="mt-3 text-lg font-semibold text-[#efca7b]">{rateLabel(rate)}</p>
          <p className={"mt-3 flex-1 "+muted}>{card.example}</p>
          <details className="mt-4 border-t border-[#413826] pt-3"><summary className="cursor-pointer text-sm font-medium text-[#ead39e]">Что сказать клиенту</summary>
            <p className={"mt-2 "+muted}>{card.message}</p>
            {create && <button type="button" className={outline+" mt-2 w-full text-sm"} onClick={()=>copy(card.kind,card.message)}><Copy size={16}/>Копировать сообщение</button>}
            {copied===card.kind && <p className="mt-2 text-xs text-[#e6bd67]" role="status">{copyError?"Выделите текст и скопируйте вручную.":"Сообщение скопировано."}</p>}
          </details>
          {create && <button type="button" className={button+" mt-4 w-full"} onClick={()=>create(card.kind)}>Создать заявку <ArrowRight size={16}/></button>}
          {signup && <a className={button+" mt-4 w-full"} href="/partner?signup=1">Начать <ArrowRight size={16}/></a>}
        </article>;
      })}
    </div>
    {tariffs.gold===null&&<p className={"mt-3 "+muted}>Золото: окончательная оценка в магазине. Ставку вознаграждения определяет владелец; не обещаем неподтверждённую сумму.</p>}
  </section>;
}
export function IncomeExamples({tariffs,referralEnabled,rateBps}:{tariffs:Tariffs;referralEnabled:boolean;rateBps:number}) {
  const [counts,setCounts]=useState<ScenarioCounts>({apple:10,other:0,repair:0,gold:0});
  const estimate=estimateOwnDeals(counts,tariffs);
  const formatRange=(min:number,max:number)=>min===max?money(min):money(min)+" – "+money(max);
  const [qualified,setQualified]=useState(10);
  const [futureBase,setFutureBase]=useState(20000);
  const team=estimateReferralScenario(qualified,futureBase,referralEnabled?rateBps:0,tariffs.referralBonus);
  return <section className={section}>
    <h2 className="text-xl font-semibold sm:text-2xl">Посчитайте возможный заработок</h2>
    <p className={"mt-1 "+muted}>Учебные примеры. Меняйте число успешно завершённых оплаченных сделок. Это не обещание дохода.</p>
    <div className="mt-4 grid gap-4 lg:grid-cols-2">
      <div className="space-y-3 rounded-xl border border-[#413826] bg-[#201d17] p-4">
        <h3 className="font-semibold">Ваши сделки за месяц</h3>
        <div className="grid grid-cols-2 gap-3">{WORK_CARDS.map(card=><label key={card.kind} className="text-sm">{card.title}<input type="number" min={0} max={10000} step={1} className="mt-1 block w-full rounded-lg border border-[#645537] bg-[#27231a] p-3" value={Number.isFinite(counts[card.kind])?counts[card.kind]:""} onChange={e=>setCounts({...counts,[card.kind]:e.target.valueAsNumber})}/></label>)}</div>
        {estimate&&estimate.priced>0 ? <p className="text-2xl font-semibold text-[#e6bd67]">{formatRange(estimate.min,estimate.max)}</p> : <p className={muted}>{estimate?"Нет сделок с утверждённой ставкой.":"Введите целое число от 0 до 10 000."}</p>}
        {estimate&&estimate.unpriced>0&&<p className={muted}>{estimate.unpriced} сделок не включены в расчёт: ставка не утверждена.</p>}
      </div>
      <div className="space-y-3 rounded-xl border border-[#413826] bg-[#201d17] p-4">
        <h3 className="font-semibold">Прямые приглашённые</h3>
        <label className="block text-sm">Сколько приглашённых выполнят первые 3 выкупа<input type="number" min={0} step={1} className="mt-1 block w-full rounded-lg border border-[#645537] bg-[#27231a] p-3" value={Number.isFinite(qualified)?qualified:""} onChange={e=>setQualified(e.target.valueAsNumber)}/></label>
        <label className="block text-sm">Условные будущие собственные комиссии каждого, ₽/мес.<input type="number" min={0} step={1000} className="mt-1 block w-full rounded-lg border border-[#645537] bg-[#27231a] p-3" value={Number.isFinite(futureBase)?futureBase:""} onChange={e=>setFutureBase(e.target.valueAsNumber)}/></label>
        {team ? <div className="space-y-2"><div className="flex justify-between gap-2 text-sm"><span>Стартовые бонусы, один раз</span><strong className="text-[#e6bd67]">{money(team.starterOnceRub)}</strong></div>{referralEnabled&&<div className="flex justify-between gap-2 text-sm"><span>Доплата {ratePercent(rateBps)} за последующие сделки</span><strong className="text-[#e6bd67]">{moneyKopecks(Math.round(team.subsequentExampleRub*100))}</strong></div>}</div>:<p className={muted}>Введите корректные неотрицательные целые значения.</p>}
        {!referralEnabled&&<p className={muted}>Дополнительный процент пока не активирован.</p>}
      </div>
    </div>
  </section>;
}
export function ReferralOpportunity({tariffs,referralEnabled,rateBps,salesReferralEnabled,onAction}:{tariffs:Tariffs;referralEnabled:boolean;rateBps:number;salesReferralEnabled?:boolean;onAction?:()=>void}) {
  return <section className="rounded-2xl border border-[#665238] bg-gradient-to-br from-[#34291a] to-[#191713] p-5 text-[#f4efe6] sm:p-7">
    <div className="flex flex-wrap items-start gap-4"><div className="rounded-xl border border-[#6e5937] bg-[#3a2e1d] p-3"><Users size={28} className="text-[#e6bd67]"/></div><div className="min-w-[220px] flex-1"><h2 className="text-xl font-semibold sm:text-2xl">Одна ссылка. Сколько угодно приглашений.</h2><p className={"mt-2 "+muted}>Можно пригласить 10, 100 или даже 1 000 человек. За регистрацию денег нет: бонус только за выполненные условия каждым прямым приглашённым.</p>
    <p className="mt-4 text-lg font-semibold text-[#efca7b]">{money(tariffs.referralBonus)} после первых 3 подтверждённых выкупов{referralEnabled?" + "+ratePercent(rateBps)+" от дальнейших подтверждённых собственных комиссий":""}.</p>
    {referralEnabled&&salesReferralEnabled&&<p className={"mt-2 "+muted}>Включая заработок приглашённых на продажах новой техники. Процент выплачивает компания, а не приглашённый партнёр.</p>}
    <p className={"mt-2 "+muted}>Помогайте новым партнёрам освоиться, не нужно вкладывать деньги. Никаких процентов с чужих бонусов, второго уровня или спама.</p>
    {onAction?<button type="button" onClick={onAction} className={button+" mt-4"}>Моя команда <ArrowRight size={18}/></button>:<a href="/partner?signup=1" className={button+" mt-4"}>Стать партнёром <ArrowRight size={18}/></a>}</div></div>
  </section>;
}
/** Replacement/insert for the main opportunity blocks of existing /rabota-partner; retain own SEO and navigation. */
export function PartnerLandingOpportunity(props:LandingProps) {
  return <div className="mx-auto max-w-7xl space-y-4 px-4 py-5 sm:space-y-6 sm:px-6">
    <section className="overflow-hidden rounded-3xl border border-[#665238] bg-gradient-to-br from-[#302618] via-[#191713] to-[#10100e] p-5 text-[#f4efe6] sm:p-8">
      <div className={"grid items-center gap-6 "+(props.heroImageSrc?"lg:grid-cols-[1.2fr_0.8fr]":"")}>
        <div><p className="text-sm font-medium text-[#e6bd67]">Скупка24 · Partner PRO · Калуга</p><h1 className="mt-3 max-w-3xl text-4xl font-semibold leading-tight tracking-tight sm:text-6xl">Зарабатывайте на знакомствах и объявлениях.</h1><p className="mt-4 max-w-xl text-base leading-relaxed text-[#d0c7b6]">Договоритесь с человеком, который хочет продать технику, золото или починить телефон. Запишите его к нам на Кирова, 11. Мы сами проведём проверку и оформим сделку.</p>
          <div className="mt-5 flex flex-wrap gap-3 text-sm text-[#ead39e]">{["Без опыта оценки","Работа с телефона","Без вступительных платежей"].map(label=><span key={label} className="inline-flex items-center gap-1.5"><CheckCircle2 size={16}/>{label}</span>)}</div>
          {props.onSignup?<button type="button" className={button+" mt-6 w-full sm:w-auto"} onClick={props.onSignup}>Зарегистрироваться бесплатно <ArrowRight size={18}/></button>:<a href="/partner?signup=1" className={button+" mt-6 w-full sm:w-auto"}>Зарегистрироваться бесплатно <ArrowRight size={18}/></a>}
        </div>
        {props.heroImageSrc && <img src={props.heroImageSrc} alt="Партнёр Скупка24 общается с клиентом" className="max-h-[390px] w-full rounded-2xl object-cover" />}
      </div>
    </section>
    {props.salesEnabled&&<SalesOpportunity/>}
    <WorkOpportunities tariffs={props.tariffs} signup/>
    <EasyWorkflow/>
    <IncomeExamples tariffs={props.tariffs} referralEnabled={props.referralEnabled} rateBps={props.referralRateBps}/>
    <ReferralOpportunity tariffs={props.tariffs} referralEnabled={props.referralEnabled} rateBps={props.referralRateBps} salesReferralEnabled={props.salesReferralEnabled}/>
  </div>;
}
/** Homepage CTA. Keep the actual commerce main page focused on customers. */
export function PartnerHomepageBanner({tariffs}:{tariffs:Tariffs}) {
  return <section className="rounded-2xl border border-[#665238] bg-gradient-to-br from-[#302618] to-[#191713] p-5 text-[#f4efe6] sm:p-7">
    <h2 className="text-2xl font-semibold">Зарабатывайте вместе со Скупка24</h2><p className={"mt-2 "+muted}>Приводите клиентов на выкуп техники, ремонт и оценку золота. Проверку и сделку проводим мы.</p>
    <p className="mt-3 text-sm font-semibold text-[#efca7b]">Apple {rateLabel(tariffs.apple)} · ремонт {rateLabel(tariffs.repair)} · золото {rateLabel(tariffs.gold)}</p>
    <a className={button+" mt-4"} href="/rabota-partner">Как начать зарабатывать <ArrowRight size={18}/></a>
  </section>;
}

/** Use only when the owner enables sales and real catalog integration is ready. */
export function SalesOpportunity({onOpen}:{onOpen?:()=>void}){
  return <section className="rounded-2xl border border-[#665238] bg-gradient-to-br from-[#32271a] to-[#191713] p-5 text-[#f4efe6] sm:p-7">
    <div className="flex flex-wrap items-start gap-4"><div className="rounded-xl border border-[#6e5937] bg-[#3a2e1d] p-3"><ShoppingBag size={30} className="text-[#e6bd67]"/></div>
      <div className="min-w-[220px] flex-1"><h2 className="text-xl font-semibold sm:text-2xl">Зарабатывайте с продаж новой техники</h2><p className={"mt-2 "+muted}>В каталоге найдите товар, назначьте свою цену не ниже минимума, скопируйте объявление и запишите покупателя на получение. Оплату и выдачу проведём мы.</p>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[["Минимум магазина","46 100 ₽"],["Ваша цена","49 000 ₽"],["Ваш заработок","2 900 ₽"]].map(([label,value])=><div key={label} className="rounded-xl border border-[#665238] bg-[#201b14] p-3"><span className="text-xs text-[#b8b2a7]">{label}</span><strong className="mt-1 block text-lg text-[#efca7b]">{value}</strong></div>)}
      </div>
      <p className={"mt-2 "+muted}>Учебный пример. Доход только с фактически оплаченной и выданной продажи. Без закупки товара и вложений.</p>
      {onOpen?<button type="button" className={button+" mt-4"} onClick={onOpen}>Открыть каталог продаж <ArrowRight size={18}/></button>:<a className={button+" mt-4"} href="/partner?signup=1">Стать партнёром <ArrowRight size={18}/></a>}
      </div></div>
  </section>;
}
