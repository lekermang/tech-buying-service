export const SHELL_VERT = `
varying vec3 vNormal;
varying vec3 vView;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vView = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}
`;

export const SHELL_FRAG = `
uniform vec3 uColor;
uniform float uGlow;
uniform float uLevel;
varying vec3 vNormal;
varying vec3 vView;
void main() {
  float fresnel = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), 2.4);
  float alpha = 0.05 + fresnel * (0.42 + uGlow * 0.18 + uLevel * 0.12);
  vec3 color = uColor * (0.35 + fresnel * 1.15);
  gl_FragColor = vec4(color, alpha);
}
`;

export const BRAIN_VERT = `
uniform float uTime;
uniform float uBreath;
uniform float uScale;
varying vec3 vNormal;
varying vec3 vPos;
void main() {
  vec3 p = position * uScale * (1.0 + uBreath * 0.035 * sin(uTime * 1.2));
  vPos = p;
  vNormal = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

export const BRAIN_FRAG = `
uniform vec3 uColor;
uniform float uGlow;
uniform float uFocus;
uniform float uFlow;
uniform float uTime;
varying vec3 vNormal;
varying vec3 vPos;
void main() {
  float grid = abs(sin(vPos.x * 28.0)) * abs(sin(vPos.y * 24.0)) * abs(sin(vPos.z * 26.0));
  float lines = smoothstep(0.18, 0.02, grid);
  float stream = abs(sin((vPos.y + uTime * 0.62) * 16.0 + vPos.x * 7.0 + vPos.z * 5.0));
  float band = smoothstep(0.78, 0.98, stream) * uFlow;
  float light = 0.28 + 0.72 * max(0.0, dot(normalize(vNormal), normalize(vec3(0.3, 0.8, 0.5))));
  vec3 color = uColor * (0.22 + light * 0.55) + vec3(lines * (0.35 + uGlow * 0.25) + band * 0.55);
  float alpha = 0.16 + lines * 0.28 + uFocus * 0.08 + band * 0.16;
  gl_FragColor = vec4(color, alpha);
}
`;

export const NEURON_VERT = `
attribute float aSeed;
uniform float uTime;
uniform float uBreath;
uniform float uLevel;
uniform float uPoint;
uniform float uScale;
varying float vSeed;
varying float vDepth;
void main() {
  vec3 p = position * uScale;
  float breath = 1.0 + uBreath * 0.04 * sin(uTime * 1.15 + aSeed * 6.28);
  p *= breath;
  p += normalize(p + 0.0001) * uLevel * 0.04 * sin(uTime * 3.0 + aSeed * 9.0);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  vDepth = clamp(0.35 + 0.65 * (p.z * 0.5 + 0.5), 0.15, 1.0);
  gl_PointSize = uPoint * (0.6 + vDepth) * (1.0 + uLevel * 0.35);
  vSeed = aSeed;
}
`;

export const NEURON_FRAG = `
uniform vec3 uColor;
uniform float uGlow;
uniform float uImpulse;
varying float vSeed;
varying float vDepth;
void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float d = length(uv);
  if (d > 0.5) discard;
  float soft = smoothstep(0.5, 0.05, d);
  float pulse = 0.65 + 0.35 * sin(vSeed * 20.0 + uImpulse * 8.0);
  vec3 color = uColor * (0.7 + uGlow * 0.45) * pulse;
  gl_FragColor = vec4(color, soft * vDepth * (0.55 + uGlow * 0.25));
}
`;

export const LINK_VERT = `
uniform float uScale;
uniform float uBreath;
uniform float uTime;
void main() {
  vec3 p = position * uScale * (1.0 + uBreath * 0.03 * sin(uTime * 1.2));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

export const LINK_FRAG = `
uniform vec3 uColor;
uniform float uGlow;
uniform float uDensity;
void main() {
  gl_FragColor = vec4(uColor, 0.12 + uGlow * 0.16 * uDensity);
}
`;

export const IMPULSE_VERT = `
uniform float uPoint;
uniform float uScale;
void main() {
  vec3 p = position * uScale;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uPoint * 1.35;
}
`;

export const IMPULSE_FRAG = `
uniform vec3 uColor;
void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float d = length(uv);
  if (d > 0.5) discard;
  float soft = smoothstep(0.5, 0.0, d);
  gl_FragColor = vec4(uColor * 1.4, soft);
}
`;

export const CORE_VERT = `
uniform float uTime;
uniform float uBreath;
uniform float uLevel;
varying vec3 vNormal;
void main() {
  float s = 1.0 + uBreath * 0.08 * sin(uTime * 1.4) + uLevel * 0.12;
  vec3 p = position * s;
  vNormal = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

export const CORE_FRAG = `
uniform vec3 uColor;
uniform float uGlow;
varying vec3 vNormal;
void main() {
  float rim = pow(1.0 - abs(vNormal.z), 1.6);
  gl_FragColor = vec4(uColor * (0.8 + uGlow * 0.6), 0.38 + rim * 0.28);
}
`;

export const WAVE_VERT = `
uniform float uTime;
uniform float uWave;
uniform float uLevel;
void main() {
  float pulse = fract(uTime * (0.28 + uWave * 0.35) + uLevel * 0.2);
  float s = 0.42 + pulse * 0.78 + uWave * 0.12 + uLevel * 0.18;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position * s, 1.0);
}
`;

export const WAVE_FRAG = `
uniform vec3 uColor;
uniform float uWave;
void main() {
  gl_FragColor = vec4(uColor, 0.06 + uWave * 0.28);
}
`;
