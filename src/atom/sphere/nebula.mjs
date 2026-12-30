/**
 * Animated subjects for the existing Prism canvas. Coordinates are in sphere radii / 100.
 * One clock, one audio envelope, no permissions, timers, storage or remote image inputs.
 */
const { cos, sin, exp, sqrt, min, max, abs, PI } = Math;
const tau = PI * 2;
const clamp = x => min(1, max(0, x));
const ease = x => (x = clamp(x), x * x * (3 - 2 * x));
const C = 0, B = 1, V = 2, P = 3, W = 4, G = 5, Y = 6, R = 7, I = 8;
export const NEBULA = Object.freeze({
  cosmicCat: 'Космический кот', husky: 'Хаски', supercar: 'Спорткар', phoenix: 'Феникс',
  goldGalaxy: 'Золотая галактика', aurora: 'Северное сияние',
  singularity: 'Чёрная дыра', fireworks: 'Салют',
});
export const nebulaNouns = [
  ['cosmicCat', /^(?:космическ(?:ий|ого|им)|звездн(?:ый|ого|ым)|неонов(?:ый|ого|ым)) (?:кот(?:ик)?(?:а|ом)?|котен(?:ок|ка|ком))$/],
  ['husky', /^(?:(?:щен(?:ок|ка|ком)|сибирск(?:ий|ого|им)) )?хаски$/],
  ['supercar', /^(?:спорткар(?:а|ом)?|суперкар(?:а|ом)?|гоночн(?:ая|ую|ой) машин(?:а|у|ой))$/],
  ['phoenix', /^(?:(?:огненн(?:ый|ого|ым) )?феникс(?:а|ом)?|жар[ -]?птиц(?:а|у|ей))$/],
  ['goldGalaxy', /^золот(?:ая|ую|ой) галактик(?:а|у|ой)$/],
  ['aurora', /^(?:северн|полярн)(?:ое|ым) сияни(?:е|ем)$/],
  ['singularity', /^черн(?:ая|ую|ой) дыр(?:а|у|ой)$/],
  ['fireworks', /^(?:новогодн(?:ий|им) )?(?:салют|фейерверк)(?:ом)?$/],
];

// Quadrant, diameter, optical centre, highlight anchors. Shared, immutable source.
const subjects = {
  cosmicCat: [0, 153, 5, [[-.055, .052], [.204, -.030]]],
  husky: [1, 150, 6, [[-.073, -.060], [.168, -.096]]],
  supercar: [2, 181, 7, [[-.394, -.02], [-.082, -.019]]],
  phoenix: [3, 156, 4, [[.033, -.312]]],
};
const atlasUrl = '/atom-ai/sphere/nebula.webp';
let atlas;
const watchers = new Set();

function subscribe(onReady) {
  if (typeof Image === 'undefined') return () => {};
  if (!atlas) {
    const img = atlas = new Image();
    img.decoding = 'async';
    img.onload = () => {
      const notify = [...watchers];
      watchers.clear();
      if (img.naturalWidth === img.naturalHeight && img.naturalWidth >= 128) {
        for (const fn of notify) fn(img);
      } else atlas = undefined;
    };
    img.onerror = () => { atlas = undefined; watchers.clear(); };
    img.src = atlasUrl;
  }
  if (atlas.complete && atlas.naturalWidth > 0) onReady(atlas);
  else watchers.add(onReady);
  return () => watchers.delete(onReady);
}

function glow(g, x, y, w, h, color, opacity, angle = 0) {
  if (opacity <= 0) return;
  g.save();
  g.translate(x, y); g.rotate(angle); g.scale(w, h);
  const a = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  a.addColorStop(0, color); a.addColorStop(.33, color + '72'); a.addColorStop(1, color + '00');
  g.fillStyle = a; g.globalAlpha = clamp(opacity); g.fillRect(-1, -1, 2, 2); g.restore();
}

// Sample emissive texels once per command. The source stays sharp behind a moving volume of sparks.
function portrait(img, key, seeds) {
  const [tile, width, offset, anchors] = subjects[key];
  const size = img.naturalWidth / 2;
  const crop = [(tile % 2) * size + 3, (tile >> 1) * size + 4, size - 6, size - 8];
  const px = 144, tmp = document.createElement('canvas');
  tmp.width = tmp.height = px;
  const canvas = tmp.getContext('2d', { willReadFrequently: true });
  canvas.drawImage(img, ...crop, 0, 0, px, px);
  const data = canvas.getImageData(0, 0, px, px).data;
  const emit = [];
  for (let i = 0; i < px * px; i++) {
    const j = i * 4, r = data[j], g = data[j + 1], b = data[j + 2], power = max(r, g, b) / 255;
    if (power < .44 || data[j + 3] < 32) continue;
    const x = ((i % px + .5) / px - .5) * width, y = ((Math.floor(i / px) + .5) / px - .5) * width + offset;
    if (x * x + y * y > 89 ** 2) continue;
    const c = min(r, g, b) > 176 ? W : r > b ? (r > g * 1.65 ? R : Y) : r > g ? V : C;
    emit.push([x, y, power, c]);
  }
  if (emit.length < 40) throw new Error('Empty texture');
  for (const s of seeds) s.origin = emit[Math.floor(s.u * emit.length)];
  const fire = key === 'phoenix', speed = key === 'supercar';
  return (g, t, level, alpha) => {
    g.save();
    g.globalCompositeOperation = 'source-over';
    // Feather the black texture to the glass. No square corners even in light mode.
    const soft = g.createRadialGradient(0, 0, 7, 0, 0, 100);
    soft.addColorStop(0, '#010209'); soft.addColorStop(.76, '#010419dd'); soft.addColorStop(1, '#01041900');
    g.globalAlpha = alpha; g.fillStyle = soft; g.fillRect(-100, -100, 200, 200);
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = alpha * .97;
    g.imageSmoothingEnabled = true;
    g.drawImage(img, ...crop, -width / 2, -width / 2 + offset, width, width);
    const color = fire ? '#ff8b20' : key === 'cosmicCat' ? '#ffa82d' : '#32baff';
    for (const [x, y] of anchors) {
      const k = .44 + .23 * cos(t * 3.2) + level * .33;
      glow(g, x * width, offset + y * width, 15, 11, color, alpha * k * .57);
      if (speed) glow(g, x * width, offset + y * width, 25, .48, '#cefbff', alpha * k, -.13);
    }
    const a = t * .82;
    for (let i = 0; i < 3; i++) {
      const p = i * tau / 3 + a;
      glow(g, cos(p) * 90, sin(p) * 90, 20, 1.5, i === 1 ? '#c178ff' : color, alpha * .43, p + PI / 2);
    }
    g.restore();
    return (out, s, i) => {
      const [x, y, power, c] = s.origin;
      const age = (s.v + t * (.21 + .23 * s.w + (speed ? .38 : 0))) % 1;
      const depth = 22 * s.h + 22 * sin(age * PI);
      const drift = age * age * (3 + 19 * s.w) * (1 + level * .4);
      const scale = 320 / (320 - depth);
      const fx = speed ? drift * 2.7 : fire ? 5 * age * sin(7 * age + s.a) : x * drift / 74;
      const fy = speed ? s.h * 2 * age : fire ? -drift * 1.7 : y * drift / 74 - drift * .28;
      out[0] = (x + fx) * scale; out[1] = (y + fy) * scale; out[2] = depth; out[3] = c;
      out[4] = sin(age * PI) * power * (i % 5 === 0 ? .9 : .17) * (1 + level * .5);
    };
  };
}

function spiral(g, t, level, a, lite) {
  const rotation = t * .47, slant = -.43 + .12 * sin(t * .49);
  const tilt = .48 + .13 * sin(t * .73), cs = cos(slant), sn = sin(slant);
  g.save(); g.rotate(slant);
  glow(g, 0, 0, 100, 84 * tilt, '#ff7625', a * .34);
  for (let arm = 0; arm < 4; arm++) {
    g.beginPath();
    for (let j = 0; j <= 80; j++) {
      const u = j / 80, r = 3 + 88 * u + 5 * level * sin(u * PI), p = rotation + arm * PI / 2 - 5.2 * sqrt(u);
      g.lineTo(r * cos(p), r * sin(p) * tilt);
    }
    for (const [w, k] of [[13,.042], [4,.08], [.75,.16]]) {
      g.lineWidth = w; g.globalAlpha = k * a; g.strokeStyle = '#ff9929'; g.stroke();
    }
  }
  glow(g, 0, 0, 36 + level * 10, 23, '#ff8a21', a * .83);
  glow(g, 0, 0, 15, 11, '#ffce67', a * .96);
  glow(g, 0, 0, 54, .7, '#fff0b4', a);
  g.restore();
  return (out, s, i) => {
    const r = 2 + s.u * 88 + 5 * level * sin(s.u * PI);
    const ang = rotation + (i % 4) * PI / 2 - 5.2 * sqrt(s.u) + s.h * .29 + .09 * sin(t * .9 + s.a);
    const x = r * cos(ang), v = r * sin(ang), y = v * tilt + (s.v - .5) * (2 + 11 * s.w);
    const f = 1 + .0013 * v;
    out[0] = (x * cs - y * sn) * f; out[1] = (x * sn + y * cs) * f; out[2] = .83 * v;
    out[3] = i % 8 === 1 ? W : i % 7 === 0 ? R : Y;
    out[4] = (.57 + s.w * .58) * (lite ? 1.25 : 1);
  };
}

function lens(g, t, level, a) {
  const angle = -.31 + sin(t * .66) * .1;
  const ct = cos(angle), st = sin(angle), hole = 31 + 1.2 * sin(1.7 * t) + level * 2;
  g.save(); g.rotate(angle);
  glow(g, 0, -6, 79, 74, '#9d4cff', a * .43);
  glow(g, 0, -1, 112, 16, '#ff6014', a * .83);
  g.beginPath(); g.arc(0, 0, hole, 0, tau);
  g.globalCompositeOperation = 'source-over'; g.fillStyle = '#010008'; g.globalAlpha = a; g.fill();
  g.globalCompositeOperation = 'lighter';
  for (const [w, color, opacity] of [[11,'#ff6165',.13],[4,'#ff8419',.43],[1.35,'#ffd669',.94],[.46,'#fffaff',1]]) {
    g.strokeStyle = color; g.globalAlpha = opacity * a; g.lineWidth = w; g.stroke();
  }
  for (let d = 0; d < 6; d++) {
    g.beginPath();
    for (let j = -94; j <= 94; j += 2) {
      g.lineTo(j, (d - 2.5) * 1.36 + exp(-((j / 42) ** 2)) * (16 + d * .95));
    }
    g.strokeStyle = d % 2 ? '#f5bc5e' : '#ff793e';
    g.globalAlpha = a * (d === 2 ? 1 : .35); g.lineWidth = d === 2 ? 1.4 : .6; g.stroke();
  }
  glow(g, -37, 7, 21, 4, '#ffcd65', a * .96, .18); g.restore();
  return (out, s, i) => {
    const r = hole + 1.7 + 59 * s.u ** 2;
    const ang = s.a + t * (1.42 - .97 * s.u);
    const front = sin(ang) >= 0;
    const x = cos(ang) * r;
    const warp = exp(-((x / 39) ** 2));
    const y = front ? sin(ang) * r * .16 + 12 * warp + s.h * 3 : sin(ang) * r * (.19 + .80 * warp) + s.h * 2;
    out[0] = x * ct - y * st; out[1] = x * st + y * ct; out[2] = front ? 26 : -23;
    out[3] = i % 9 === 0 ? W : s.u < .62 ? Y : front ? R : V;
    out[4] = !front && x * x + y * y < hole * hole ? 0 : .54 + .47 * s.w;
  };
}

function lights(g, t, level, a, lite) {
  const edge = x => 2 + 14 * sin(x * .042 + t) + 7 * cos(x * .074 - .72 * t) + x * .19;
  glow(g, -23, -12, 118, 63, '#02ac91', a * .43);
  g.save();
  const beams = lite ? 68 : 118;
  for (let j = 0; j < beams; j++) {
    const x = j / beams * 208 - 104, y = edge(x);
    const h = 70 + 15 * sin(x * .12 + t * 1.34);
    const dye = g.createLinearGradient(x, y, x + 20, y - h);
    dye.addColorStop(0, '#77ffce'); dye.addColorStop(.07, '#26ff99');
    dye.addColorStop(.49, '#15c2df77'); dye.addColorStop(.83, '#9461ff4a'); dye.addColorStop(1, '#943dff00');
    g.strokeStyle = dye; g.lineWidth = 315 / beams; g.globalAlpha = a * (.32 + .07 * sin(x * 1.4 + t));
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + 20, y - h); g.stroke();
  }
  const ridge = [[-103,52],[-76,27],[-64,39],[-43,14],[-27,34],[-15,28],[7,49],[35,18],[44,28],[58,20],[95,52]];
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = a; g.beginPath();
  for (const [x,y] of ridge) g.lineTo(x,y);
  g.lineTo(110,110); g.lineTo(-110,110); g.fillStyle = '#071128'; g.fill();
  g.globalCompositeOperation = 'lighter';
  for (let i = 1; i < ridge.length; i++) {
    const [x,y] = ridge[i], [u,v] = ridge[i - 1];
    if (v <= y) continue;
    g.beginPath(); g.moveTo(u,v); g.lineTo(x,y); g.lineTo(x - 5,y + 11);
    g.lineTo(x - 6,y + 7); g.fillStyle = '#73d2fe'; g.globalAlpha = a * .53; g.fill();
  }
  glow(g, -7, 54, 100, 4, '#29bfea', a * .48);
  glow(g, -32, 75, 35, 32, '#28f4aa', a * .36);
  glow(g, 19, 75, 19, 41, '#805ffc', a * .5);
  g.restore();
  return (out, s, i) => {
    const x = s.u * 190 - 95, h = s.v ** 2 * (68 + 12 * level);
    if (i % 4 === 0) {
      out[0] = x + sin(t * 1.4 + s.a) * 3; out[1] = 54 + s.v * 44;
      out[2] = 12; out[3] = x < 0 ? G : V; out[4] = .24 + s.w * .4;
    } else {
      out[0] = x + h * .26; out[1] = edge(x) - h + s.h * 3;
      out[2] = s.h * 15; out[3] = h < 13 ? G : h > 34 ? V : I;
      out[4] = (.35 + s.w * .6) * (1 - s.v * .69);
    }
  };
}

const shells = [[-34, -9, 41, Y], [32, -23, 39, C], [3, 28, 50, P], [-9, -38, 35, G]];
function festival(g, t, level, alpha, lite) {
  const bursts = shells.map(([x, y, radius, color], j) => {
    const age = (t * .39 + j * .25 + .22) % 1, bloom = 1 - exp(-4.3 * age);
    const opacity = ease(age * 19) * (1 - ease((age - .54) / .46));
    const tint = ['#ffb039', '#28dfff', '#ff56ad', '#45ffac'][j];
    glow(g, x, y, 34, 34, tint, alpha * opacity * (.08 + .58 * (1 - bloom)));
    return { x, y, radius: radius * bloom * (1 + level * .1), color, age, opacity };
  });
  return (out, s, i) => {
    const burst = bursts[i % 4];
    const along = i % 40 >> 2, arm = i - along * 4;
    const theta = arm * 2.39996323;
    const v = sin(arm * 1.3863), r = sqrt(max(0, 1 - v * v));
    const factor = 1 - along * .028;
    const x = burst.radius * cos(theta) * r * factor, z = burst.radius * v;
    const y = burst.radius * sin(theta) * r * factor + 46 * burst.age ** 2;
    out[0] = burst.x + x + burst.age * 4; out[1] = burst.y + y; out[2] = z;
    out[3] = along === 0 ? W : burst.color;
    out[4] = burst.opacity * (1 - along * .095) * (lite ? 1.28 : 1.12);
  };
}

const fields = { goldGalaxy: spiral, aurora: lights, singularity: lens, fireworks: festival };
const backup = { cosmicCat: 'cat', husky: 'dog', supercar: 'car', phoenix: 'firebird' };

/** No extra frame loop. The caller handles morphing, freeze, visibility and alpha. */
export function nebulaForm(key, n, form, redraw) {
  if (!Object.hasOwn(NEBULA, key)) return null;
  let state = 42;
  const rnd = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
  const seeds = Array.from({length: n}, () => ({u:rnd(), v:rnd(), w:rnd(), a:rnd() * tau, h:rnd() + rnd() - 1}));
  const art = {key, lines: [], dots: []};
  function attach(field) {
    const result = new Float32Array(5);
    art.scene = (g, t, level, alpha, lite) => {
      const point = field(g, t, level, alpha, lite);
      return i => { point(result, seeds[i], i); return result; };
    };
  }
  if (Object.hasOwn(fields, key)) attach(fields[key]);
  else {
    const fallback = form(backup[key], n);
    Object.assign(art, fallback.dots.length ? fallback : form('star', n), { key });
    art.release = subscribe(img => {
      try { attach(portrait(img, key, seeds)); }
      catch { return; }
      art.lines = []; art.dots = [];
      redraw(art);
    });
  }
  return art;
}
