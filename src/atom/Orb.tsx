import { useEffect, useRef, useSyncExternalStore } from "react";
import { atom } from "./runtime";
import { AtomSphereEngine } from "./visual/AtomSphereEngine";
import { AtomAudioAnalyser } from "./visual/AtomAudioAnalyser";
import { brainPoint } from "./visual/AtomNeuralBrain";
import { mountPrism, statusForm } from "./sphere/atom-prism.mjs";
import { PRISM_EVENT, replyForm, type PrismSignal } from "./sphere/signals";
import { loadAtomSettings } from "./commercial/localStore";
import "./orb.css";

const POS_KEY = "atom.orb.pos.v12";

let portraits = 0;
const observers = new Set<() => void>();
function watch(notify: () => void) {
  observers.add(notify);
  return () => {
    observers.delete(notify);
  };
}
function change(n: number) {
  portraits += n;
  for (const listener of observers) listener();
}

type Size = "floating" | "hero" | "inline" | "studio" | "brand";
export function AtomOrb({ size = "inline", className = "" }: { size?: Size; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; left: number; top: number; moved: boolean }>();
  const ignoreClick = useRef(false);
  const { phase, voice, error, allowed, core, emotion } = useSyncExternalStore(atom.subscribe, atom.snapshot, atom.snapshot);
  const active = phase !== "off";
  const visible = (voice && allowed) || size === "studio" || size === "brand";
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (size === "brand" || size === "studio") {
      const prefs = loadAtomSettings();
      const host = mountPrism(el, {density: prefs.neuronDensity, getLevel: () => Math.min(1, atom.meter().raw * 5)});
      host.speed(prefs.fiberDensity);
      if (prefs.reducedMotion) host.freeze(true);
      el.style.filter = "brightness(" + Math.min(1.2, Math.max(.4, prefs.glow)) + ")";
      let timer: ReturnType<typeof setTimeout> | undefined;
      let target: HTMLElement | undefined;
      let previous = "";
      let lastPhase = atom.snapshot().phase;
      const endCue = () => {
        clearTimeout(timer);
        timer = undefined;
        target?.classList.remove("atom-highlight");
        target = undefined;
        delete el.dataset.form;
        previous = "";
      };
      const update = () => {
        const {core,emotion,phase} = atom.snapshot();
        if (timer && (core === "ERROR" || (phase === "off" && lastPhase !== "off"))) endCue();
        lastPhase = phase;
        const state = core === "USER_SPEAKING" ? "listening" : core.toLowerCase();
        host.state(state);
        if (timer) return;
        const key = core === "SUCCESS" ? replyForm(emotion) : statusForm(state);
        if (previous !== key) {
          host.set(key, { duration: core === "SUCCESS" ? .48 : .76 });
          previous = key;
        }
      };
      const reset = () => { endCue(); update(); };
      const cue = (event: Event) => {
        const {key,target: element} = (event as CustomEvent<PrismSignal>).detail;
        clearTimeout(timer);
        target?.classList.remove("atom-highlight");
        target = element;
        if (element && key === "point") { host.pointTo(element); element.classList.add("atom-highlight"); }
        else host.set(key);
        el.dataset.form = key;
        timer = setTimeout(reset, key === "idle" ? 350 : 5400);
      };
      window.addEventListener(PRISM_EVENT, cue);
      change(1);
      const unbind = atom.subscribe(update);
      update();
      return () => {
        clearTimeout(timer);
        target?.classList.remove("atom-highlight");
        window.removeEventListener(PRISM_EVENT, cue);
        unbind();
        host.destroy();
        change(-1);
      };
    }
    const compact = size === "floating" || size === "inline";
    const analyser = new AtomAudioAnalyser();
    let engine: AtomSphereEngine | undefined;
    try {
      engine = new AtomSphereEngine(el, compact);
    } catch {
      engine = undefined;
    }
    const fallback = !engine?.stats.webgl;
    if (fallback) engine?.dispose();
    const c = fallback ? el.getContext("2d", { alpha: true }) : null;
    let frame = 0,
      last = -100,
      shown = false;
    function drawCanvas(now: number) {
      if (!c || !el) return;
      if (now - last < 28) return;
      last = now;
      const { raw } = atom.meter();
      paintBrain(c, el.width, now / 1000, raw, atom.snapshot().core);
    }
    function draw(now: number) {
      if (!shown || document.hidden) return;
      frame = requestAnimationFrame(draw);
      const snap = atom.snapshot();
      engine?.visual.setState(snap.core);
      engine?.visual.setEmotion(snap.emotion);
      const meter = atom.meter();
      analyser.fromRms(meter.role === "output" ? "output" : "input", meter.raw);
      engine?.setSpectrum(meter.role === "output" ? analyser.output : analyser.input);
      if (fallback) drawCanvas(now);
    }
    function schedule() {
      cancelAnimationFrame(frame);
      if (shown && !document.hidden) {
        engine?.setVisible(true);
        frame = requestAnimationFrame(draw);
      } else engine?.setVisible(false);
    }
    function show(value: boolean) {
      if (shown === value) return;
      shown = value;
      if (size !== "floating") change(value ? 1 : -1);
      schedule();
    }
    const io = new IntersectionObserver(([entry]) => show(entry.intersectionRatio > 0.2), {
      threshold: [0, 0.2, 0.3, 1],
    });
    io.observe(el);
    const ro = new ResizeObserver(([entry]) => {
      const css = entry.contentRect.width;
      const side = Math.round(Math.min(devicePixelRatio || 1, 2) * css);
      if (side > 0 && el.width !== side) {
        el.width = el.height = side;
      }
      engine?.resize(css);
    });
    ro.observe(el);
    document.addEventListener("visibilitychange", schedule);
    return () => {
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", schedule);
      show(false);
      cancelAnimationFrame(frame);
      engine?.dispose();
    };
  }, [size, visible]);
  useEffect(() => {
    if (size !== "floating" || !button.current) return;
    try {
      const saved = JSON.parse(localStorage.getItem(POS_KEY) || "null") as { left: number; top: number } | null;
      if (!saved) return;
      const node = button.current;
      node.style.right = "auto";
      node.style.bottom = "auto";
      node.style.left = saved.left + "px";
      node.style.top = saved.top + "px";
    } catch {
      /* ignore broken saved position */
    }
  }, [size, visible]);
  if (!visible) return null;
  const label = error
    ? "Повторить подключение Атома"
    : !voice
      ? "Голос временно недоступен"
      : active
        ? "Завершить разговор с Атомом"
        : "Поговорить с Атомом";
  return (
    <button
      ref={button}
      type="button"
      className={"s24-orb s24-orb--" + size + " " + className}
      data-phase={phase}
      data-core={core}
      data-emotion={emotion}
      aria-label={label}
      title={label}
      aria-pressed={active}
      disabled={!voice && size !== "brand"}
      onPointerDown={(e) => {
        ignoreClick.current = false;
        if (size !== "floating" || !e.isPrimary || e.button !== 0) return;
        const rect = e.currentTarget.getBoundingClientRect();
        drag.current = {
          id: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          left: rect.left,
          top: rect.top,
          moved: false,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        const x = e.clientX - d.x,
          y = e.clientY - d.y;
        if (!d.moved && Math.hypot(x, y) < 8) return;
        d.moved = true;
        const node = e.currentTarget;
        const style = node.style;
        style.right = "auto";
        style.bottom = "auto";
        style.left = "clamp(6px, " + (d.left + x) + "px, calc(100vw - var(--atom-side) - 6px))";
        style.top =
          "clamp(calc(env(safe-area-inset-top,0px) + 6px), " +
          (d.top + y) +
          "px, calc(100dvh - var(--atom-side) - env(safe-area-inset-bottom,0px) - 6px))";
      }}
      onPointerUp={(e) => {
        if (e.pointerId === drag.current?.id) {
          ignoreClick.current = drag.current.moved;
          if (drag.current.moved) {
            const rect = e.currentTarget.getBoundingClientRect();
            try {
              localStorage.setItem(POS_KEY, JSON.stringify({ left: rect.left, top: rect.top }));
            } catch {
              /* ignore */
            }
          }
          drag.current = undefined;
        }
      }}
      onPointerCancel={() => {
        drag.current = undefined;
      }}
      onClick={(e) => {
        if (!ignoreClick.current || e.detail === 0) atom.toggle();
        ignoreClick.current = false;
      }}
    >
      <canvas ref={ref} width={280} height={280} aria-hidden="true" />
    </button>
  );
}
export function FloatingOrb() {
  const visible = useSyncExternalStore(
    watch,
    () => portraits > 0,
    () => false,
  );
  return visible ? null : <AtomOrb size="floating" />;
}

export function AtomPortrait({
  size = "inline",
  className,
  children,
}: {
  size?: "hero" | "inline";
  className?: string;
  children: React.ReactNode;
}) {
  const { voice, allowed } = useSyncExternalStore(atom.subscribe, atom.snapshot, atom.snapshot);
  return voice && allowed ? (
    <span className={"s24-portrait " + (className ?? "")}>
      <AtomOrb size={size} />
    </span>
  ) : (
    <>{children}</>
  );
}

function paintBrain(
  ctx: CanvasRenderingContext2D,
  w: number,
  t: number,
  level: number,
  core: string,
) {
  const cx = w / 2;
  const cy = w / 2;
  const r = w * 0.42;
  ctx.clearRect(0, 0, w, w);
  const color =
    core === "SPEAKING"
      ? "#ff9a4a"
      : core === "THINKING" || core === "PROCESSING"
        ? "#9b7bff"
        : core === "SUCCESS"
          ? "#f0c75e"
          : core === "USER_SPEAKING"
            ? "#3d8bff"
            : core === "LISTENING"
              ? "#8ec8ff"
              : "#c9d0dc";
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.08, 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.45 + level * 0.3;
  ctx.lineWidth = Math.max(1.2, w * 0.018);
  ctx.stroke();
  ctx.globalAlpha = 0.18 + 0.1 * Math.sin(t * 1.4);
  ctx.beginPath();
  ctx.arc(cx, cy, r * (0.22 + level * 0.04), 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.globalAlpha = 0.85;
  for (let i = 0; i < 90; i++) {
    const side: -1 | 1 = i % 2 === 0 ? -1 : 1;
    const [x, y] = brainPoint(side, (i * 0.37 + t * 0.08) % 1, (i * 0.17) % 1);
    const px = cx + x * r * 1.15;
    const py = cy - y * r * 1.15;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(px, py, Math.max(0.8, w * 0.012), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
