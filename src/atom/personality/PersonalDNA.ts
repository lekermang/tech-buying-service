export type PersonalDNA = {
  addressAs: string;
  style: "short" | "balanced" | "detailed";
  replyLength: "short" | "medium" | "long";
  interests: string[];
  projects: string[];
  goals: string[];
  visualProfile: string;
  humor: number;
  memoryEnabled: boolean;
  privacy: {
    storePreferences: boolean;
    storeConversation: boolean;
    allowVision: boolean;
  };
};

const KEY = "atom.dna.v10";

export const DEFAULT_DNA: PersonalDNA = {
  addressAs: "",
  style: "balanced",
  replyLength: "short",
  interests: [],
  projects: [],
  goals: [],
  visualProfile: "NEUTRAL",
  humor: 0.15,
  memoryEnabled: true,
  privacy: { storePreferences: true, storeConversation: true, allowVision: false },
};

export function loadDNA(storage: Storage | MemoryStorage = safeStorage()): PersonalDNA {
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return { ...DEFAULT_DNA, privacy: { ...DEFAULT_DNA.privacy } };
    return sanitize({ ...DEFAULT_DNA, ...JSON.parse(raw) });
  } catch {
    return { ...DEFAULT_DNA, privacy: { ...DEFAULT_DNA.privacy } };
  }
}

export function saveDNA(dna: PersonalDNA, storage: Storage | MemoryStorage = safeStorage()) {
  const clean = sanitize(dna);
  if (!clean.privacy.storePreferences) {
    storage.removeItem(KEY);
    return clean;
  }
  storage.setItem(KEY, JSON.stringify(clean));
  return clean;
}

export function clearDNA(storage: Storage | MemoryStorage = safeStorage()) {
  storage.removeItem(KEY);
}

export function dnaInstruction(dna: PersonalDNA) {
  const bits = [];
  if (dna.addressAs) bits.push("Обращайся: " + dna.addressAs + ".");
  bits.push("Предпочтительная длина ответа: " + dna.replyLength + ".");
  bits.push("Стиль: " + dna.style + ".");
  if (dna.interests.length) bits.push("Интересы: " + dna.interests.slice(0, 8).join(", ") + ".");
  if (dna.projects.length) bits.push("Проекты: " + dna.projects.slice(0, 6).join(", ") + ".");
  bits.push(dna.humor < 0.1 ? "Без юмора." : "Юмор умеренный.");
  return bits.join(" ");
}

function sanitize(dna: PersonalDNA): PersonalDNA {
  return {
    addressAs: String(dna.addressAs ?? "").slice(0, 40),
    style: dna.style === "short" || dna.style === "detailed" ? dna.style : "balanced",
    replyLength: dna.replyLength === "medium" || dna.replyLength === "long" ? dna.replyLength : "short",
    interests: (dna.interests ?? []).map(String).slice(0, 12),
    projects: (dna.projects ?? []).map(String).slice(0, 12),
    goals: (dna.goals ?? []).map(String).slice(0, 12),
    visualProfile: String(dna.visualProfile ?? "NEUTRAL").slice(0, 24),
    humor: Math.max(0, Math.min(1, Number(dna.humor) || 0)),
    memoryEnabled: dna.memoryEnabled !== false,
    privacy: {
      storePreferences: dna.privacy?.storePreferences !== false,
      storeConversation: dna.privacy?.storeConversation !== false,
      allowVision: dna.privacy?.allowVision === true,
    },
  };
}

type MemoryStorage = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };

function safeStorage(): MemoryStorage {
  try {
    if (typeof localStorage !== "undefined") return localStorage;
  } catch {
    /* private mode */
  }
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}
