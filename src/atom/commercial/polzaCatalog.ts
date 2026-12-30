import type { DirectionId } from "./catalog";

/** Public catalog. Official docs: no authentication, no generation charge. */
export const POLZA_CATALOG_URL = "https://polza.ai/api/v1/models";

export type PolzaCatalogType =
  | "chat"
  | "image"
  | "video"
  | "music"
  | "tts"
  | "stt"
  | "embedding"
  | "classification"
  | "3d";

export type PolzaCatalogModel = {
  id: string;
  name: string;
  type: string;
  promptPerMillion?: string;
  completionPerMillion?: string;
  currency?: string;
};

export type PolzaCatalogSnapshot = {
  fetchedAt: string;
  total: number;
  byType: Record<string, number>;
  models: PolzaCatalogModel[];
};

export type AtomRouteDecision = {
  direction: DirectionId | "workspace";
  catalogType: PolzaCatalogType;
  liveAtomModel: "BLOCKED";
  completions: "BLOCKED";
  generation: "NOT IMPLEMENTED" | "BLOCKED";
  reason: string;
};

const DIRECTION_CATALOG_TYPE: Record<DirectionId, PolzaCatalogType> = {
  life: "chat",
  business: "chat",
  image: "image",
  video: "video",
  music: "music",
  dev: "chat",
  agents: "chat",
  research: "chat",
  office: "chat",
  academy: "chat",
  vision: "image",
  memory: "chat",
};

export function routeAtomDirection(direction: DirectionId | "workspace"): AtomRouteDecision {
  const catalogType = direction === "workspace" ? "chat" : DIRECTION_CATALOG_TYPE[direction];
  const generation =
    catalogType === "image" || catalogType === "video" || catalogType === "music"
      ? "NOT IMPLEMENTED"
      : "BLOCKED";
  return {
    direction,
    catalogType,
    liveAtomModel: "BLOCKED",
    completions: "BLOCKED",
    generation,
    reason:
      "Public Polza catalog can be listed. ATOM ask stays on same-origin /api/atom/ask. Completions need a server key and would spend budget. Live ATOM model id is unknown.",
  };
}

function asModel(raw: unknown): PolzaCatalogModel | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  if (typeof item.id !== "string" || typeof item.name !== "string") return null;
  const top = item.top_provider && typeof item.top_provider === "object" ? (item.top_provider as Record<string, unknown>) : null;
  const pricing = top?.pricing && typeof top.pricing === "object" ? (top.pricing as Record<string, unknown>) : null;
  return {
    id: item.id,
    name: item.name,
    type: typeof item.type === "string" ? item.type : "unknown",
    promptPerMillion: typeof pricing?.prompt_per_million === "string" ? pricing.prompt_per_million : undefined,
    completionPerMillion: typeof pricing?.completion_per_million === "string" ? pricing.completion_per_million : undefined,
    currency: typeof pricing?.currency === "string" ? pricing.currency : undefined,
  };
}

export function parsePolzaCatalog(payload: unknown, fetchedAt = new Date().toISOString()): PolzaCatalogSnapshot {
  const data = payload && typeof payload === "object" ? (payload as { data?: unknown }).data : null;
  const models = Array.isArray(data) ? data.map(asModel).filter((item): item is PolzaCatalogModel => !!item) : [];
  const byType: Record<string, number> = {};
  for (const model of models) byType[model.type] = (byType[model.type] ?? 0) + 1;
  return { fetchedAt, total: models.length, byType, models };
}

export async function fetchPolzaCatalog(
  fetcher: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<PolzaCatalogSnapshot> {
  const response = await fetcher(POLZA_CATALOG_URL, {
    method: "GET",
    headers: { Accept: "application/json" },
    signal,
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`catalog ${response.status}`);
  return parsePolzaCatalog(await response.json());
}

export function catalogPriceLine(model: PolzaCatalogModel | undefined) {
  if (!model?.promptPerMillion || !model.completionPerMillion || !model.currency) return null;
  return `${model.id}: ${model.promptPerMillion} ${model.currency} / 1M input, ${model.completionPerMillion} ${model.currency} / 1M output`;
}
