// Процедурные текстуры (canvas) и материалы. Никаких внешних картинок.
import * as THREE from 'three';
import { mulberry32 } from './util.js';
import { ALPHA } from './data.js';

const R = mulberry32(20261208);
const rr = (a, b) => a + R() * (b - a);
const ri = (a, b) => Math.floor(rr(a, b + 1));

export const M = {}; // материалы по имени
export const T = {}; // текстуры по имени

const HAND = '"Caveat", "Segoe Print", "Comic Sans MS", cursive';
const UIF = '"Rubik", "Segoe UI", Arial, sans-serif';

function cv(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function toTex(c, sx = 1, sy = sx) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / sx, 1 / sy);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function specks(x, w, h, n, a = 0.07) {
  for (let i = 0; i < n; i++) {
    x.fillStyle = R() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a * 0.6})`;
    const s = 1 + R() * 2;
    x.fillRect(R() * w, R() * h, s, s);
  }
}
function stains(x, w, h, n, rgb, aMax = 0.25, rMin = 20, rMax = 90) {
  for (let i = 0; i < n; i++) {
    const cx = R() * w, cy = R() * h, r = rr(rMin, rMax);
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(${rgb},${rr(aMax * 0.4, aMax)})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = g;
    x.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
}
function drips(x, w, h, n, rgb, a = 0.3) {
  for (let i = 0; i < n; i++) {
    const cx = R() * w, len = rr(h * 0.15, h * 0.6), wd = rr(3, 16), y0 = R() < 0.5 ? 0 : rr(0, h * 0.4);
    const g = x.createLinearGradient(0, y0, 0, y0 + len);
    g.addColorStop(0, `rgba(${rgb},${a})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = g;
    x.fillRect(cx, y0, wd, len);
  }
}
function cracks(x, w, h, n, col = 'rgba(25,20,15,0.45)', len = 8) {
  x.strokeStyle = col;
  x.lineWidth = 1;
  for (let i = 0; i < n; i++) {
    let px = R() * w, py = R() * h;
    x.beginPath(); x.moveTo(px, py);
    const seg = 3 + ri(0, len);
    for (let s = 0; s < seg; s++) { px += rr(-12, 12); py += rr(-12, 12); x.lineTo(px, py); }
    x.stroke();
  }
}

// ---------- поверхности ----------
function planks(base, size = 512, rows = 6, gapCol = 'rgba(18,10,5,0.9)') {
  const [c, x] = cv(size, size);
  const ph = size / rows;
  for (let i = 0; i < rows; i++) {
    const off = R() * size;
    for (let k = 0; k < 3; k++) {
      const v = rr(-16, 16);
      x.fillStyle = `rgb(${base[0] + v | 0},${base[1] + v * 0.8 | 0},${base[2] + v * 0.6 | 0})`;
      const x0 = (off + (k * size) / 3) % size;
      x.fillRect(x0, i * ph, size / 3 + 1, ph);
      if (x0 + size / 3 > size) x.fillRect(x0 - size, i * ph, size / 3 + 1, ph);
      x.fillStyle = gapCol;
      x.fillRect(x0, i * ph, 2, ph);
    }
    x.strokeStyle = 'rgba(30,18,8,0.22)';
    for (let g = 0; g < 8; g++) {
      x.beginPath();
      const y0 = i * ph + R() * ph;
      const ph2 = R() * 6;
      x.moveTo(0, y0);
      for (let px = 0; px <= size; px += 12) x.lineTo(px, y0 + Math.sin(px * 0.015 + ph2) * 2.5);
      x.stroke();
    }
    x.fillStyle = gapCol;
    x.fillRect(0, i * ph, size, 2);
  }
  specks(x, size, size, 2500, 0.05);
  return [c, x];
}

function texWoodFloor() {
  const [c, x] = planks([96, 64, 40]);
  stains(x, 512, 512, 8, '25,12,4', 0.3);
  return toTex(c, 2.2);
}
function texBoardsFloor() {
  const [c, x] = planks([78, 66, 52], 512, 5);
  stains(x, 512, 512, 12, '20,15,10', 0.35);
  stains(x, 512, 512, 2, '60,10,8', 0.25, 10, 40); // тёмные пятна
  return toTex(c, 1.8);
}
function texWoodDark() {
  const [c, x] = cv(256, 256);
  x.fillStyle = '#3b2617'; x.fillRect(0, 0, 256, 256);
  x.strokeStyle = 'rgba(15,8,3,0.35)';
  for (let g = 0; g < 40; g++) {
    x.beginPath();
    const y0 = R() * 256, a = rr(1, 4), f = rr(0.01, 0.04);
    x.moveTo(0, y0);
    for (let px = 0; px <= 256; px += 8) x.lineTo(px, y0 + Math.sin(px * f + g) * a);
    x.stroke();
  }
  specks(x, 256, 256, 800, 0.05);
  return toTex(c, 1);
}
function texWoodLight() {
  const [c, x] = cv(256, 256);
  x.fillStyle = '#8a6a48'; x.fillRect(0, 0, 256, 256);
  x.strokeStyle = 'rgba(60,38,18,0.3)';
  for (let g = 0; g < 34; g++) {
    x.beginPath();
    const y0 = R() * 256;
    x.moveTo(0, y0);
    for (let px = 0; px <= 256; px += 8) x.lineTo(px, y0 + Math.sin(px * 0.03 + g) * 2);
    x.stroke();
  }
  specks(x, 256, 256, 800, 0.05);
  return toTex(c, 1);
}
function texChecker() {
  const [c, x] = cv(256, 256);
  const n = 4, s = 256 / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const v = rr(-10, 10);
    x.fillStyle = (i + j) % 2 ? `rgb(${30 + v},${30 + v},${32 + v})` : `rgb(${190 + v},${186 + v},${172 + v})`;
    x.fillRect(i * s, j * s, s, s);
  }
  x.strokeStyle = 'rgba(40,35,30,0.6)'; x.lineWidth = 2;
  for (let i = 0; i <= n; i++) { x.beginPath(); x.moveTo(i * s, 0); x.lineTo(i * s, 256); x.moveTo(0, i * s); x.lineTo(256, i * s); x.stroke(); }
  stains(x, 256, 256, 6, '60,45,20', 0.3, 10, 50);
  cracks(x, 256, 256, 4);
  specks(x, 256, 256, 1500, 0.06);
  return toTex(c, 1.2);
}
function texTiles() {
  const [c, x] = cv(256, 256);
  const n = 6, s = 256 / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const v = rr(-12, 8);
    x.fillStyle = `rgb(${196 + v},${200 + v},${192 + v})`;
    x.fillRect(i * s + 1, j * s + 1, s - 2, s - 2);
  }
  x.fillStyle = 'rgba(70,70,60,0.9)';
  for (let i = 0; i <= n; i++) { x.fillRect(i * s - 1, 0, 2, 256); x.fillRect(0, i * s - 1, 256, 2); }
  drips(x, 256, 256, 6, '90,70,30', 0.25);
  stains(x, 256, 256, 5, '70,60,30', 0.25, 10, 40);
  cracks(x, 256, 256, 3);
  return toTex(c, 1);
}
function texLinoleum() {
  const [c, x] = cv(256, 256);
  x.fillStyle = '#5c2f24'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 300; i++) {
    x.fillStyle = `rgba(${ri(60, 120)},${ri(30, 50)},${ri(20, 40)},0.35)`;
    x.fillRect(R() * 256, R() * 256, rr(2, 8), rr(2, 8));
  }
  stains(x, 256, 256, 6, '20,10,5', 0.3);
  x.strokeStyle = 'rgba(0,0,0,0.25)';
  for (let i = 0; i < 8; i++) { x.beginPath(); x.moveTo(R() * 256, R() * 256); x.lineTo(R() * 256, R() * 256); x.stroke(); }
  return toTex(c, 2);
}
function texConcrete() {
  const [c, x] = cv(256, 256);
  x.fillStyle = '#5d5d58'; x.fillRect(0, 0, 256, 256);
  specks(x, 256, 256, 6000, 0.09);
  stains(x, 256, 256, 14, '25,25,20', 0.3);
  stains(x, 256, 256, 4, '70,50,20', 0.2);
  cracks(x, 256, 256, 6, 'rgba(20,20,20,0.5)', 12);
  return toTex(c, 2.5);
}
function texBrick() {
  const [c, x] = cv(256, 256);
  x.fillStyle = '#3d2e26'; x.fillRect(0, 0, 256, 256);
  const bh = 256 / 8, bw = 256 / 4;
  for (let r = 0; r < 8; r++) for (let k = -1; k < 5; k++) {
    const v = rr(-18, 18);
    x.fillStyle = `rgb(${110 + v},${52 + v * 0.6},${38 + v * 0.5})`;
    const ox = (r % 2) * bw / 2;
    x.fillRect(k * bw + ox + 2, r * bh + 2, bw - 4, bh - 4);
  }
  specks(x, 256, 256, 3000, 0.08);
  stains(x, 256, 256, 8, '15,15,10', 0.35);
  drips(x, 256, 256, 5, '200,200,190', 0.12); // высолы
  return toTex(c, 1.6);
}
function texPlaster(base = [186, 180, 164]) {
  const [c, x] = cv(256, 256);
  x.fillStyle = `rgb(${base})`; x.fillRect(0, 0, 256, 256);
  specks(x, 256, 256, 3000, 0.05);
  stains(x, 256, 256, 10, '90,80,50', 0.25);
  drips(x, 256, 256, 6, '80,70,40', 0.22);
  cracks(x, 256, 256, 6);
  return toTex(c, 2);
}
function texCeiling() {
  const [c, x] = cv(256, 256);
  x.fillStyle = '#a9a496'; x.fillRect(0, 0, 256, 256);
  specks(x, 256, 256, 2000, 0.05);
  stains(x, 256, 256, 8, '100,80,40', 0.3, 20, 70);
  cracks(x, 256, 256, 5);
  return toTex(c, 2.5);
}
function texWallpaper(kind) {
  const W = 256, H = 256;
  const [c, x] = cv(W, H);
  if (kind === 'warm') {
    x.fillStyle = '#8d7a58'; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? 'rgba(120,96,60,0.5)' : 'rgba(150,130,90,0.4)'; x.fillRect(i * 32, 0, 14, H); }
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
      x.fillStyle = 'rgba(90,60,40,0.35)';
      x.beginPath(); x.arc(i * 32 + 23, j * 32 + 16, 3, 0, 7); x.fill();
    }
    drips(x, W, H, 10, '50,35,15', 0.4);
    stains(x, W, H, 8, '40,25,10', 0.35);
    stains(x, W, H, 2, '70,15,10', 0.2, 10, 35);
  } else if (kind === 'green') {
    x.fillStyle = '#2e3d2c'; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(120,140,90,0.25)'; x.lineWidth = 2;
    for (let j = -1; j < 5; j++) for (let i = -1; i < 5; i++) {
      const cx = i * 64 + (j % 2 ? 32 : 0), cy = j * 64;
      x.beginPath(); x.moveTo(cx, cy - 26); x.lineTo(cx + 18, cy); x.lineTo(cx, cy + 26); x.lineTo(cx - 18, cy); x.closePath(); x.stroke();
      x.beginPath(); x.arc(cx, cy, 5, 0, 7); x.stroke();
    }
    drips(x, W, H, 8, '10,15,5', 0.35);
    stains(x, W, H, 7, '10,10,5', 0.35);
  } else if (kind === 'blue') {
    x.fillStyle = '#3c4a5a'; x.fillRect(0, 0, W, H);
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
      const cx = i * 32 + (j % 2 ? 16 : 0) + 8, cy = j * 32 + 8;
      x.fillStyle = 'rgba(170,180,190,0.22)';
      for (let p = 0; p < 5; p++) { const a = (p / 5) * Math.PI * 2; x.beginPath(); x.arc(cx + Math.cos(a) * 4, cy + Math.sin(a) * 4, 2.5, 0, 7); x.fill(); }
    }
    drips(x, W, H, 8, '20,25,20', 0.35);
    stains(x, W, H, 7, '30,25,15', 0.3);
  } else if (kind === 'dark') {
    x.fillStyle = '#4a1f1d'; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 8; i++) {
      x.fillStyle = 'rgba(30,8,8,0.5)'; x.fillRect(i * 32 + 4, 0, 10, H);
      x.fillStyle = 'rgba(170,130,60,0.25)'; x.fillRect(i * 32 + 20, 0, 2, H);
    }
    drips(x, W, H, 8, '10,0,0', 0.35);
    stains(x, W, H, 6, '10,5,0', 0.35);
  }
  specks(x, W, H, 2500, 0.05);
  // потёртости и отклеившиеся куски
  for (let i = 0; i < 3; i++) {
    x.fillStyle = 'rgba(180,170,150,0.25)';
    x.beginPath();
    const px = R() * W, py = R() * H;
    x.moveTo(px, py);
    for (let k = 0; k < 6; k++) x.lineTo(px + rr(-20, 20), py + rr(-20, 20));
    x.fill();
  }
  return toTex(c, 2);
}
function texSchoolPaint() {
  // нижняя половина — тёмно-зелёная масляная краска, верх — побелка
  const [c, x] = cv(256, 384);
  x.fillStyle = '#b9b9a6'; x.fillRect(0, 0, 256, 384);
  x.fillStyle = '#2f4a3a'; x.fillRect(0, 384 - 384 * (1.4 / 3), 256, 384);
  x.fillStyle = '#1c2b22'; x.fillRect(0, 384 - 384 * (1.4 / 3) - 3, 256, 4);
  specks(x, 256, 384, 3000, 0.05);
  drips(x, 256, 384, 6, '60,60,40', 0.25);
  stains(x, 256, 384, 6, '40,40,20', 0.25);
  cracks(x, 256, 384, 4);
  const t = toTex(c, 2, 3);
  return t;
}
function texBoards() {
  const [c, x] = cv(256, 256);
  const n = 5, w = 256 / n;
  for (let i = 0; i < n; i++) {
    const v = rr(-15, 15);
    x.fillStyle = `rgb(${84 + v},${66 + v},${46 + v})`;
    x.fillRect(i * w, 0, w, 256);
    x.fillStyle = 'rgba(15,8,3,0.85)'; x.fillRect(i * w, 0, 3, 256);
    x.strokeStyle = 'rgba(30,18,8,0.3)';
    for (let g = 0; g < 5; g++) { x.beginPath(); const x0 = i * w + R() * w; x.moveTo(x0, 0); for (let py = 0; py <= 256; py += 10) x.lineTo(x0 + Math.sin(py * 0.03 + g) * 2, py); x.stroke(); }
    x.fillStyle = 'rgba(20,20,20,0.8)';
    x.beginPath(); x.arc(i * w + w / 2, 20, 2.5, 0, 7); x.arc(i * w + w / 2, 236, 2.5, 0, 7); x.fill();
  }
  specks(x, 256, 256, 1500, 0.05);
  stains(x, 256, 256, 6, '15,10,5', 0.3);
  return toTex(c, 1.2);
}
function texFabric(rgb, stripes = false) {
  const [c, x] = cv(128, 128);
  x.fillStyle = `rgb(${rgb})`; x.fillRect(0, 0, 128, 128);
  if (stripes) for (let i = 0; i < 8; i++) { x.fillStyle = 'rgba(40,50,90,0.35)'; x.fillRect(i * 16, 0, 5, 128); }
  for (let i = 0; i < 128; i += 2) { x.fillStyle = 'rgba(0,0,0,0.05)'; x.fillRect(i, 0, 1, 128); x.fillRect(0, i, 128, 1); }
  stains(x, 128, 128, 5, '70,55,25', 0.35, 8, 30);
  return toTex(c, 0.8);
}
function texRug() {
  const [c, x] = cv(256, 256);
  x.fillStyle = '#5a1a16'; x.fillRect(0, 0, 256, 256);
  x.strokeStyle = '#b08a4a'; x.lineWidth = 6; x.strokeRect(14, 14, 228, 228);
  x.strokeStyle = '#2b0d0b'; x.lineWidth = 10; x.strokeRect(30, 30, 196, 196);
  x.fillStyle = '#8b6a32';
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const cx = 64 + i * 43, cy = 64 + j * 43;
    x.beginPath(); x.moveTo(cx, cy - 14); x.lineTo(cx + 14, cy); x.lineTo(cx, cy + 14); x.lineTo(cx - 14, cy); x.fill();
  }
  specks(x, 256, 256, 3000, 0.1);
  stains(x, 256, 256, 5, '10,5,0', 0.4);
  const t = toTex(c, 1);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
function texMetal(base = '#6b6e70') {
  const [c, x] = cv(128, 128);
  x.fillStyle = base; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 128; i++) { x.fillStyle = `rgba(255,255,255,${rr(0, 0.05)})`; x.fillRect(0, i, 128, 1); }
  stains(x, 128, 128, 6, '60,30,10', 0.35, 6, 25);
  specks(x, 128, 128, 800, 0.08);
  return toTex(c, 1);
}
function texGarageDoor() {
  const [c, x] = cv(128, 256);
  x.fillStyle = '#6e7270'; x.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 16; i++) {
    x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(0, i * 16, 128, 3);
    x.fillStyle = 'rgba(255,255,255,0.12)'; x.fillRect(0, i * 16 + 3, 128, 2);
  }
  stains(x, 128, 256, 8, '70,35,10', 0.4, 8, 30);
  drips(x, 128, 256, 4, '60,30,10', 0.35);
  return toTex(c, 1, 2);
}
function texBooks() {
  const [c, x] = cv(256, 64);
  let px = 0;
  while (px < 256) {
    const w = ri(6, 16);
    const col = [[120, 30, 25], [30, 50, 90], [40, 80, 40], [110, 90, 40], [70, 40, 70], [90, 60, 35], [30, 30, 30]][ri(0, 6)];
    const v = rr(-15, 15);
    x.fillStyle = `rgb(${col[0] + v | 0},${col[1] + v | 0},${col[2] + v | 0})`;
    const top = ri(0, 14);
    x.fillRect(px, top, w - 1, 64 - top);
    x.fillStyle = 'rgba(220,190,120,0.5)';
    x.fillRect(px + 1, top + 10, w - 3, 2);
    x.fillRect(px + 1, 54, w - 3, 2);
    px += w;
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.set(1 / 0.6, 1 / 0.3);
  return t;
}

// ---------- особые текстуры ----------
function texChalkboard() {
  const [c, x] = cv(1024, 512);
  x.fillStyle = '#1f3127'; x.fillRect(0, 0, 1024, 512);
  stains(x, 1024, 512, 20, '200,210,200', 0.06, 40, 160); // разводы мела
  x.fillStyle = 'rgba(235,240,230,0.88)';
  x.font = `bold 50px ${HAND}`;
  x.fillText('Тема урока: ОБРАТНАЯ МАТРИЦА', 50, 80);
  x.font = `44px ${HAND}`;
  x.fillText('det A = ad − bc', 60, 170);
  x.fillText('A · A⁻¹ = E', 60, 240);
  x.fillText('ШИФР = СЛОВО · K', 520, 170);
  x.fillText('СЛОВО = ? · ?', 520, 240);
  x.fillStyle = 'rgba(230,120,120,0.85)';
  x.font = `bold 46px ${HAND}`;
  x.fillText('Двоечники остаются ПОСЛЕ УРОКОВ.', 60, 350);
  x.fillText('Навсегда.', 60, 410);
  x.strokeStyle = 'rgba(235,240,230,0.7)'; x.lineWidth = 3;
  x.beginPath(); x.moveTo(520, 260); x.quadraticCurveTo(700, 290, 900, 255); x.stroke();
  specks(x, 1024, 512, 4000, 0.05);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function texMask() {
  // фарфоровая маска Учителя; текстура для передней полусферы головы
  const [c, x] = cv(256, 256);
  const g = x.createRadialGradient(128, 110, 10, 128, 128, 160);
  g.addColorStop(0, '#f4efe6'); g.addColorStop(0.7, '#d9d1c2'); g.addColorStop(1, '#a99f8f');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  // глаза — чёрные провалы
  for (const ex of [92, 164]) {
    x.fillStyle = '#050403';
    x.beginPath(); x.ellipse(ex, 112, 20, 13, 0, 0, Math.PI * 2); x.fill();
    x.strokeStyle = 'rgba(60,20,15,0.8)'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(ex - 22, 96); x.lineTo(ex + 18, 92); x.stroke(); // брови
  }
  // рот — тонкая улыбка
  x.strokeStyle = '#2a0c0a'; x.lineWidth = 4;
  x.beginPath(); x.moveTo(90, 182); x.quadraticCurveTo(128, 200, 166, 182); x.stroke();
  x.strokeStyle = 'rgba(120,10,10,0.7)'; x.lineWidth = 2;
  x.beginPath(); x.moveTo(98, 186); x.lineTo(96, 210); x.stroke();
  // трещины
  x.strokeStyle = 'rgba(40,30,25,0.75)'; x.lineWidth = 1.5;
  for (const [sx, sy] of [[150, 40], [70, 60], [180, 150]]) {
    let px = sx, py = sy;
    x.beginPath(); x.moveTo(px, py);
    for (let i = 0; i < 7; i++) { px += rr(-10, 10); py += rr(3, 14); x.lineTo(px, py); }
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function texPaper(teacher = false) {
  const [c, x] = cv(128, 160);
  x.fillStyle = teacher ? '#e9e2cf' : '#cfc6ad'; x.fillRect(0, 0, 128, 160);
  x.strokeStyle = 'rgba(80,100,160,0.35)';
  for (let i = 1; i < 14; i++) { x.beginPath(); x.moveTo(0, i * 11); x.lineTo(128, i * 11); x.stroke(); }
  if (teacher) { x.strokeStyle = 'rgba(180,40,40,0.5)'; x.beginPath(); x.moveTo(18, 0); x.lineTo(18, 160); x.stroke(); }
  x.fillStyle = teacher ? 'rgba(20,20,60,0.75)' : 'rgba(30,25,20,0.75)';
  x.font = `bold 22px ${HAND}`;
  x.fillText(teacher ? '( 21 16 37' : '( 1  −1', 22, 50);
  x.fillText(teacher ? '  21 33 36' : '  −1  2 )', 22, 80);
  if (teacher) x.fillText('   6 23 20 )', 22, 110);
  stains(x, 128, 160, 4, '120,90,40', 0.3, 8, 30);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function texPortrait() {
  const [c, x] = cv(128, 160);
  const g = x.createLinearGradient(0, 0, 0, 160);
  g.addColorStop(0, '#2a2418'); g.addColorStop(1, '#0d0b08');
  x.fillStyle = g; x.fillRect(0, 0, 128, 160);
  x.fillStyle = '#1a1612'; x.beginPath(); x.ellipse(64, 140, 46, 40, 0, Math.PI, 0); x.fill();
  x.fillStyle = '#d8d0c0'; x.beginPath(); x.ellipse(64, 70, 26, 34, 0, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#000'; x.beginPath(); x.ellipse(54, 66, 6, 4, 0, 0, 7); x.ellipse(74, 66, 6, 4, 0, 0, 7); x.fill();
  x.strokeStyle = '#300'; x.lineWidth = 2; x.beginPath(); x.moveTo(52, 92); x.quadraticCurveTo(64, 98, 76, 92); x.stroke();
  // глаза выцарапаны
  x.strokeStyle = 'rgba(230,220,200,0.6)';
  x.beginPath(); x.moveTo(46, 60); x.lineTo(82, 74); x.moveTo(82, 60); x.lineTo(46, 74); x.stroke();
  specks(x, 128, 160, 900, 0.1);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function texClockFace() {
  const [c, x] = cv(128, 128);
  x.fillStyle = '#d9d0b5'; x.beginPath(); x.arc(64, 64, 60, 0, 7); x.fill();
  x.strokeStyle = '#222'; x.lineWidth = 3; x.stroke();
  x.fillStyle = '#222'; x.font = `bold 14px ${UIF}`; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (let i = 1; i <= 12; i++) { const a = (i / 12) * Math.PI * 2 - Math.PI / 2; x.fillText(String(i), 64 + Math.cos(a) * 46, 64 + Math.sin(a) * 46); }
  x.lineWidth = 4; x.beginPath(); x.moveTo(64, 64); x.lineTo(64, 30); x.moveTo(64, 64); x.lineTo(86, 72); x.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Надписи-царапины на стенах: прозрачный холст с текстом.
export function scratchTexture(lines, opts = {}) {
  const w = opts.w || 512, h = opts.h || 256;
  const [c, x] = cv(w, h);
  const size = opts.size || 34;
  const col = opts.color || '220,214,200';
  x.textBaseline = 'top';
  let y = opts.pad || 16;
  for (const ln of lines) {
    const fs = ln.size || size;
    x.font = `bold ${fs}px ${HAND}`;
    const txt = ln.t ?? ln;
    const lx = ln.x ?? (opts.pad || 16);
    for (let k = 0; k < 3; k++) {
      x.fillStyle = k === 0 ? 'rgba(0,0,0,0.55)' : `rgba(${ln.color || col},${k === 1 ? 0.55 : 0.85})`;
      x.fillText(txt, lx + (k === 0 ? 2 : rr(-0.8, 0.8)), y + (k === 0 ? 2 : rr(-0.8, 0.8)));
    }
    y += fs * (ln.gap || 1.15);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Табличка с номером замка (I, II, III)
export function plateTexture(text) {
  const [c, x] = cv(128, 64);
  x.fillStyle = '#d9cfb2'; x.fillRect(0, 0, 128, 64);
  x.strokeStyle = '#3a2f22'; x.lineWidth = 4; x.strokeRect(3, 3, 122, 58);
  x.fillStyle = '#2a2118'; x.font = `bold 44px ${UIF}`;
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, 64, 35);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Алфавит A=1..Z=26 в 3 столбца (как на картинке из ТЗ)
export function alphabetTexture() {
  const [c, x] = cv(512, 512);
  x.textBaseline = 'top';
  x.font = `bold 34px ${HAND}`;
  for (let i = 0; i < 26; i++) {
    const col = Math.floor(i / 9), row = i % 9;
    const txt = `${ALPHA[i]} – ${i + 1}`;
    const px = 30 + col * 165, py = 24 + row * 52;
    x.fillStyle = 'rgba(0,0,0,0.55)'; x.fillText(txt, px + 2, py + 2);
    x.fillStyle = 'rgba(225,218,200,0.9)'; x.fillText(txt, px + rr(-1, 1), py + rr(-1, 1));
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Матрица, нацарапанная на стене
export function matrixScratchTexture(title, m) {
  const [c, x] = cv(512, 320);
  x.textBaseline = 'middle';
  const draw = (txt, px, py, fs) => {
    x.font = `bold ${fs}px ${HAND}`;
    x.fillStyle = 'rgba(0,0,0,0.55)'; x.fillText(txt, px + 2, py + 2);
    x.fillStyle = 'rgba(230,222,205,0.92)'; x.fillText(txt, px, py);
  };
  draw(title, 30, 40, 40);
  const rows = m.length, cols = m[0].length;
  const top = 100, rh = 64, cw = 92, left = 120;
  x.strokeStyle = 'rgba(230,222,205,0.9)'; x.lineWidth = 5;
  const bh = rows * rh;
  x.beginPath(); x.arc(left + 40, top + bh / 2, bh / 1.6, Math.PI * 0.7, Math.PI * 1.3); x.stroke();
  x.beginPath(); x.arc(left + cols * cw - 10, top + bh / 2, bh / 1.6, -Math.PI * 0.3, Math.PI * 0.3); x.stroke();
  m.forEach((row, i) => row.forEach((v, j) => draw(String(v), left + 30 + j * cw, top + rh / 2 + i * rh, 52)));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Лицо для скримера (2D, во весь экран)
export function drawScareFace(canvas) {
  const w = canvas.width = 512, h = canvas.height = 512;
  const x = canvas.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
  const g = x.createRadialGradient(256, 230, 30, 256, 256, 270);
  g.addColorStop(0, '#fbf6ec'); g.addColorStop(0.6, '#cfc5b3'); g.addColorStop(1, '#3b342b');
  x.fillStyle = g;
  x.beginPath(); x.ellipse(256, 260, 190, 240, 0, 0, Math.PI * 2); x.fill();
  // глазницы
  for (const ex of [176, 336]) {
    const eg = x.createRadialGradient(ex, 215, 4, ex, 215, 62);
    eg.addColorStop(0, '#000'); eg.addColorStop(0.75, '#090605'); eg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = eg; x.beginPath(); x.ellipse(ex, 215, 62, 44, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#ff1a10'; x.shadowColor = '#ff2010'; x.shadowBlur = 25;
    x.beginPath(); x.arc(ex + 4, 218, 7, 0, 7); x.fill();
    x.shadowBlur = 0;
  }
  // рот
  x.fillStyle = '#060202';
  x.beginPath(); x.moveTo(140, 360); x.quadraticCurveTo(256, 470, 372, 360); x.quadraticCurveTo(256, 400, 140, 360); x.fill();
  x.fillStyle = '#d8ceb8';
  for (let i = 0; i < 10; i++) {
    const tx = 160 + i * 21;
    x.beginPath(); x.moveTo(tx, 372 + Math.sin(i / 9 * Math.PI) * 16); x.lineTo(tx + 9, 400 + Math.sin(i / 9 * Math.PI) * 28); x.lineTo(tx + 18, 374 + Math.sin(i / 9 * Math.PI) * 16); x.fill();
  }
  // трещины
  x.strokeStyle = 'rgba(20,10,5,0.85)'; x.lineWidth = 3;
  for (const [sx, sy] of [[300, 40], [120, 120], [380, 300], [230, 330]]) {
    let px = sx, py = sy;
    x.beginPath(); x.moveTo(px, py);
    for (let i = 0; i < 9; i++) { px += rr(-18, 18); py += rr(8, 22); x.lineTo(px, py); }
    x.stroke();
  }
  // кровь из глаз
  x.fillStyle = 'rgba(120,0,0,0.85)';
  for (const ex of [170, 342]) { x.fillRect(ex, 250, 6, rr(60, 140)); }
}

// ---------- создание материалов ----------
const lam = (opts) => new THREE.MeshLambertMaterial(opts);

export function initMaterials() {
  T.woodFloor = texWoodFloor();
  T.boardsFloor = texBoardsFloor();
  T.woodDark = texWoodDark();
  T.woodLight = texWoodLight();
  T.checker = texChecker();
  T.tiles = texTiles();
  T.linoleum = texLinoleum();
  T.concrete = texConcrete();
  T.brick = texBrick();
  T.plaster = texPlaster();
  T.ceiling = texCeiling();
  T.wpWarm = texWallpaper('warm');
  T.wpGreen = texWallpaper('green');
  T.wpBlue = texWallpaper('blue');
  T.wpDark = texWallpaper('dark');
  T.school = texSchoolPaint();
  T.boards = texBoards();
  T.sheet = texFabric('170,165,150');
  T.mattress = texFabric('150,150,140', true);
  T.sofa = texFabric('90,30,28');
  T.blanket = texFabric('70,80,60');
  T.rug = texRug();
  T.metal = texMetal();
  T.rust = texMetal('#5a4a3e');
  T.garageDoor = texGarageDoor();
  T.books = texBooks();
  T.chalkboard = texChalkboard();
  T.mask = texMask();
  T.paperVictim = texPaper(false);
  T.paperTeacher = texPaper(true);
  T.portrait = texPortrait();
  T.clock = texClockFace();

  M.woodFloor = lam({ map: T.woodFloor });
  M.boardsFloor = lam({ map: T.boardsFloor });
  M.woodDark = lam({ map: T.woodDark });
  M.woodLight = lam({ map: T.woodLight });
  M.checker = lam({ map: T.checker });
  M.tiles = lam({ map: T.tiles });
  M.linoleum = lam({ map: T.linoleum });
  M.concrete = lam({ map: T.concrete });
  M.brick = lam({ map: T.brick });
  M.plaster = lam({ map: T.plaster });
  M.ceiling = lam({ map: T.ceiling });
  M.wpWarm = lam({ map: T.wpWarm });
  M.wpGreen = lam({ map: T.wpGreen });
  M.wpBlue = lam({ map: T.wpBlue });
  M.wpDark = lam({ map: T.wpDark });
  M.school = lam({ map: T.school });
  M.boards = lam({ map: T.boards });
  M.ext = lam({ color: 0x1a1816 });
  M.sheet = lam({ map: T.sheet });
  M.mattress = lam({ map: T.mattress });
  M.sofa = lam({ map: T.sofa });
  M.blanket = lam({ map: T.blanket });
  M.rug = lam({ map: T.rug });
  M.metal = lam({ map: T.metal });
  M.rust = lam({ map: T.rust });
  M.garageDoor = lam({ map: T.garageDoor });
  M.books = lam({ map: T.books });
  M.chalkboard = lam({ map: T.chalkboard, emissive: 0x0b100d });
  M.portrait = lam({ map: T.portrait });
  M.clock = lam({ map: T.clock });
  M.paperVictim = lam({ map: T.paperVictim, emissive: 0x1a1812, side: THREE.DoubleSide });
  M.paperTeacher = lam({ map: T.paperTeacher, emissive: 0x1d1b16, side: THREE.DoubleSide });
  M.white = lam({ color: 0xd8d4c8 });
  M.porcelain = lam({ color: 0xe8e4da });
  M.black = lam({ color: 0x111111 });
  M.dark = lam({ color: 0x2a2826 });
  M.grey = lam({ color: 0x595b5c });
  M.chrome = lam({ color: 0x9a9fa3 });
  M.glass = new THREE.MeshLambertMaterial({ color: 0x6f8a7a, transparent: true, opacity: 0.55 });
  M.glassBrown = new THREE.MeshLambertMaterial({ color: 0x5a3a18, transparent: true, opacity: 0.8 });
  M.vase = lam({ color: 0x3f5b78 });
  M.red = lam({ color: 0x8a1c16 });
  M.carPaint = lam({ color: 0x3a0f0e });
  M.carGlass = new THREE.MeshLambertMaterial({ color: 0x0a0e12, transparent: true, opacity: 0.85 });
  M.tire = lam({ color: 0x141414 });
  M.cardboard = lam({ color: 0x7a5c3a });
  M.suit = lam({ color: 0x3d3f42 });
  M.suitDark = lam({ color: 0x26272a });
  M.shirt = lam({ color: 0xbdb7a8 });
  M.tie = lam({ color: 0x6e0f0f });
  M.skin = lam({ color: 0xd9d2c4 });
  M.hair = lam({ color: 0x0c0b0a });
  M.mask = lam({ map: T.mask });
  M.pointer = lam({ color: 0x9c7a4c });
  M.bulb = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
  M.bulbOff = lam({ color: 0x555044 });
  M.tube = new THREE.MeshBasicMaterial({ color: 0xd8f0ff });
  M.eyeGlow = new THREE.MeshBasicMaterial({ color: 0xff2a14 });
  M.moon = new THREE.MeshBasicMaterial({ color: 0x5a6f8a });
  M.headlight = new THREE.MeshBasicMaterial({ color: 0xfff3c8 });
  M.taillight = new THREE.MeshBasicMaterial({ color: 0x4a0a08 });
  M.panelLed = new THREE.MeshBasicMaterial({ color: 0x33ff66 });
  M.panelLedRed = new THREE.MeshBasicMaterial({ color: 0xff3322 });
  M.gold = lam({ color: 0xc9a050, emissive: 0x1a1200 });
  M.keyMetal = lam({ color: 0xb8b8a8, emissive: 0x202018 });
  M.gascan = lam({ color: 0xb01e14, emissive: 0x1a0402 });
  M.lock = lam({ color: 0x8c8a80, emissive: 0x111111 });
  M.lockDial = lam({ color: 0x2a2a2a });
  M.shard = new THREE.MeshLambertMaterial({ color: 0x9ab0a0, transparent: true, opacity: 0.7 });
}
