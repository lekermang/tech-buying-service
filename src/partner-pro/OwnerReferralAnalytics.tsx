import { moneyKopecks, ratioPercent, type OwnerReferralMetrics, type OwnerReferralRow } from "./referralPresentation";

const box="rounded-xl border border-[#413826] bg-[#201d17] p-4";
const muted="text-sm text-[#b8b2a7]";
/** Owner-only aggregate projection; authorization and filters performed by existing Staff server. */
export function OwnerReferralAnalytics({ metrics, rows, onOpenManager }: {
  metrics: OwnerReferralMetrics; rows: readonly OwnerReferralRow[];
  onOpenManager: (inviterId:string)=>void;
}) {
  const total=metrics.starterBonusesKopecks+metrics.continuationBonusesKopecks;
  const funnel=[["Анкеты",metrics.registered],["Email подтверждён",metrics.verified],["Активированы",metrics.activated],["Достигли 3 выкупов",metrics.qualified]] as const;
  const cards=[["Прямых приглашённых",String(metrics.registered)],
    ["Конверсия в 3 выкупа",ratioPercent(metrics.qualified,metrics.registered)],
    ["Выкупы приглашённых",String(metrics.referredBuybacks)],
    ["Все оплаченные сделки",String(metrics.referredPaidDeals)],
    ["Стартовые бонусы",moneyKopecks(metrics.starterBonusesKopecks)],
    ["Доплата 3%",moneyKopecks(metrics.continuationBonusesKopecks)],
    ...(typeof metrics.saleContinuationBonusesKopecks==="number"?[["Из них бонусы с продаж",moneyKopecks(metrics.saleContinuationBonusesKopecks)]]:[]),
    ...(typeof metrics.referredPaidSales==="number"?[["Продажи приглашённых",String(metrics.referredPaidSales)]]:[]),
    ["Всего реферальные расходы",moneyKopecks(total)],
    ["Вклад после расходов",metrics.directContributionKopecks===null?"Нет данных":moneyKopecks(metrics.directContributionKopecks)]];
  return <section className="space-y-4 rounded-2xl border border-[#3b3426] bg-[#171613] p-4 text-[#f4efe6] sm:p-6" aria-label="Аналитика рефералов">
    <div><h2 className="text-xl font-semibold">Партнёрская сеть — аналитика</h2><p className={muted}>{metrics.periodLabel} · прямые приглашения, фактические данные CRM</p></div>
    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">{cards.map(([label,value])=><div key={label} className={box}><p className={muted}>{label}</p><strong className="mt-2 block break-words text-xl text-[#e6bd67]">{value}</strong></div>)}</div>
    <div className={box}><h3 className="font-semibold">Воронка приглашённых</h3><p className={muted}>Одна когорта по дате регистрации; статусы на дату отчета.</p>
      <div className="mt-3 space-y-3">{funnel.map(([label,value])=><div key={label}><div className="flex justify-between gap-2 text-sm"><span>{label}</span><strong>{value} · {ratioPercent(value,metrics.registered)}</strong></div><progress className="mt-1 h-3 w-full accent-[#e6bd67]" value={Math.max(0,Math.min(value,metrics.registered))} max={Math.max(1,metrics.registered)} aria-label={label}/></div>)}</div>
    </div>
    <div className="grid gap-2 sm:grid-cols-3">{[["Собственные комиссии приглашённых",metrics.ownDealCommissionsKopecks],["Реферальные выплачено",metrics.paidReferralBonusesKopecks],["Реферальные ожидают",metrics.pendingReferralBonusesKopecks]].map(([label,v])=><div key={String(label)} className={box}><p className={muted}>{label}</p><strong className="text-lg">{moneyKopecks(Number(v))}</strong></div>)}</div>
    <h3 className="font-semibold">Эффективность приглашающих менеджеров</h3>
    <div className="overflow-x-auto"><table className="w-full min-w-[840px] border-collapse text-left text-sm"><thead><tr className="border-b border-[#413826] text-[#b8b2a7]">{["Менеджер","Приглашения","Активны","3 выкупа","Дальнейшие сделки","Стартовые","3%","Вклад","Активность"].map(label=><th key={label} className="p-2">{label}</th>)}</tr></thead><tbody>
      {rows.map(r=><tr key={r.inviterId} className="border-b border-[#413826]"><td className="p-2"><button type="button" className="text-[#e6bd67] underline" onClick={()=>onOpenManager(r.inviterId)}>{r.inviterLabel}</button></td><td className="p-2">{r.directRegistrations}</td><td className="p-2">{r.activated}</td><td className="p-2">{r.qualified}</td><td className="p-2">{r.subsequentDeals}</td><td className="p-2">{moneyKopecks(r.starterBonusesKopecks)}</td><td className="p-2">{moneyKopecks(r.continuationBonusesKopecks)}</td><td className="p-2">{r.contributionKopecks===null?"—":moneyKopecks(r.contributionKopecks)}</td><td className="p-2">{r.lastActivityLabel}</td></tr>)}
      {rows.length===0&&<tr><td className="p-3 text-[#b8b2a7]" colSpan={9}>Нет данных за выбранный период.</td></tr>}
    </tbody></table></div>
  </section>;
}
