/** Compact QR (byte mode, versions 2–5, ECC L) for short ASCII/UTF-8 invite URLs. */

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) EXP[i] = EXP[i - 255];
})();

function gfMul(a, b) {
  if (!a || !b) return 0;
  return EXP[LOG[a] + LOG[b]];
}

function rsGenerator(ecLen) {
  let poly = [1];
  for (let i = 0; i < ecLen; i += 1) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data, ecLen) {
  const gen = rsGenerator(ecLen);
  const res = data.concat(new Array(ecLen).fill(0));
  for (let i = 0; i < data.length; i += 1) {
    const factor = res[i];
    if (!factor) continue;
    for (let j = 0; j < gen.length; j += 1) res[i + j] ^= gfMul(gen[j], factor);
  }
  return res.slice(data.length);
}

function bitsToBytes(bits) {
  const out = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j += 1) b = (b << 1) | (bits[i + j] || 0);
    out.push(b);
  }
  return out;
}

function pushBits(bits, value, len) {
  for (let i = len - 1; i >= 0; i -= 1) bits.push((value >> i) & 1);
}

const ALIGN = { 2:[6,18], 3:[6,22], 4:[6,26], 5:[6,30] };

function sizeOf(version) {
  return 21 + (version - 1) * 4;
}

function placeFinders(mod, size) {
  const draw = (r, c) => {
    for (let y = -1; y <= 7; y += 1) {
      for (let x = -1; x <= 7; x += 1) {
        const rr = r + y;
        const cc = c + x;
        if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
        const on = x >= 0 && x <= 6 && y >= 0 && y <= 6 && (x === 0 || x === 6 || y === 0 || y === 6 || (x >= 2 && x <= 4 && y >= 2 && y <= 4));
        mod[rr][cc] = on ? 1 : 0;
      }
    }
  };
  draw(0, 0);
  draw(0, size - 7);
  draw(size - 7, 0);
}

function reserved(size, version) {
  const mark = Array.from({ length: size }, () => Array(size).fill(false));
  const markRect = (r, c, h, w) => {
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (r + y < size && c + x < size && r + y >= 0 && c + x >= 0) mark[r + y][c + x] = true;
  };
  markRect(0, 0, 9, 9);
  markRect(0, size - 8, 9, 8);
  markRect(size - 8, 0, 8, 9);
  for (let i = 0; i < size; i += 1) {
    mark[6][i] = true;
    mark[i][6] = true;
  }
  const pos = ALIGN[version] || [];
  for (const r of pos) {
    for (const c of pos) {
      if ((r < 9 && c < 9) || (r < 9 && c > size - 10) || (r > size - 10 && c < 9)) continue;
      markRect(r - 2, c - 2, 5, 5);
    }
  }
  return mark;
}

function placeAlign(mod, version) {
  const pos = ALIGN[version] || [];
  const size = mod.length;
  for (const r of pos) {
    for (const c of pos) {
      if ((r < 9 && c < 9) || (r < 9 && c > size - 10) || (r > size - 10 && c < 9)) continue;
      for (let y = -2; y <= 2; y += 1) {
        for (let x = -2; x <= 2; x += 1) {
          mod[r + y][c + x] = Math.max(Math.abs(x), Math.abs(y)) !== 1 ? 1 : 0;
        }
      }
    }
  }
}

function maskFn(id, r, c) {
  switch (id) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function formatBits(mask) {
  let data = (0b01 << 3) | mask;
  let d = data << 10;
  for (let i = 14; i >= 10; i -= 1) if ((d >> i) & 1) d ^= 0b10100110111 << (i - 10);
  return ((data << 10) | d) ^ 0b101010000010010;
}

function placeFormat(mod, mask) {
  const bits = formatBits(mask);
  const size = mod.length;
  const put = (r, c, i) => {
    mod[r][c] = (bits >> i) & 1;
  };
  // The format string starts with the least significant bit in the top-left column.
  for (let i=0; i<6; i++) put(i,8,i);
  put(7,8,6);
  put(8,8,7);
  put(8,7,8);
  for (let i=9; i<15; i++) put(8,14-i,i);
  for (let i=0; i<8; i++) put(8,size-1-i,i);
  for (let i=8; i<15; i++) put(size-15+i,8,i);
}

export function qrMatrix(text) {
  const bytes = Buffer.from(String(text), "utf8");
  const version = bytes.length <= 32 ? 2 : bytes.length <= 53 ? 3 : bytes.length <= 78 ? 4 : 5;
  const size = sizeOf(version);
  const dataCodewords = [0,0,34,55,80,108][version];
  const ecCodewords = [0,0,10,15,20,26][version];
  if (bytes.length > dataCodewords - 2) {
    throw new Error("qr_payload_too_long");
  }
  const bits = [];
  pushBits(bits, 0b0100, 4);
  pushBits(bits, bytes.length, 8);
  for (const b of bytes) pushBits(bits, b, 8);
  const maxBits = dataCodewords * 8;
  pushBits(bits, 0, Math.min(4, maxBits - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = bitsToBytes(bits);
  const pad = [0xec, 0x11];
  let p = 0;
  while (data.length < dataCodewords) data.push(pad[p++ % 2]);
  const codewords = data.concat(rsEncode(data, ecCodewords));
  const stream = [];
  for (const cw of codewords) pushBits(stream, cw, 8);

  const base = Array.from({ length: size }, () => Array(size).fill(0));
  placeFinders(base, size);
  for (let i = 8; i < size - 8; i += 1) {
    base[6][i] = i % 2 === 0 ? 1 : 0;
    base[i][6] = i % 2 === 0 ? 1 : 0;
  }
  placeAlign(base, version);
  base[size - 8][8] = 1;
  const reservedMap = reserved(size, version);

  let best = null;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask += 1) {
    const mod = base.map((row) => row.slice());
    let idx = 0;
    let dir = -1;
    for (let col = size - 1; col > 0; col -= 2) {
      if (col === 6) col -= 1;
      for (let i = 0; i < size; i += 1) {
        const row = dir < 0 ? size - 1 - i : i;
        for (let k = 0; k < 2; k += 1) {
          const c = col - k;
          if (reservedMap[row][c]) continue;
          const bit = stream[idx] || 0;
          idx += 1;
          mod[row][c] = maskFn(mask, row, c) ? bit ^ 1 : bit;
        }
      }
      dir *= -1;
    }
    placeFormat(mod, mask);
    let score = 0;
    for (let r = 0; r < size; r += 1) for (let c = 0; c < size; c += 1) score += mod[r][c];
    if (score < bestScore) {
      bestScore = score;
      best = mod;
    }
  }
  return best;
}

export function qrSvg(text, { size = 240, dark = "#111111", light = "#ffffff" } = {}) {
  const matrix = qrMatrix(text);
  const n = matrix.length;
  const quiet = 4;
  const dim = n + quiet * 2;
  let cells = "";
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (matrix[r][c]) cells += `<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1"/>`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" width="${size}" height="${size}" shape-rendering="crispEdges"><rect width="${dim}" height="${dim}" fill="${light}"/><g fill="${dark}">${cells}</g></svg>`;
}
