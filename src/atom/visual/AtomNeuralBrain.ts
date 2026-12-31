export type NeuralBrain = {
  neurons: Float32Array;
  seeds: Float32Array;
  neuronCount: number;
  links: Uint16Array;
  linkCount: number;
  orbits: Float32Array;
  orbitCount: number;
};

const GOLDEN = Math.PI * (3 - Math.sqrt(5));

export function brainPoint(side: -1 | 1, u: number, v: number): [number, number, number] {
  const theta = u * Math.PI * 2;
  const phi = 0.18 + v * Math.PI * 0.78;
  let x = Math.sin(phi) * Math.cos(theta);
  let y = Math.cos(phi);
  let z = Math.sin(phi) * Math.sin(theta);
  x = Math.sign(x || side) * (Math.abs(x) * 0.28 + 0.3);
  y *= 0.62;
  z *= 0.8;
  const fold = 0.05 * Math.sin(x * 18 + y * 9) * Math.cos(z * 15 + side);
  const ridge = 0.022 * Math.sin((x + z) * 26);
  const scale = 1 + fold + ridge;
  return [x * scale, y * scale - 0.03, z * scale];
}

export function buildNeuralBrain(neuronCount: number, linkDensity = 0.55): NeuralBrain {
  const count = Math.max(180, Math.round(neuronCount));
  const neurons = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const side: -1 | 1 = i % 2 === 0 ? -1 : 1;
    const u = (i * GOLDEN) % 1;
    const v = ((i * 0.6180339887) % 1) * 0.92 + 0.04;
    const inner = i % 5 === 0;
    const [x, y, z] = brainPoint(side, u, v);
    const pull = inner ? 0.62 : 0.96;
    neurons[i * 3] = x * pull;
    neurons[i * 3 + 1] = y * pull;
    neurons[i * 3 + 2] = z * pull;
    seeds[i] = ((i * 0.7548776662) % 1);
  }
  const maxLinks = Math.max(80, Math.round(count * (0.7 + linkDensity * 1.4)));
  const links = new Uint16Array(maxLinks * 2);
  let linkCount = 0;
  const step = Math.max(1, Math.round(7 - linkDensity * 5));
  for (let i = 0; i < count && linkCount < maxLinks; i += step) {
    const j = nearest(neurons, count, i, sideOf(i));
    if (j < 0 || j === i) continue;
    links[linkCount * 2] = i;
    links[linkCount * 2 + 1] = j;
    linkCount++;
    if (linkDensity > 0.45 && linkCount < maxLinks) {
      const k = (i + 17 + Math.round(linkDensity * 11)) % count;
      if (k !== i) {
        links[linkCount * 2] = i;
        links[linkCount * 2 + 1] = k;
        linkCount++;
      }
    }
    if (linkDensity > 0.35 && i % 11 === 0 && linkCount < maxLinks) {
      const bridge = i ^ 1;
      if (bridge < count) {
        links[linkCount * 2] = i;
        links[linkCount * 2 + 1] = bridge;
        linkCount++;
      }
    }
  }
  const orbitCount = Math.max(36, Math.round(count * 0.08));
  const orbits = new Float32Array(orbitCount * 3);
  for (let i = 0; i < orbitCount; i++) {
    const a = (i / orbitCount) * Math.PI * 2;
    const tilt = (i % 3) * 0.35;
    orbits[i * 3] = Math.cos(a) * 1.18;
    orbits[i * 3 + 1] = Math.sin(a * 2 + tilt) * 0.22;
    orbits[i * 3 + 2] = Math.sin(a) * 1.18;
  }
  return { neurons, seeds, neuronCount: count, links, linkCount, orbits, orbitCount };
}

export function brainHasTwoLobes(neurons: Float32Array) {
  let left = 0;
  let right = 0;
  for (let i = 0; i < neurons.length; i += 3) {
    if (neurons[i] < -0.08) left++;
    if (neurons[i] > 0.08) right++;
  }
  return left > 20 && right > 20;
}

export function linkPositions(brain: NeuralBrain) {
  const positions = new Float32Array(brain.linkCount * 6);
  for (let i = 0; i < brain.linkCount; i++) {
    const a = brain.links[i * 2];
    const b = brain.links[i * 2 + 1];
    positions[i * 6] = brain.neurons[a * 3];
    positions[i * 6 + 1] = brain.neurons[a * 3 + 1];
    positions[i * 6 + 2] = brain.neurons[a * 3 + 2];
    positions[i * 6 + 3] = brain.neurons[b * 3];
    positions[i * 6 + 4] = brain.neurons[b * 3 + 1];
    positions[i * 6 + 5] = brain.neurons[b * 3 + 2];
  }
  return positions;
}

function sideOf(index: number): -1 | 1 {
  return index % 2 === 0 ? -1 : 1;
}

function nearest(neurons: Float32Array, count: number, index: number, side: -1 | 1) {
  let best = -1;
  let bestD = Infinity;
  const x = neurons[index * 3];
  const y = neurons[index * 3 + 1];
  const z = neurons[index * 3 + 2];
  for (let i = 0; i < count; i++) {
    if (i === index || sideOf(i) !== side) continue;
    const dx = neurons[i * 3] - x;
    const dy = neurons[i * 3 + 1] - y;
    const dz = neurons[i * 3 + 2] - z;
    const d = dx * dx + dy * dy + dz * dz;
    if (d > 0.0008 && d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}
