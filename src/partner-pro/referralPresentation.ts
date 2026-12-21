/** Canonical server projections only; never calculate available balances in the UI. */
export type ReferralActivationState = "not_qualified" | "active" | "suspended";
export type ReferralRegistrationState = "registered" | "email_verified" | "active" | "inactive";
export type ReferralRow = {
  inviteeId: string;
  label: string;
  registration: ReferralRegistrationState;
  confirmedBuys: number;
  activation: ReferralActivationState;
  qualifiedAtLabel?: string;
  lastActivityLabel?: string;
  subsequentPaidDeals: number;
  eligibleBaseKopecks: number;
  starterState: "pending" | "available" | "paid" | "review";
  starterBonusKopecks: number;
  continuationBonusKopecks: number;
  /** Included in continuationBonusKopecks, never add twice. */
  saleContinuationBonusKopecks?: number;
  monthBonusKopecks: number;
  /** Omitted by the server unless the direct invitee gave explicit revocable contact permission. */
  contactPhone?: string | null;
};
export type ReferralFilter = "all" | "qualified" | "pending";
export type ReferralQuery = { page:number; pageSize:number; filter:ReferralFilter; search:string };
export type ReferralPage = ReferralQuery & { totalAll:number; totalQualified:number; totalMatching:number };
export function referralPageInfo(p:ReferralPage) {
  if (![p.page,p.pageSize,p.totalAll,p.totalQualified,p.totalMatching].every(Number.isSafeInteger)
      || p.page<1 || p.pageSize<1 || p.pageSize>100 || p.totalAll<0 || p.totalMatching<0
      || p.totalQualified<0 || p.totalQualified>p.totalAll || p.totalMatching>p.totalAll) return null;
  const pages=Math.max(1,Math.ceil(p.totalMatching/p.pageSize));
  if (p.page>pages) return null;
  return {pages,from:p.totalMatching===0?0:(p.page-1)*p.pageSize+1,
    to:Math.min(p.page*p.pageSize,p.totalMatching), hasPrevious:p.page>1,hasNext:p.page<pages};
}
export type ReferralProgramView = {
  enabled: boolean;
  /** True only when the server has launched sale referral accrual. */
  salesReferralEnabled?: boolean;
  link: string;
  rateBps: number;
  starterBonusKopecks: number;
  rows: readonly ReferralRow[];
  page?: ReferralPage; // server page for large teams; totals are independent of loaded rows
  totalReferralKopecks: number;
  monthReferralKopecks: number;
  availableReferralKopecks: number;
};
export function moneyKopecks(amount: number): string {
  if (!Number.isSafeInteger(amount)) return "—";
  return new Intl.NumberFormat("ru-RU", { style:"currency", currency:"RUB",
    minimumFractionDigits: amount % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(amount/100);
}
export function qualificationProgress(value: number): number | null {
  return Number.isSafeInteger(value) && value >= 0 ? Math.min(value,3) : null;
}
export function phoneHref(value?: string | null): string | null {
  return typeof value === "string" && /^\+[1-9][0-9]{7,14}$/.test(value) ? "tel:" + value : null;
}
export function ratePercent(bps: number): string {
  if (!Number.isSafeInteger(bps) || bps <= 0 || bps > 10000) return "—";
  return new Intl.NumberFormat("ru-RU",{maximumFractionDigits:2}).format(bps/100) + "%";
}
export const REMINDER_TEXT = "Привет! Как дела с первыми заявками в Скупка24? Если нужна помощь с выбором устройства, ценой или оформлением визита, напиши мне. Если сейчас неактуально, всё в порядке.";

export type OwnerReferralMetrics = {
  periodLabel: string; registered: number; verified: number; activated: number; qualified: number;
  referredBuybacks: number; referredPaidDeals: number;
  ownDealCommissionsKopecks: number; starterBonusesKopecks: number; continuationBonusesKopecks: number;
  /** Subset of continuationBonusesKopecks; not an extra expense. */
  saleContinuationBonusesKopecks?: number;
  referredPaidSales?: number;
  paidReferralBonusesKopecks: number; pendingReferralBonusesKopecks: number;
  directContributionKopecks: number | null; // from existing CRM after relevant costs, never infer from turnover
};
export type OwnerReferralRow = {
  inviterId: string; inviterLabel: string; directRegistrations: number; activated: number; qualified: number;
  subsequentDeals: number; starterBonusesKopecks: number; continuationBonusesKopecks: number;
  contributionKopecks: number | null; lastActivityLabel: string;
};
export function ratioPercent(n: number, d: number): string {
  return Number.isSafeInteger(n) && Number.isSafeInteger(d) && n >= 0 && d > 0
    ? new Intl.NumberFormat("ru-RU",{maximumFractionDigits:1}).format(n/d*100)+"%" : "—";
}
