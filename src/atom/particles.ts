export function makeAtomMeter(analyser: AnalyserNode) {
  let data = new Float32Array(analyser.fftSize);
  return function rms() {
    if (data.length !== analyser.fftSize) data = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(data);
    let sum = 0;
    for (let i = 0; i < data.length; ++i) sum += data[i] * data[i];
    return Math.sqrt(sum / data.length);
  };
}

export function createAtomParticles(count = 1500) {
  const { PI, sin, cos, exp, min, max } = Math;
  const clamp = (x: number) => max(0, min(1, x));
  const smooth = (x: number) => {
    x = clamp(x);
    return x * x * (3 - 2 * x);
  };
  const pts: number[][] = [];
  const rings = Math.max(12, Math.round(Math.sqrt((count * PI) / 4)));
  let done = 0;
  for (let j = 0; j < rings; j++) {
    const b = PI * ((j + 0.5) / rings - 0.5);
    const end = Math.round((count * (1 - cos((PI * (j + 1)) / rings))) / 2);
    const n = end - done;
    for (let i = 0; i < n; ++i) {
      const a = (2 * PI * (i + 0.33 * sin(0.81 * j))) / n;
      pts.push([a, sin(b), cos(b), sin(a * 5 + j * 1.41)]);
    }
    done = end;
  }
  const pos = new Float32Array(count * 3),
    rgba = new Float32Array(count * 4);
  const diam = new Float32Array(count);
  const tones = [
    [
      [147, 161, 191],
      [198, 201, 212],
      [241, 210, 187],
    ],
    [
      [54, 110, 236],
      [75, 158, 255],
      [151, 213, 255],
    ],
    [
      [246, 97, 48],
      [255, 138, 66],
      [255, 190, 114],
    ],
  ];
  const rows = Array.from({ length: 49 }, () => [1, 0, 0]);
  const start = rows.map((r) => r.slice());
  let last: number | undefined,
    since = 0,
    mode = 0,
    phase = 0.6,
    level = 0,
    activity = 0;
  // Время в секундах. Роли idle, input и output. raw — линейный RMS.
  function tick(t: number, role: "idle" | "input" | "output" = "idle", raw = 0, reduced = false) {
    const dt = last == null ? 0 : min(0.1, max(0, t - last));
    last = t;
    const next = role === "input" ? 1 : role === "output" ? 2 : 0;
    if (mode !== next) {
      rows.forEach((v, i) => {
        for (let k = 0; k < 3; k++) start[i][k] = v[k];
      });
      mode = next;
      since = t;
    }
    const vol = mode ? clamp(((Number(raw) || 0) - 0.006) * 10) : 0;
    level += (vol - level) * (1 - exp(-dt / (vol > level ? 0.038 : 0.17)));
    activity += ((mode ? 1 : 0) - activity) * (1 - exp(-dt / (mode ? 0.11 : 0.24)));
    rows.forEach((v, i) => {
      const h = i / (rows.length - 1);
      const f = reduced ? 1 : smooth((t - since - (mode ? 0.29 * (1 - h) : 0.35 * h)) / 0.23);
      for (let k = 0; k < 3; k++) v[k] = start[i][k] * (1 - f) + (k === mode ? f : 0);
    });
    if (!reduced) phase += dt * (0.34 + 0.23 * activity + 0.16 * level);
    const p = reduced ? 0.6 : phase;
    const u = 0.32 + 0.33 * sin(p * 1.72),
      w = -0.29 + 0.33 * cos(p * 1.13);
    const cu = cos(u),
      su = sin(u),
      cw = cos(w),
      sw = sin(w);
    const size = reduced ? 1 : 1 + 0.009 * sin(4 * p) + 0.083 * activity + 0.052 * level;
    for (let i = 0; i < count; i++) {
      const [a, h, ring, seed] = pts[i];
      const angle = a + p + 0.16 * sin(h * 4 + 2 * p) + 0.045 * cos(6 * h - 3 * p);
      const x = ring * cos(angle),
        z0 = ring * sin(angle);
      const y = h * cu - z0 * su,
        z = h * su + z0 * cu;
      const wave = sin(5 * x + 3 * z - 8 * p) * cos(5 * y + 5 * p);
      const s = (0.991 / (1 - 0.132 * z)) * (reduced ? 1 : 1 + (0.007 + 0.02 * level) * wave);
      const X = (x * cw - y * sw) * s,
        Y = (y * cw + x * sw) * s;
      const mix = rows[Math.round(clamp(0.5 + 0.5 * Y) * 48)];
      const l = 0.5 + 0.5 * cos(X * 4 - Y * 3 - 3 * p);
      const energy = 0.51 * l * l + 0.17 * seed + 0.13 * wave + 0.33 * level;
      const front = max(0, z);
      const opacity = z < 0 ? 0.032 + 0.38 * (1 + z) ** 5 : 0.53 + 0.29 * front;
      const d = 0.084 + 0.024 * front + 0.011 * energy + (reduced ? 0 : 0.005 * level);
      const tier = energy > 0.765 ? 2 : energy > 0.21 ? 1 : 0;
      pos[3 * i] = X * size;
      pos[3 * i + 1] = -Y * size;
      pos[3 * i + 2] = z;
      const gray = Y > 0.27 && energy > 0.39 ? 2 : Y < -0.22 ? 0 : 1;
      for (let k = 0; k < 3; k++) {
        rgba[4 * i + k] =
          (tones[0][gray][k] * mix[0] + tones[1][tier][k] * mix[1] + tones[2][tier][k] * mix[2]) / 255;
      }
      rgba[4 * i + 3] = clamp(opacity * (0.91 + 0.47 * energy) * (1 - 0.14 * mix[0]));
      diam[i] = d * 0.33 * Math.sqrt(800 / count) * size;
    }
    return { level, activity };
  }
  return { pos, rgba, diam, tick };
}
