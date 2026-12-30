import { resolveAccount } from "../memory/ConversationMemory.ts";
const SETTINGS_KEY = "atom.settings.v12";
const REFERRAL_KEY = "atom.referral.v12";


export type AtomLocalSettings = {
  reducedMotion: boolean;
  fiberDensity: number;
  neuronDensity: number;
  glow: number;
};

export type AtomReferralState = {
  code: string;
  createdAt: number;
  visits: number;
};

export type AtomOwnerDraft = {
  markupNote: string;
  promoDraft: string;
  knowledgeNote: string;
};

const defaultSettings: AtomLocalSettings = {
  reducedMotion: false,
  fiberDensity: 1,
  neuronDensity: 1,
  glow: 1,
};

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? ({ ...fallback, ...JSON.parse(raw) } as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value));
}

export function loadAtomSettings() {
  return read(SETTINGS_KEY, defaultSettings);
}

export function saveAtomSettings(next: AtomLocalSettings) {
  write(SETTINGS_KEY, next);
}

export function loadReferral(): AtomReferralState {
  const existing = read<AtomReferralState | null>(REFERRAL_KEY, null);
  if (existing?.code) return existing;
  const code = `ATOM-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const created = { code, createdAt: Date.now(), visits: 0 };
  write(REFERRAL_KEY, created);
  return created;
}

export function memorySummary() {
  const account = resolveAccount();
  try {return {accounts: Number(account.kind !== "guest" && !!localStorage.getItem("atom.memory.v3." + account.id))};}
  catch {return {accounts: 0};}
}
export function costSummary() {
  // A browser-wide counter cannot be presented as one person's account balance.
  return {present: false,requests: 0,duplicatesPrevented: 0,blocked: 0};
}
