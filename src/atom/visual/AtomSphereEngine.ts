import * as THREE from "three";
import { buildNeuralBrain, linkPositions, type NeuralBrain } from "./AtomNeuralBrain.ts";
import {
  BRAIN_FRAG,
  BRAIN_VERT,
  CORE_FRAG,
  CORE_VERT,
  IMPULSE_FRAG,
  IMPULSE_VERT,
  LINK_FRAG,
  LINK_VERT,
  NEURON_FRAG,
  NEURON_VERT,
  SHELL_FRAG,
  SHELL_VERT,
  WAVE_FRAG,
  WAVE_VERT,
} from "./AtomNeuralShaders.ts";
import { AtomQualityController, detectQuality, type AtomQuality, type AtomQualityMode } from "./AtomQualityController.ts";
import { loadVisualSettings, subscribeVisualSettings, type AtomVisualSettings } from "./AtomVisualSettings.ts";
import { AtomVisualState, type AtomVisualSnapshot } from "./AtomVisualState.ts";
import type { Spectrum } from "./AtomAudioAnalyser.ts";

export type EngineStats = {
  fps: number;
  particles: number;
  quality: string;
  webgl: boolean;
  links: number;
};

const PROFILE_COLOR: Record<string, string> = {
  silver: "#c9d0dc",
  blue: "#8ec8ff",
  electric: "#3d8bff",
  violet: "#9b7bff",
  copper: "#ff9a4a",
  teal: "#5ee0d0",
  gold: "#f0c75e",
};

export class AtomSphereEngine {
  readonly canvas: HTMLCanvasElement;
  readonly visual = new AtomVisualState();
  stats: EngineStats = { fps: 0, particles: 0, quality: "ECO", webgl: false, links: 0 };
  private renderer?: THREE.WebGLRenderer;
  private scene?: THREE.Scene;
  private camera?: THREE.PerspectiveCamera;
  private root?: THREE.Group;
  private brain?: NeuralBrain;
  private neuronMat?: THREE.ShaderMaterial;
  private linkMat?: THREE.ShaderMaterial;
  private impulseMat?: THREE.ShaderMaterial;
  private nodeMat?: THREE.MeshBasicMaterial;
  private shellMat?: THREE.ShaderMaterial;
  private brainMat?: THREE.ShaderMaterial;
  private coreMat?: THREE.ShaderMaterial;
  private waveMat?: THREE.ShaderMaterial;
  private impulseGeo?: THREE.BufferGeometry;
  private impulsePos?: Float32Array;
  private impulseState: { edge: number; t: number; speed: number }[] = [];
  private quality: AtomQualityController;
  private settings: AtomVisualSettings;
  private unsub?: () => void;
  private raf = 0;
  private running = false;
  private visible = true;
  private compact = false;
  private spectrum: Spectrum = { rms: 0, low: 0, mid: 0, high: 0, vad: false };

  constructor(canvas: HTMLCanvasElement, compact = false) {
    this.canvas = canvas;
    this.compact = compact;
    this.settings = loadVisualSettings();
    const webgl = !!canvas.getContext("webgl2") || !!canvas.getContext("webgl");
    const quality = this.resolveQuality(webgl);
    this.quality = new AtomQualityController(quality, this.settings.quality !== "AUTO");
    this.visual.setReducedMotion(false);
    if (webgl) this.mount(quality);
    else this.stats = { fps: 0, particles: quality.particles, quality: quality.mode, webgl: false, links: 0 };
    this.unsub = subscribeVisualSettings(() => {
      this.settings = loadVisualSettings();
      this.rebuild();
    });
  }

  setSpectrum(spectrum: Spectrum) {
    this.spectrum = spectrum;
  }
  setVisible(value: boolean) {
    this.visible = value;
    if (value) this.start();
    else this.stop();
  }
  resize(css: number) {
    const dpr = this.quality.quality.dpr;
    const side = Math.max(32, Math.round(css * dpr));
    if (this.canvas.width !== side) {
      this.canvas.width = side;
      this.canvas.height = side;
    }
    this.renderer?.setSize(side, side, false);
    this.camera?.updateProjectionMatrix();
  }
  snapshot(): AtomVisualSnapshot {
    return this.visual.snapshot();
  }
  start() {
    if (this.running || !this.renderer) return;
    this.running = true;
    const loop = (now: number) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      if (!this.visible || document.hidden) return;
      const minDelta = 1000 / this.quality.quality.fps;
      if ((loop as unknown as { last?: number }).last && now - ((loop as unknown as { last?: number }).last ?? 0) < minDelta * 0.85)
        return;
      (loop as unknown as { last?: number }).last = now;
      const fps = this.quality.sample(now);
      this.draw(now, fps);
    };
    this.raf = requestAnimationFrame(loop);
  }
  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }
  dispose() {
    this.stop();
    this.unsub?.();
    this.clearScene();
    this.renderer?.dispose();
  }

  private resolveQuality(webgl: boolean): AtomQuality {
    const detected = detectQuality({
      width: typeof innerWidth === "number" ? innerWidth : 1280,
      dpr: typeof devicePixelRatio === "number" ? devicePixelRatio : 1,
      cores: typeof navigator !== "undefined" ? navigator.hardwareConcurrency : 4,
      memory: typeof navigator !== "undefined" ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory : 4,
      reducedMotion: false,
      webgl,
      webgpu: typeof navigator !== "undefined" && "gpu" in navigator,
    });
    const mode = this.settings.quality === "AUTO" ? detected.mode : this.settings.quality;
    const table: Record<AtomQualityMode, number> = { ECO: 900, BALANCED: 2800, HIGH: 5600, ULTRA: 9000 };
    let particles = this.settings.particles > 0 ? this.settings.particles : table[mode];
    if (this.compact) particles = Math.max(280, Math.round(particles * 0.38));
    return { ...detected, mode, particles, fps: mode === "ECO" || this.compact ? 30 : 60 };
  }

  private mount(quality: AtomQuality) {
    const renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      alpha: true,
      antialias: quality.mode !== "ECO" && !this.compact,
      premultipliedAlpha: true,
      powerPreference: quality.mode === "ECO" ? "low-power" : "high-performance",
    });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(1);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 20);
    camera.position.set(0.12, 0.06, 3.5);
    camera.lookAt(0, 0, 0);
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.buildScene(quality);
    this.canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.stop();
    });
    this.canvas.addEventListener("webglcontextrestored", () => this.start());
  }

  private rebuild() {
    if (!this.renderer) return;
    const quality = this.resolveQuality(true);
    this.quality = new AtomQualityController(quality, this.settings.quality !== "AUTO");
    this.clearScene();
    this.buildScene(quality);
  }

  private buildScene(quality: AtomQuality) {
    if (!this.scene) return;
    const brain = buildNeuralBrain(quality.particles, this.settings.linkDensity);
    this.brain = brain;
    const root = new THREE.Group();
    const color = new THREE.Color("#c9d0dc");
    this.shellMat = shader(SHELL_VERT, SHELL_FRAG, { uColor: color, uGlow: 1, uLevel: 0 }, true);
    this.brainMat = shader(BRAIN_VERT, BRAIN_FRAG, {
      uColor: color,
      uGlow: 1,
      uFocus: 0,
      uFlow: 0.04,
      uTime: 0,
      uBreath: 0.4,
      uScale: this.settings.brainScale,
    });
    this.coreMat = shader(CORE_VERT, CORE_FRAG, { uColor: color, uGlow: 1, uTime: 0, uBreath: 0.4, uLevel: 0 }, true);
    this.waveMat = shader(WAVE_VERT, WAVE_FRAG, { uColor: color, uWave: 0.1, uLevel: 0, uTime: 0 }, true);
    this.neuronMat = shader(NEURON_VERT, NEURON_FRAG, {
      uColor: color,
      uGlow: 1,
      uImpulse: 0,
      uTime: 0,
      uBreath: 0.4,
      uLevel: 0,
      uPoint: this.compact ? 5.4 : quality.mode === "ECO" ? 4.6 : 3.6,
      uScale: this.settings.brainScale,
    }, true);
    this.linkMat = shader(LINK_VERT, LINK_FRAG, {
      uColor: color,
      uGlow: 1,
      uDensity: this.settings.linkDensity,
      uScale: this.settings.brainScale,
      uBreath: 0.4,
      uTime: 0,
    }, true);
    this.impulseMat = shader(IMPULSE_VERT, IMPULSE_FRAG, {
      uColor: color,
      uPoint: this.compact ? 6 : 4.4,
      uScale: this.settings.brainScale,
    }, true);

    const shell = new THREE.Mesh(new THREE.SphereGeometry(1.08, this.compact ? 24 : 48, this.compact ? 16 : 32), this.shellMat);
    const volume = new THREE.Mesh(brainMesh(this.compact ? 18 : 36), this.brainMat);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 16), this.coreMat);
    const waveA = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.012, 8, 64), this.waveMat);
    const waveB = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.008, 8, 64), this.waveMat);
    waveA.rotation.x = Math.PI / 2.4;
    waveB.rotation.x = Math.PI / 1.8;

    const neuronGeo = new THREE.BufferGeometry();
    neuronGeo.setAttribute("position", new THREE.BufferAttribute(brain.neurons, 3));
    neuronGeo.setAttribute("aSeed", new THREE.BufferAttribute(brain.seeds, 1));
    const neurons = new THREE.Points(neuronGeo, this.neuronMat);
    const nodeCount = Math.min(this.compact ? 48 : 160, brain.neuronCount);
    this.nodeMat = new THREE.MeshBasicMaterial({ color: 0xc9d0dc, transparent: true, opacity: 0.85 });
    const nodes = new THREE.InstancedMesh(new THREE.SphereGeometry(this.compact ? 0.018 : 0.012, 6, 6), this.nodeMat, nodeCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < nodeCount; i++) {
      const idx = Math.floor((i / nodeCount) * brain.neuronCount);
      dummy.position.set(brain.neurons[idx * 3], brain.neurons[idx * 3 + 1], brain.neurons[idx * 3 + 2]);
      dummy.scale.setScalar(this.settings.brainScale);
      dummy.updateMatrix();
      nodes.setMatrixAt(i, dummy.matrix);
    }
    nodes.instanceMatrix.needsUpdate = true;

    const linkGeo = new THREE.BufferGeometry();
    linkGeo.setAttribute("position", new THREE.BufferAttribute(linkPositions(brain), 3));
    const links = new THREE.LineSegments(linkGeo, this.linkMat);

    const impulseCount = Math.max(12, Math.round(brain.linkCount * 0.35));
    this.impulsePos = new Float32Array(impulseCount * 3);
    this.impulseState = Array.from({ length: impulseCount }, (_, i) => ({
      edge: i % Math.max(1, brain.linkCount),
      t: (i * 0.17) % 1,
      speed: 0.35 + (i % 5) * 0.08,
    }));
    this.impulseGeo = new THREE.BufferGeometry();
    this.impulseGeo.setAttribute("position", new THREE.BufferAttribute(this.impulsePos, 3));
    const impulses = new THREE.Points(this.impulseGeo, this.impulseMat);

    const orbitGeo = new THREE.BufferGeometry();
    orbitGeo.setAttribute("position", new THREE.BufferAttribute(brain.orbits, 3));
    const orbits = new THREE.Points(orbitGeo, this.neuronMat);

    root.add(shell, volume, core, waveA, waveB, links, neurons, nodes, impulses, orbits);
    this.scene.add(root);
    this.root = root;
    this.stats = {
      fps: 0,
      particles: brain.neuronCount,
      quality: quality.mode,
      webgl: true,
      links: brain.linkCount,
    };
  }

  private clearScene() {
    if (!this.scene || !this.root) return;
    this.scene.remove(this.root);
    this.root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      mesh.geometry?.dispose();
    });
    this.shellMat?.dispose();
    this.brainMat?.dispose();
    this.coreMat?.dispose();
    this.waveMat?.dispose();
    this.neuronMat?.dispose();
    this.linkMat?.dispose();
    this.impulseMat?.dispose();
    this.nodeMat?.dispose();
    this.root = undefined;
  }

  private draw(now: number, fps: number) {
    if (!this.renderer || !this.scene || !this.camera || !this.root || !this.brain) return;
    const snap = this.visual.tick(now);
    const p = snap.params;
    const t = (now / 1000) * this.settings.speed;
    const level = this.spectrum.rms * this.settings.audioReact;
    const color = this.pickColor(p);
    this.root.rotation.y = t * (0.18 + p.spin);
    this.root.rotation.x = Math.sin(t * 0.35) * 0.12;
    const glow = p.glow * this.settings.glow;
    setColor(this.shellMat, color, glow, level, t, p);
    setColor(this.brainMat, color, glow, level, t, p);
    setColor(this.coreMat, color, glow, level, t, p);
    setColor(this.waveMat, color, glow, level, t, p);
    setColor(this.neuronMat, color, glow, level, t, p);
    setColor(this.linkMat, color, glow, level, t, p);
    setColor(this.impulseMat, color, glow, level, t, p);
    if (this.brainMat) {
      this.brainMat.uniforms.uFocus.value = p.tightness;
      this.brainMat.uniforms.uFlow.value = p.flow;
    }
    if (this.waveMat) this.waveMat.uniforms.uWave.value = p.wave + level * 0.4;
    if (this.neuronMat) this.neuronMat.uniforms.uImpulse.value = p.impulse + level;
    if (this.nodeMat) this.nodeMat.color.copy(color);
    this.advanceImpulses(0.016 * this.settings.speed * (0.7 + p.impulse + level));
    this.renderer.render(this.scene, this.camera);
    this.stats = { ...this.stats, fps: Math.round(fps) };
  }

  private pickColor(p: AtomVisualSnapshot["params"]) {
    if (this.settings.colorProfile !== "state") return new THREE.Color(PROFILE_COLOR[this.settings.colorProfile]);
    const color = new THREE.Color(0, 0, 0);
    color.r = 0.79 * p.silver + 0.56 * p.blue + 0.24 * p.electric + 1 * p.copper + 0.61 * p.violet + 0.37 * p.teal + 0.94 * p.gold + 0.83 * p.red;
    color.g = 0.82 * p.silver + 0.78 * p.blue + 0.55 * p.electric + 0.6 * p.copper + 0.48 * p.violet + 0.88 * p.teal + 0.78 * p.gold + 0.42 * p.red;
    color.b = 0.86 * p.silver + 1 * p.blue + 1 * p.electric + 0.29 * p.copper + 1 * p.violet + 0.82 * p.teal + 0.37 * p.gold + 0.42 * p.red;
    const w = Math.max(0.001, p.silver + p.blue + p.electric + p.copper + p.violet + p.teal + p.gold + p.red);
    return color.multiplyScalar(1 / w);
  }

  private advanceImpulses(dt: number) {
    if (!this.brain || !this.impulsePos || !this.impulseGeo) return;
    for (let i = 0; i < this.impulseState.length; i++) {
      const pulse = this.impulseState[i];
      pulse.t += dt * pulse.speed;
      if (pulse.t > 1) {
        pulse.t -= 1;
        pulse.edge = (pulse.edge + 3) % Math.max(1, this.brain.linkCount);
      }
      const a = this.brain.links[pulse.edge * 2];
      const b = this.brain.links[pulse.edge * 2 + 1];
      this.impulsePos[i * 3] = lerp(this.brain.neurons[a * 3], this.brain.neurons[b * 3], pulse.t);
      this.impulsePos[i * 3 + 1] = lerp(this.brain.neurons[a * 3 + 1], this.brain.neurons[b * 3 + 1], pulse.t);
      this.impulsePos[i * 3 + 2] = lerp(this.brain.neurons[a * 3 + 2], this.brain.neurons[b * 3 + 2], pulse.t);
    }
    this.impulseGeo.attributes.position.needsUpdate = true;
  }
}

function shader(
  vertexShader: string,
  fragmentShader: string,
  uniforms: Record<string, THREE.IUniform["value"]>,
  additive = false,
) {
  const packed: Record<string, THREE.IUniform> = {};
  for (const [key, value] of Object.entries(uniforms)) packed[key] = { value };
  return new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: packed,
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    side: THREE.DoubleSide,
  });
}

function setColor(
  material: THREE.ShaderMaterial | undefined,
  color: THREE.Color,
  glow: number,
  level: number,
  time: number,
  p: AtomVisualSnapshot["params"],
) {
  if (!material) return;
  if (material.uniforms.uColor) material.uniforms.uColor.value = color;
  if (material.uniforms.uGlow) material.uniforms.uGlow.value = glow;
  if (material.uniforms.uLevel) material.uniforms.uLevel.value = level;
  if (material.uniforms.uTime) material.uniforms.uTime.value = time;
  if (material.uniforms.uBreath) material.uniforms.uBreath.value = p.breath;
}

function brainMesh(detail: number) {
  const geo = new THREE.SphereGeometry(0.78, detail, Math.round(detail * 0.7));
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const side = x >= 0 ? 1 : -1;
    x = side * (Math.abs(x) * 0.4 + 0.26);
    y *= 0.6;
    z *= 0.78;
    const fold = 0.05 * Math.sin(x * 18 + y * 9) * Math.cos(z * 15);
    pos.setXYZ(i, x * (1 + fold), y * (1 + fold) - 0.03, z * (1 + fold));
  }
  geo.computeVertexNormals();
  return geo;
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}
