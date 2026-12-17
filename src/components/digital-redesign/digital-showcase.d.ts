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
  heroImage?: string;
  heroImageSmall?: string;
  loading?: boolean;
  error?: boolean | string | null;
}
export function catalogRegions<T extends DigitalProduct>(products: readonly T[]): {
  code: string; name: string; count: number; min: number; flag: string; color: string;
}[];
export function filterProducts<T extends DigitalProduct>(products: readonly T[], options?: {
  region?: string; query?: string; sort?: "catalog" | "low" | "high";
}): T[];
export function mountDigitalShowcase<T extends DigitalProduct>(
  root: HTMLElement, props: DigitalShowcaseProps<T>
): { update(props: DigitalShowcaseProps<T>): void; destroy(): void };
