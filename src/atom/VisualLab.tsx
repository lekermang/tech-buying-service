import { useEffect, useRef, useState } from "react";
import { ATOM_CORE_STATES, ATOM_EMOTIONS, type AtomCoreState, type AtomEmotion } from "./visual/AtomVisualState";
import { AtomSphereEngine } from "./visual/AtomSphereEngine";
import {
  DEFAULT_VISUAL_SETTINGS,
  loadVisualSettings,
  saveVisualSettings,
  type AtomColorProfile,
  type AtomVisualSettings,
} from "./visual/AtomVisualSettings";
import type { AtomQualityMode } from "./visual/AtomQualityController";
import "./orb.css";

function allowed() {
  if (typeof location === "undefined") return false;
  if (location.hostname === "localhost" || location.hostname === "127.0.0.1") return true;
  return new URLSearchParams(location.search).get("lab") === "atom-v12" && import.meta.env.DEV;
}

const PROFILES: AtomColorProfile[] = ["state", "silver", "blue", "electric", "violet", "copper", "teal", "gold"];
const QUALITIES: Array<AtomVisualSettings["quality"]> = ["AUTO", "ECO", "BALANCED", "HIGH", "ULTRA"];

export default function VisualLab() {
  const large = useRef<HTMLCanvasElement>(null);
  const compact = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<AtomCoreState>("IDLE");
  const emotionRef = useRef<AtomEmotion>("NEUTRAL");
  const audioRef = useRef(0);
  const [state, setState] = useState<AtomCoreState>("IDLE");
  const [emotion, setEmotion] = useState<AtomEmotion>("NEUTRAL");
  const [settings, setSettings] = useState<AtomVisualSettings>(() => loadVisualSettings());
  const [stats, setStats] = useState({ fps: 0, particles: 0, quality: "ECO", links: 0, amp: 0 });

  useEffect(() => {
    if (!allowed() || !large.current || !compact.current) return;
    const big = new AtomSphereEngine(large.current, false);
    const small = new AtomSphereEngine(compact.current, true);
    big.resize(320);
    small.resize(96);
    let raf = 0;
    let shown = 0;
    const loop = (now: number) => {
      big.visual.setState(stateRef.current);
      small.visual.setState(stateRef.current);
      big.visual.setEmotion(emotionRef.current);
      small.visual.setEmotion(emotionRef.current);
      const spectrum = { rms: audioRef.current, low: audioRef.current * 0.7, mid: audioRef.current, high: audioRef.current * 0.4, vad: audioRef.current > 0.02 };
      big.setSpectrum(spectrum);
      small.setSpectrum(spectrum);
      if (now - shown > 500) {
        shown = now;
        setStats({
          fps: big.stats.fps,
          particles: big.stats.particles,
          quality: big.stats.quality,
          links: big.stats.links,
          amp: audioRef.current,
        });
      }
      raf = requestAnimationFrame(loop);
    };
    big.start();
    small.start();
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      big.dispose();
      small.dispose();
    };
  }, []);

  function patch(next: Partial<AtomVisualSettings>) {
    setSettings(saveVisualSettings(next));
  }

  if (!allowed()) {
    return (
      <main style={{ padding: 24, color: "#ddd", background: "#0b0d12", minHeight: "100vh" }}>
        Страница лаборатории закрыта для обычных пользователей.
      </main>
    );
  }

  return (
    <main style={{ padding: 24, color: "#e8edf7", background: "#07090e", minHeight: "100vh", fontFamily: "Manrope, sans-serif" }}>
      <h1>ATOM Visual Lab V12</h1>
      <p>Цифровой мозг внутри прозрачной сферы. Это визуализация состояния разговора, не чтение мыслей модели. Голос Deep_Voice_Man не меняется.</p>
      <div style={{ display: "flex", gap: 24, flexWrap: "wrap", alignItems: "end" }}>
        <div>
          <div style={{ width: 320, height: 320 }}>
            <canvas ref={large} width={640} height={640} style={{ width: "100%", height: "100%" }} />
          </div>
          <p>Большой ATOM</p>
        </div>
        <div>
          <div style={{ width: 96, height: 96 }}>
            <canvas ref={compact} width={192} height={192} style={{ width: "100%", height: "100%" }} />
          </div>
          <p>Компактный ATOM</p>
        </div>
      </div>
      <p>
        FPS {stats.fps} · нейроны {stats.particles} · связи {stats.links} · качество {stats.quality} · звук {stats.amp.toFixed(2)}
      </p>
      <p>
        Состояние {state} · эмоция {emotion}
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {ATOM_CORE_STATES.map((id) => (
          <button key={id} type="button" onClick={() => { stateRef.current = id; setState(id); }}>
            {id}
          </button>
        ))}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
        {ATOM_EMOTIONS.map((id) => (
          <button key={id} type="button" onClick={() => { emotionRef.current = id; setEmotion(id); }}>
            {id}
          </button>
        ))}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
        {PROFILES.map((id) => (
          <button key={id} type="button" onClick={() => patch({ colorProfile: id })}>
            {id}
          </button>
        ))}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
        {QUALITIES.map((id) => (
          <button key={id} type="button" onClick={() => patch({ quality: id as AtomQualityMode | "AUTO" })}>
            {id}
          </button>
        ))}
      </div>
      <label style={{ display: "block", marginTop: 12 }}>
        Скорость {settings.speed.toFixed(2)}
        <input type="range" min={0.2} max={2.4} step={0.05} value={settings.speed} onChange={(e) => patch({ speed: Number(e.target.value) })} />
      </label>
      <label style={{ display: "block" }}>
        Частицы {settings.particles || "авто"}
        <input type="range" min={0} max={12000} step={100} value={settings.particles} onChange={(e) => patch({ particles: Number(e.target.value) })} />
      </label>
      <label style={{ display: "block" }}>
        Свечение {settings.glow.toFixed(2)}
        <input type="range" min={0.2} max={2.2} step={0.05} value={settings.glow} onChange={(e) => patch({ glow: Number(e.target.value) })} />
      </label>
      <label style={{ display: "block" }}>
        Плотность связей {settings.linkDensity.toFixed(2)}
        <input type="range" min={0.1} max={1} step={0.05} value={settings.linkDensity} onChange={(e) => patch({ linkDensity: Number(e.target.value) })} />
      </label>
      <label style={{ display: "block" }}>
        Размер мозга {settings.brainScale.toFixed(2)}
        <input type="range" min={0.7} max={1.35} step={0.01} value={settings.brainScale} onChange={(e) => patch({ brainScale: Number(e.target.value) })} />
      </label>
      <label style={{ display: "block" }}>
        Реакция на звук {settings.audioReact.toFixed(2)}
        <input type="range" min={0} max={2} step={0.05} value={settings.audioReact} onChange={(e) => patch({ audioReact: Number(e.target.value) })} />
      </label>
      <label style={{ display: "block" }}>
        Проверочный уровень звука
        <input type="range" min={0} max={0.4} step={0.01} defaultValue={0} onChange={(e) => { audioRef.current = Number(e.target.value); }} />
      </label>
      <p>
        <button type="button" onClick={() => setSettings(saveVisualSettings(DEFAULT_VISUAL_SETTINGS))}>
          Сбросить настройки
        </button>
      </p>
    </main>
  );
}
