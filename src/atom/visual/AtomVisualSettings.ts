import type { AtomQualityMode } from "./AtomQualityController.ts";

export type AtomColorProfile = "state" | "silver" | "blue" | "electric" | "violet" | "copper" | "teal" | "gold";

export type AtomVisualSettings = {
  speed: number;
  particles: number;
  glow: number;
  linkDensity: number;
  quality: AtomQualityMode | "AUTO";
  brainScale: number;
  audioReact: number;
  colorProfile: AtomColorProfile;
};

export const DEFAULT_VISUAL_SETTINGS: AtomVisualSettings = {
  speed: 1,
  particles: 0,
  glow: 1,
  linkDensity: 0.55,
  quality: "AUTO",
  brainScale: 1,
  audioReact: 1,
  colorProfile: "state",
};

const KEY = "atom.visual.v12";
const listeners = new Set<() => void>();

export function loadVisualSettings(storage: StorageLike = safeStorage()): AtomVisualSettings {
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return { ...DEFAULT_VISUAL_SETTINGS };
    return sanitize({ ...DEFAULT_VISUAL_SETTINGS, ...JSON.parse(raw) });
  } catch {
    return { ...DEFAULT_VISUAL_SETTINGS };
  }
}

export function saveVisualSettings(next: Partial<AtomVisualSettings>, storage: StorageLike = safeStorage()) {
  const clean = sanitize({ ...loadVisualSettings(storage), ...next });
  storage.setItem(KEY, JSON.stringify(clean));
  for (const listener of listeners) listener();
  return clean;
}

export function subscribeVisualSettings(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function sanitize(input: AtomVisualSettings): AtomVisualSettings {
  const quality = input.quality;
  return {
    speed: clamp(input.speed, 0.2, 2.4),
    particles: Math.round(clamp(input.particles, 0, 16000)),
    glow: clamp(input.glow, 0.2, 2.2),
    linkDensity: clamp(input.linkDensity, 0.1, 1),
    quality: quality === "ECO" || quality === "BALANCED" || quality === "HIGH" || quality === "ULTRA" ? quality : "AUTO",
    brainScale: clamp(input.brainScale, 0.7, 1.35),
    audioReact: clamp(input.audioReact, 0, 2),
    colorProfile:
      input.colorProfile === "silver" ||
      input.colorProfile === "blue" ||
      input.colorProfile === "electric" ||
      input.colorProfile === "violet" ||
      input.colorProfile === "copper" ||
      input.colorProfile === "teal" ||
      input.colorProfile === "gold"
        ? input.colorProfile
        : "state",
  };
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, Number(value) || 0));
}

type StorageLike = { getItem(k: string): string | null; setItem(k: string, v: string): void };

function safeStorage(): StorageLike {
  try {
    if (typeof localStorage !== "undefined") return localStorage;
  } catch {
    /* private mode */
  }
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
  };
}
