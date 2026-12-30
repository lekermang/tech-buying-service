export type LayerId = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type ParticleCloud = {
  count: number;
  positions: Float32Array;
  seeds: Float32Array;
  layers: Float32Array;
};

const GOLDEN = Math.PI * (3 - Math.sqrt(5));

export function fibonacciSphere(count: number, radius = 1) {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / Math.max(1, count - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = GOLDEN * i;
    positions[i * 3] = Math.cos(theta) * r * radius;
    positions[i * 3 + 1] = y * radius;
    positions[i * 3 + 2] = Math.sin(theta) * r * radius;
  }
  return positions;
}

export function buildCloud(total: number): ParticleCloud {
  const shares = [0.34, 0.16, 0.16, 0.12, 0.08, 0.08, 0.06];
  const counts = shares.map((s) => Math.max(24, Math.round(total * s)));
  const count = counts.reduce((a, b) => a + b, 0);
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const layers = new Float32Array(count);
  let offset = 0;
  counts.forEach((n, layer) => {
    const radius = layer === 1 ? 0.38 : layer === 5 ? 1.16 : layer === 6 ? 1.08 : 1;
    const pts = fibonacciSphere(n, radius);
    positions.set(pts, offset * 3);
    for (let i = 0; i < n; i++) {
      seeds[offset + i] = ((offset + i) * 0.6180339887) % 1;
      layers[offset + i] = layer;
    }
    offset += n;
  });
  return { count, positions, seeds, layers };
}

export function cloudIsTransparent(cloud: ParticleCloud) {
  let minR = Infinity;
  let maxR = 0;
  for (let i = 0; i < cloud.count; i++) {
    const r = Math.hypot(cloud.positions[i * 3], cloud.positions[i * 3 + 1], cloud.positions[i * 3 + 2]);
    minR = Math.min(minR, r);
    maxR = Math.max(maxR, r);
  }
  return minR < 0.5 && maxR > 0.9;
}
