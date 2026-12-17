export interface DigitalProduct {
  id: string | number;
  regionCode: string;
  regionName: string;
  nominalLabel: string;
  currencyCode?: string;
  title?: string;
  priceRub: number | null;
  available?: boolean;
  popular?: boolean;
}
export interface DigitalShowcaseProps<T extends DigitalProduct = DigitalProduct> {
  products: readonly T[];
  onBuy: (product: T) => void;
  onCabinet: () => void;
  onRetry?: () => void;
  onSupport?: () => void;
  relatedServices?: readonly {title: string; description?: string; href: string}[];
  heroImage?: string;
  heroImageSmall?: string;
  assetBase?: string;
  /** False only if the existing checkout has equivalent regional confirmation. */
  confirmRegion?: boolean;
  loading?: boolean;
  error?: boolean | string | null;
}
export interface PurchaseSnapshot {
  id: string | number;
  priceRub: number | null;
  regionCode: string;
  nominalLabel: string;
}
export function catalogRegions<T extends DigitalProduct>(products: readonly T[]): {
  code: string; name: string; count: number; min: number; flag: string; color: string; art: string; aliases: string;
}[];
export function filterProducts<T extends DigitalProduct>(products: readonly T[], options?: {
  region?: string; query?: string; sort?: "catalog" | "low" | "high";
}): T[];
export function nominalCount(n:number): string;
export function purchasable(product: DigitalProduct | null | undefined): boolean;
export function purchaseSnapshot(product: DigitalProduct): PurchaseSnapshot;
export function resolvePurchase<T extends DigitalProduct>(
  products: readonly T[], snapshot: PurchaseSnapshot | null
): {status:"unavailable"} | {status:"changed" | "ready"; product:T};
export function mountDigitalShowcase<T extends DigitalProduct>(
  root: HTMLElement, props: DigitalShowcaseProps<T>
): { update(props: DigitalShowcaseProps<T>): void; destroy(): void };
