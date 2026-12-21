import { useState } from "react";
import { moneyKopecks, qualificationProgress, phoneHref, ratePercent, REMINDER_TEXT, referralPageInfo, type ReferralProgramView, type ReferralRow, type ReferralFilter, type ReferralQuery } from "./referralPresentation";
const reg: Record<ReferralRow["registration"], string> = { registered:"Анкета создана", email_verified:"Почта подтверждена", active:"Работает", inactive:"Не активен" };
const starter: Record<ReferralRow["starterState"], string> = { pending:"Ожидает", available:"Доступен", paid:"Выплачен", review:"На проверке" };
const activation: Record<ReferralRow["activation"], string> = { not_qualified:"Цель 3 выкупа", active:"3% активированы", suspended:"На сверке" };
const box = "rounded-xl border border-[#413826] bg-[#201d17] p-3 sm:p-4";
const button = "rounded-lg border border-[#8b713d] px-3 py-2 font-medium text-[#ead39e] hover:bg-[#30281a]";
/** Add under existing referral tab, not another account, consent form or payment flow. */
export function PartnerReferralHub({ data, onQueryChange }: { data: ReferralProgramView; onQueryChange?: (query:ReferralQuery)=>Promise<void> }) {
  const [feedback,setFeedback] = useState("");
  const [reminderFor,setReminderFor] = useState<string|null>(null);
  const [filter,setFilter] = useState<ReferralFilter>("all");
  const [search,setSearch] = useState(data.page?.search??"");
  const [loading,setLoading] = useState(false);
  const pagination=data.page?referralPageInfo(data.page):null;
  const rows = data.page ? data.rows : data.rows.filter(row => (filter === "all" || (filter === "qualified" ? row.activation === "active" : row.activation !== "active")) && (!search.trim() || row.label.toLocaleLowerCase("ru").includes(search.trim().toLocaleLowerCase("ru"))));
  const qualified = data.page?.totalQualified ?? data.rows.filter(row=>row.activation==="active").length;
  const totalInvited=data.page?.totalAll??data.rows.length;
  async function changeQuery(changes:Partial<ReferralQuery>) {
    if (!data.page || !onQueryChange || loading) return;
    setLoading(true);setReminderFor(null);
    try { await onQueryChange({page:data.page.page,pageSize:data.page.pageSize,filter:data.page.filter,search:data.page.search,...changes}); }
    catch {setFeedback("Не удалось обновить страницу. Попробуйте ещё раз.");}
    finally {setLoading(false);}
  }
  async function copy(value: string) {
    try { await navigator.clipboard.writeText(value); setFeedback("Скопировано."); }
    catch { setFeedback("Выделите текст и скопируйте вручную."); }
  }
  return <section className="space-y-4 rounded-2xl border border-[#3b3426] bg-[#171613] p-4 text-[#f4efe6] sm:p-6" aria-label="Моя команда">
    <div><h2 className="text-xl font-semibold">Моя команда</h2><p className="mt-1 text-sm text-[#b8b2a7]">Одна ссылка для любого числа прямых приглашений — хоть 1000. Помогайте заинтересованным партнёрам довести первые сделки до результата.</p></div>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {[["Приглашено",String(totalInvited)],["Активировали 3%",String(qualified)],["За месяц",moneyKopecks(data.monthReferralKopecks)],["Доступно к выплате",moneyKopecks(data.availableReferralKopecks)]].map(([label,value])=><div key={label} className={box}><p className="text-xs text-[#b8b2a7]">{label}</p><strong className="mt-2 block text-lg">{value}</strong></div>)}
    </div>
    <div className={box}>
      <h3 className="font-semibold">{moneyKopecks(data.starterBonusKopecks)} за первые 3 выкупа {data.enabled ? "· затем " + ratePercent(data.rateBps) : ""}</h3>
      <p className="mt-2 text-sm leading-relaxed text-[#b8b2a7]">{data.enabled ? "Компания доплачивает процент от следующих подтверждённых собственных комиссий прямого приглашённого. Его заработок не уменьшается. Без оплаты за регистрацию, многоуровневых начислений и гарантии дохода." : "Дополнительный процент пока не активирован владельцем. Действуют только подтверждённые условия программы."}</p>
      {data.enabled&&data.salesReferralEnabled&&<p className="mt-2 rounded-lg border border-[#645537] p-3 text-sm text-[#ead39e]">Продажи тоже учитываются после 3 выкупов: если приглашённый заработал 2 900 ₽ на оплаченной и выданной продаже, ваша дополнительная выплата при ставке 3% — 87 ₽. Его комиссия остаётся полной.</p>}
      <label className="mt-3 block text-sm">Ваша постоянная ссылка<input readOnly value={data.link} className="mt-1 block w-full rounded-lg border border-[#645537] bg-[#27231a] p-3 text-sm"/></label>
      <button type="button" className={button+" mt-2"} onClick={()=>copy(data.link)}>Скопировать ссылку</button>
    </div>
    <div className="flex items-center justify-between gap-2"><h3 className="font-semibold">Приглашённые</h3><select aria-label="Фильтр приглашённых" className="max-w-[52%] rounded-lg border border-[#645537] bg-[#27231a] p-2 text-sm" disabled={loading||Boolean(data.page&&!onQueryChange)} value={data.page?.filter??filter} onChange={e=>{const next=e.target.value as ReferralFilter;if(data.page)void changeQuery({page:1,filter:next});else setFilter(next);}}><option value="all">Все</option><option value="qualified">Активные 3%</option><option value="pending">Не достигли цели / сверка</option></select></div>
    <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();if(data.page)void changeQuery({page:1,search:search.trim()});}}>
      <input value={search} onChange={e=>setSearch(e.target.value)} aria-label="Поиск приглашённого" placeholder="Поиск по имени" maxLength={100} className="min-w-[160px] flex-1 rounded-lg border border-[#645537] bg-[#27231a] p-2 text-sm"/>
      {data.page&&<button type="submit" className={button} disabled={loading||!onQueryChange}>Найти</button>}
    </form>
    {pagination&&data.page&&<p className="text-sm text-[#b8b2a7]">Показано {pagination.from}–{pagination.to} из {data.page.totalMatching}. Всего прямых приглашённых: {totalInvited}.</p>}
    {rows.length===0 && <p className="text-sm text-[#b8b2a7]">Нет приглашённых в этом разделе. Скопируйте ссылку и поделитесь лично с заинтересованным человеком.</p>}
    {rows.map(row=>{
      const progress=qualificationProgress(row.confirmedBuys);
      const phone=phoneHref(row.contactPhone);
      return <article key={row.inviteeId} className={box+" space-y-3"}>
        <div className="flex flex-wrap justify-between gap-2"><div><strong>{row.label}</strong><p className="text-xs text-[#b8b2a7]">{reg[row.registration]}{row.lastActivityLabel ? " · "+row.lastActivityLabel : ""}</p></div><span className="text-sm text-[#e6bd67]">{data.enabled ? activation[row.activation] : "Ожидает настройки процента"}</span></div>
        <div><div className="flex justify-between gap-2 text-sm"><span>Первые выкупы</span><strong>{progress===null ? "—" : progress+"/3"}</strong></div>{progress!==null&&<progress value={progress} max={3} className="mt-2 h-3 w-full accent-[#e6bd67]" aria-label="Подтверждённые выкупы" />}</div>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div><span className="text-[#b8b2a7]">Стартовый бонус</span><strong className="block">{moneyKopecks(row.starterBonusKopecks)} · {starter[row.starterState]}</strong></div>
          <div><span className="text-[#b8b2a7]">Бонус от сделок</span><strong className="block">{moneyKopecks(row.continuationBonusKopecks)}</strong></div>
          {typeof row.saleContinuationBonusKopecks==="number"&&<div><span className="text-[#b8b2a7]">Из них с продаж</span><strong className="block">{moneyKopecks(row.saleContinuationBonusKopecks)}</strong></div>}
          <div><span className="text-[#b8b2a7]">Следующие сделки</span><strong className="block">{row.subsequentPaidDeals}</strong></div>
          <div><span className="text-[#b8b2a7]">База процента</span><strong className="block">{moneyKopecks(row.eligibleBaseKopecks)}</strong></div>
        </div>
        {row.qualifiedAtLabel&&<p className="text-xs text-[#b8b2a7]">Порог достигнут: {row.qualifiedAtLabel}</p>}
        {phone ? <div className="flex flex-wrap gap-2"><a className={button} href={phone}>Позвонить {row.contactPhone}</a><button type="button" className={button} onClick={()=>setReminderFor(reminderFor===row.inviteeId?null:row.inviteeId)}>Напомнить</button></div> : <p className="text-xs text-[#b8b2a7]">Контакт скрыт: партнёр не разрешил делиться номером.</p>}
        {phone&&reminderFor===row.inviteeId&&<div className="space-y-2 rounded-lg border border-[#645537] p-3"><p className="text-sm">{REMINDER_TEXT}</p><button className={button} type="button" onClick={()=>copy(REMINDER_TEXT)}>Скопировать сообщение</button><p className="text-xs text-[#b8b2a7]">Отправьте лично, только если человек согласен общаться. Автоматической рассылки нет.</p></div>}
      </article>
    })}
    {pagination&&data.page&&<div className="flex items-center justify-between gap-2">
      <button type="button" className={button+" disabled:opacity-40"} disabled={loading||!onQueryChange||!pagination.hasPrevious} onClick={()=>void changeQuery({page:data.page!.page-1})}>Назад</button>
      <span className="text-xs text-[#b8b2a7]">{data.page.page} из {pagination.pages}</span>
      <button type="button" className={button+" disabled:opacity-40"} disabled={loading||!onQueryChange||!pagination.hasNext} onClick={()=>void changeQuery({page:data.page!.page+1})}>Далее</button>
    </div>}
    <p className="text-sm text-[#b8b2a7]">Всего начислено за приглашения: {moneyKopecks(data.totalReferralKopecks)}.</p>
    <p role="status" className="text-sm text-[#b8b2a7]">{feedback}</p>
  </section>;
}
