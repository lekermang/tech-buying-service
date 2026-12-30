export type AtomQualityMode = "ECO" | "BALANCED" | "HIGH" | "ULTRA";

export type AtomQuality = {
  mode: AtomQualityMode;
  particles: number;
  dpr: number;
  fps: number;
  webgl: boolean;
  webgpu: boolean;
};

const COUNTS: Record<AtomQualityMode, number> = {
  ECO: 1200,
  BALANCED: 3200,
  HIGH: 6400,
  ULTRA: 12000,
};

export function budgetFor(quality: AtomQuality, compact: boolean) {
  if (!compact) return quality.particles;
  return Math.min(quality.particles, quality.mode === "ECO" ? 320 : 640);
}

export function detectQuality(input: {
  width: number;
  dpr: number;
  cores?: number;
  memory?: number;
  reducedMotion?: boolean;
  webgl?: boolean;
  webgpu?: boolean;
  fps?: number;
}): AtomQuality {
  const cores = input.cores ?? 4;
  const memory = input.memory ?? 4;
  const mobile = input.width < 768;
  let mode: AtomQualityMode = "BALANCED";
  if (!input.webgl || cores <= 4 || memory <= 3 || mobile) mode = "ECO";
  else if (cores >= 8 && memory >= 8 && input.width >= 1280) mode = "HIGH";
  if (mode === "HIGH" && (input.fps ?? 60) >= 55 && cores >= 12 && memory >= 12) mode = "ULTRA";
  if ((input.fps ?? 60) < 40) mode = mode === "ULTRA" || mode === "HIGH" ? "BALANCED" : "ECO";
  if ((input.fps ?? 60) < 28) mode = "ECO";
  return {
    mode,
    particles: COUNTS[mode],
    dpr: Math.min(input.dpr || 1, mode === "ECO" ? 1.25 : 1.75),
    fps: mode === "ECO" ? 30 : 60,
    webgl: !!input.webgl,
    webgpu: !!input.webgpu,
  };
}

export class AtomQualityController {
  quality: AtomQuality;
  private frames = 0;
  private last = 0;
  private fps = 60;
  private locked = false;

  constructor(quality: AtomQuality, locked = false) {
    this.quality = quality;
    this.locked = locked;
  }

  sample(now: number) {
    this.frames++;
    if (!this.last) this.last = now;
    if (now - this.last >= 1000) {
      this.fps = (this.frames * 1000) / (now - this.last);
      this.frames = 0;
      this.last = now;
      if (!this.locked) {
        const next = detectQuality({
          width: typeof innerWidth === "number" ? innerWidth : 1280,
          dpr: typeof devicePixelRatio === "number" ? devicePixelRatio : 1,
          cores: typeof navigator !== "undefined" ? navigator.hardwareConcurrency : 4,
          memory: typeof navigator !== "undefined" ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory : 4,
          reducedMotion: this.quality.fps <= 12,
          webgl: this.quality.webgl,
          webgpu: this.quality.webgpu,
          fps: this.fps,
        });
        this.quality = { ...next, fps: this.quality.fps <= 12 ? 12 : next.fps };
      }
    }
    return this.fps;
  }
}
