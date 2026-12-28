import { useEffect, useRef, useSyncExternalStore } from "react";
import { atom } from "./runtime";
import { createAtomParticles } from "./particles";
import "./orb.css";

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

type Size = "floating" | "hero" | "inline" | "studio";
export function AtomOrb({ size = "inline", className = "" }: { size?: Size; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; left: number; top: number; moved: boolean }>();
  const ignoreClick = useRef(false);
  const { phase, voice, error, allowed } = useSyncExternalStore(atom.subscribe, atom.snapshot, atom.snapshot);
  const active = phase !== "off";
  const visible = (voice && allowed) || size === "studio";
  useEffect(() => {
    const el = ref.current;
    const c = el?.getContext("2d", { alpha: true });
    if (!el || !c) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const points = createAtomParticles(size === "floating" ? 500 : 1500);
    let frame = 0,
      last = -100,
      shown = false,
      prev = "";
    function draw(now: number) {
      if (!shown || document.hidden) return;
      frame = requestAnimationFrame(draw);
      if (now - last < (size === "floating" ? 40 : 30)) return;
      last = now;
      const { role, raw } = atom.meter();
      const w = el!.width;
      if (reduced.matches && prev === role + w) return;
      prev = role + w;
      points.tick(now / 1000, role, raw, reduced.matches);
      const { pos, rgba, diam } = points;
      const center = w / 2,
        radius = w / 2.42;
      const ctx = c!;
      ctx.clearRect(0, 0, w, w);
      for (let i = 0; i < diam.length; i++) {
        const k = i * 4,
          a = rgba[k + 3];
        if (a < 0.055) continue;
        const x = center + pos[3 * i] * radius,
          y = center - pos[3 * i + 1] * radius;
        const r = Math.max(0.65, diam[i] * radius * 0.53);
        ctx.fillStyle =
          "rgb(" +
          Math.round(255 * rgba[k]) +
          "," +
          Math.round(255 * rgba[k + 1]) +
          "," +
          Math.round(255 * rgba[k + 2]) +
          ")";
        ctx.globalAlpha = Math.min(1, a * 1.16);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    function schedule() {
      cancelAnimationFrame(frame);
      if (shown && !document.hidden) frame = requestAnimationFrame(draw);
    }
    function show(value: boolean) {
      if (shown === value) return;
      shown = value;
      if (size !== "floating") change(value ? 1 : -1);
      schedule();
    }
    const io = new IntersectionObserver(([entry]) => show(entry.intersectionRatio > 0.25), {
      threshold: [0, 0.25, 0.3, 1],
    });
    io.observe(el);
    const ro = new ResizeObserver(([entry]) => {
      const side = Math.round(Math.min(devicePixelRatio || 1, 2) * entry.contentRect.width);
      if (side > 0 && el.width !== side) {
        el.width = el.height = side;
        prev = "";
      }
    });
    ro.observe(el);
    document.addEventListener("visibilitychange", schedule);
    return () => {
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", schedule);
      show(false);
      cancelAnimationFrame(frame);
    };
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
      type="button"
      className={"s24-orb s24-orb--" + size + " " + className}
      data-phase={phase}
      aria-label={label}
      title={label}
      aria-pressed={active}
      disabled={!voice}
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

// Keep the current image until the original audio engine has been connected.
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
