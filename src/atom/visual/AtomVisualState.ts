export const ATOM_CORE_STATES = [
  "IDLE",
  "CONNECTING",
  "LISTENING",
  "USER_SPEAKING",
  "PROCESSING",
  "THINKING",
  "SPEAKING",
  "INTERRUPTED",
  "WORKING",
  "SUCCESS",
  "ERROR",
  "DISCONNECTED",
  "SLEEP",
] as const;

export const ATOM_EMOTIONS = [
  "NEUTRAL",
  "CALM",
  "EMPATHETIC",
  "JOYFUL",
  "FOCUSED",
  "CURIOUS",
  "SUPPORTIVE",
  "ENERGETIC",
  "SERIOUS",
  "CELEBRATION",
] as const;

export type AtomCoreState = (typeof ATOM_CORE_STATES)[number];
export type AtomEmotion = (typeof ATOM_EMOTIONS)[number];

export type AtomVisualParams = {
  silver: number;
  blue: number;
  electric: number;
  copper: number;
  violet: number;
  teal: number;
  gold: number;
  red: number;
  breath: number;
  spin: number;
  turbulence: number;
  corePull: number;
  wave: number;
  orbit: number;
  glow: number;
  tightness: number;
  impulse: number;
  flow: number;
};

export type AtomVisualSnapshot = {
  state: AtomCoreState;
  emotion: AtomEmotion;
  params: AtomVisualParams;
  progress: number | null;
  reducedMotion: boolean;
};

const ZERO: AtomVisualParams = {
  silver: 0,
  blue: 0,
  electric: 0,
  copper: 0,
  violet: 0,
  teal: 0,
  gold: 0,
  red: 0,
  breath: 0.35,
  spin: 0.22,
  turbulence: 0.08,
  corePull: 0,
  wave: 0.04,
  orbit: 0,
  glow: 0.28,
  tightness: 0.5,
  impulse: 0,
  flow: 0.04,
};

const STATE_LOOK: Record<AtomCoreState, Partial<AtomVisualParams>> = {
  IDLE: { silver: 1, breath: 0.42, spin: 0.18, glow: 0.26, wave: 0.05 },
  CONNECTING: { silver: 0.55, blue: 0.45, breath: 0.5, spin: 0.28, glow: 0.34 },
  LISTENING: { blue: 1, wave: 0.22, breath: 0.38, glow: 0.4, flow: 0.12 },
  USER_SPEAKING: { electric: 1, wave: 0.72, turbulence: 0.16, glow: 0.62, spin: 0.26, flow: 0.28 },
  PROCESSING: { violet: 0.7, blue: 0.3, corePull: 0.35, spin: 0.32, glow: 0.44, flow: 0.46 },
  THINKING: { violet: 1, corePull: 0.78, turbulence: 0.2, spin: 0.36, glow: 0.5, tightness: 0.62, flow: 0.86 },
  SPEAKING: { copper: 1, wave: 0.64, glow: 0.62, breath: 0.46, spin: 0.24, flow: 0.34 },
  INTERRUPTED: { blue: 0.85, copper: 0.1, wave: 0.18, impulse: 0.35, spin: 0.3, flow: 0.22 },
  WORKING: { gold: 0.35, violet: 0.4, orbit: 1, spin: 0.42, glow: 0.48, tightness: 0.7, flow: 1 },
  SUCCESS: { gold: 0.8, silver: 0.3, impulse: 1, glow: 0.7, wave: 0.55, flow: 0.4 },
  ERROR: { red: 0.72, silver: 0.35, glow: 0.34, turbulence: 0.06, impulse: 0.2 },
  DISCONNECTED: { silver: 0.7, glow: 0.12, breath: 0.18, spin: 0.08 },
  SLEEP: { silver: 0.55, glow: 0.1, breath: 0.16, spin: 0.06, wave: 0.02 },
};

const EMOTION_LOOK: Record<AtomEmotion, Partial<AtomVisualParams>> = {
  NEUTRAL: {},
  CALM: { breath: 0.28, turbulence: 0.04, glow: 0.24, spin: 0.14 },
  EMPATHETIC: { teal: 0.45, breath: 0.32, turbulence: 0.05, glow: 0.36 },
  JOYFUL: { gold: 0.7, spin: 0.4, wave: 0.4, glow: 0.58, turbulence: 0.18 },
  FOCUSED: { tightness: 0.86, turbulence: 0.05, orbit: 0.35, spin: 0.2 },
  CURIOUS: { blue: 0.35, spin: 0.3, wave: 0.28, glow: 0.42 },
  SUPPORTIVE: { teal: 1, breath: 0.3, turbulence: 0.03, glow: 0.4, impulse: 0.04 },
  ENERGETIC: { gold: 0.4, copper: 0.25, spin: 0.46, wave: 0.5, glow: 0.6 },
  SERIOUS: { silver: 0.7, tightness: 0.74, glow: 0.22, turbulence: 0.04, spin: 0.12 },
  CELEBRATION: { gold: 1, impulse: 0.85, glow: 0.78, wave: 0.6, spin: 0.5 },
};

export function mixParams(a: AtomVisualParams, b: AtomVisualParams, t: number): AtomVisualParams {
  const k = Math.max(0, Math.min(1, t));
  const out = { ...a };
  (Object.keys(a) as (keyof AtomVisualParams)[]).forEach((key) => {
    out[key] = a[key] + (b[key] - a[key]) * k;
  });
  return out;
}

export function lookFor(state: AtomCoreState, emotion: AtomEmotion): AtomVisualParams {
  const base = { ...ZERO, ...STATE_LOOK[state] };
  const tint = EMOTION_LOOK[emotion];
  const merged = { ...base };
  (Object.keys(tint) as (keyof AtomVisualParams)[]).forEach((key) => {
    const value = tint[key];
    if (value == null) return;
    if (key === "silver" || key === "blue" || key === "electric" || key === "copper" || key === "violet" || key === "teal" || key === "gold" || key === "red") {
      merged[key] = Math.max(merged[key], value);
    } else {
      merged[key] = value;
    }
  });
  if (emotion === "SUPPORTIVE") {
    merged.impulse = Math.min(merged.impulse, 0.08);
    merged.turbulence = Math.min(merged.turbulence, 0.05);
  }
  if (state === "ERROR") merged.impulse = Math.min(merged.impulse, 0.22);
  return merged;
}

export const COLOR_PROFILES = {
  idle: "#c9d0dc",
  listening: "#9fd0ff",
  userSpeaking: "#2f7bff",
  analysis: "#8a5cff",
  speaking: "#ff8a3d",
  support: "#3ad6c8",
  success: "#f0c75e",
} as const;

export function colorFor(state: AtomCoreState, emotion: AtomEmotion) {
  if (state === "SUCCESS" || emotion === "CELEBRATION") return COLOR_PROFILES.success;
  if (emotion === "SUPPORTIVE" || emotion === "EMPATHETIC") return COLOR_PROFILES.support;
  if (state === "THINKING" || state === "PROCESSING") return COLOR_PROFILES.analysis;
  if (state === "SPEAKING") return COLOR_PROFILES.speaking;
  if (state === "USER_SPEAKING") return COLOR_PROFILES.userSpeaking;
  if (state === "LISTENING" || state === "CONNECTING") return COLOR_PROFILES.listening;
  return COLOR_PROFILES.idle;
}

export function mapRuntimePhase(
  phase: "off" | "starting" | "listening" | "input" | "waiting" | "output",
  flags: { error?: boolean; work?: boolean; interrupted?: boolean } = {},
): AtomCoreState {
  if (flags.error) return "ERROR";
  if (flags.interrupted) return "INTERRUPTED";
  if (flags.work) return "WORKING";
  switch (phase) {
    case "starting":
      return "CONNECTING";
    case "listening":
      return "LISTENING";
    case "input":
      return "USER_SPEAKING";
    case "waiting":
      return "THINKING";
    case "output":
      return "SPEAKING";
    default:
      return "IDLE";
  }
}

export class AtomVisualState {
  private state: AtomCoreState = "IDLE";
  private emotion: AtomEmotion = "NEUTRAL";
  private current = lookFor("IDLE", "NEUTRAL");
  private target = this.current;
  private progress: number | null = null;
  private reducedMotion = false;
  private last = 0;
  private transitionMs = 420;

  setReducedMotion(value: boolean) {
    this.reducedMotion = value;
  }
  setProgress(value: number | null) {
    this.progress = value == null ? null : Math.max(0, Math.min(1, value));
  }
  setState(state: AtomCoreState) {
    if (this.state === state) return;
    this.state = state;
    this.target = lookFor(this.state, this.emotion);
  }
  setEmotion(emotion: AtomEmotion) {
    if (this.emotion === emotion) return;
    this.emotion = emotion;
    this.target = lookFor(this.state, this.emotion);
  }
  snapshot(): AtomVisualSnapshot {
    return {
      state: this.state,
      emotion: this.emotion,
      params: { ...this.current },
      progress: this.progress,
      reducedMotion: this.reducedMotion,
    };
  }
  tick(now: number) {
    const dt = this.last ? Math.min(0.05, Math.max(0, (now - this.last) / 1000)) : 0.016;
    this.last = now;
    const speed = this.reducedMotion ? 1 : 1 - Math.exp(-dt / (this.transitionMs / 1000 / 3));
    this.current = mixParams(this.current, this.target, speed);
    if (this.current.impulse > 0.01) {
      this.current = { ...this.current, impulse: this.current.impulse * Math.exp(-dt / 0.45) };
    }
    return this.snapshot();
  }
}
