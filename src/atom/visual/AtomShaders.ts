export const ATOM_VERT = `
attribute float aSeed;
attribute float aLayer;
uniform float uTime;
uniform float uBreath;
uniform float uSpin;
uniform float uTurbulence;
uniform float uCorePull;
uniform float uWave;
uniform float uOrbit;
uniform float uTightness;
uniform float uImpulse;
uniform float uLevel;
uniform float uLow;
uniform float uMid;
uniform float uHigh;
uniform float uPoint;
varying float vAlpha;
varying float vLayer;
varying float vEnergy;

vec3 fib(vec3 p, float seed) {
  float n = sin(p.x * 12.9898 + p.y * 78.233 + seed * 43.12) * 43758.5453;
  return vec3(fract(n), fract(n * 1.37), fract(n * 2.11));
}

void main() {
  vec3 p = position;
  float layer = aLayer;
  float t = uTime * (0.18 + uSpin);
  float ang = t + p.y * 0.35;
  float cs = cos(ang);
  float sn = sin(ang);
  p.xz = mat2(cs, -sn, sn, cs) * p.xz;

  float breath = 1.0 + uBreath * 0.045 * sin(uTime * 1.15 + aSeed * 6.28);
  float wave = sin(uTime * 2.2 + length(p) * 8.0 + aSeed * 4.0) * uWave * (0.02 + uLevel * 0.14);
  float noise = (fib(p, aSeed).x - 0.5) * uTurbulence * 0.08;
  float radius = mix(1.0, 0.42, uCorePull * step(1.5, layer));
  if (layer > 4.5) {
    float orbit = uTime * (0.4 + uOrbit);
    p = vec3(cos(orbit + aSeed * 6.28), sin(aSeed * 9.0) * 0.22, sin(orbit + aSeed * 6.28)) * (1.02 + 0.03 * uOrbit);
  } else {
    p *= breath * radius * (0.92 + 0.08 * uTightness);
    p += normalize(p + 0.0001) * (wave + noise + uImpulse * 0.08);
    p.x += sin(uTime * 1.7 + p.y * 3.0) * uMid * 0.06;
    p.y += cos(uTime * 1.3 + p.x * 2.4) * uLow * 0.05;
  }

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float depth = clamp(0.35 + 0.65 * (p.z * 0.5 + 0.5), 0.12, 1.0);
  gl_PointSize = uPoint * (0.55 + depth) * (1.0 + uHigh * 0.25);
  vAlpha = mix(0.08, 0.78, depth) * (layer < 0.5 ? 0.55 : 0.9);
  vLayer = layer;
  vEnergy = uLevel + uImpulse * 0.4;
}
`;

export const ATOM_FRAG = `
uniform vec3 uSilver;
uniform vec3 uBlue;
uniform vec3 uCopper;
uniform vec3 uViolet;
uniform vec3 uTeal;
uniform vec3 uGold;
uniform vec3 uRed;
uniform float uSilverW;
uniform float uBlueW;
uniform float uCopperW;
uniform float uVioletW;
uniform float uTealW;
uniform float uGoldW;
uniform float uRedW;
uniform float uGlow;
varying float vAlpha;
varying float vLayer;
varying float vEnergy;

void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float d = length(uv);
  if (d > 0.5) discard;
  float soft = smoothstep(0.5, 0.08, d);
  vec3 color = uSilver * uSilverW + uBlue * uBlueW + uCopper * uCopperW + uViolet * uVioletW + uTeal * uTealW + uGold * uGoldW + uRed * uRedW;
  float w = max(0.001, uSilverW + uBlueW + uCopperW + uVioletW + uTealW + uGoldW + uRedW);
  color /= w;
  color += vec3(uGlow * 0.18);
  float alpha = soft * vAlpha * (0.55 + vEnergy * 0.35);
  gl_FragColor = vec4(color, alpha);
}
`;
