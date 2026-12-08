// Мебель и предметы из примитивов. Каждая функция ставит предмет в мир W.
// Локальная система: перед предмета смотрит в +z, rot — поворот на 90°.
import * as THREE from 'three';
import { Piece, boxGeo } from './builder.js';
import { M } from './materials.js';
import { addCollider } from './physics.js';

const cyl = (rt, rb, h, seg = 12, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);

function yawFor(p, ldx, ldz) {
  const [wx, wz] = p.toWorld(ldx, ldz);
  return Math.atan2(-(wx - p.x), -(wz - p.z));
}

// ---------------- Кровать ----------------
export function bed(W, x, y, z, rot, o = {}) {
  const p = new Piece(W, x, y, z, rot);
  const w = o.w || 1.0, L = o.L || 2.0, legH = 0.36;
  const wd = M.woodDark;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.box(wd, sx * (w / 2 - 0.04), 0, sz * (L / 2 - 0.04), 0.07, legH + 0.06, 0.07);
  for (const sx of [-1, 1]) p.box(wd, sx * (w / 2 - 0.03), legH - 0.06, 0, 0.06, 0.18, L);
  p.box(wd, 0, 0, -L / 2 + 0.03, w, 1.05, 0.06);
  p.box(wd, 0, 0, L / 2 - 0.03, w, 0.62, 0.06);
  p.box(M.mattress, 0, legH + 0.06, 0, w - 0.08, 0.16, L - 0.12);
  if (o.double) {
    p.box(M.sheet, -w / 4, legH + 0.22, -L / 2 + 0.3, w * 0.4, 0.1, 0.3);
    p.box(M.sheet, w / 4, legH + 0.22, -L / 2 + 0.3, w * 0.4, 0.1, 0.3);
  } else {
    p.box(M.sheet, 0, legH + 0.22, -L / 2 + 0.3, w * 0.55, 0.1, 0.3);
  }
  p.box(o.blanket || M.blanket, 0, legH + 0.22, 0.25, w - 0.04, 0.05, L * 0.6);
  p.col(0, 0, 0, w, 0.62, L);
  p.col(0, 0, -L / 2 + 0.03, w, 1.05, 0.08);
  p.finish();
  if (o.hide) {
    // спрятаться под кроватью: камера под кроватью, смотрим вбок (в сторону +x локально)
    const side = o.hideSide || 1;
    W.addHide({
      id: o.hide, kind: 'bed', f: o.f,
      eye: p.wpos(side * 0.05, 0.2, 0.2), yaw: yawFor(p, side, 0),
      exit: p.wpos(side * (w / 2 + 0.55), 0, 0.2),
      pos: p.wpos(side * (w / 2 - 0.1), 0.6, 0.2),
      doors: [],
    });
  }
  return p;
}

// ---------------- Тумбочка с ящиком ----------------
export function nightstand(W, x, y, z, rot, o = {}) {
  const p = new Piece(W, x, y, z, rot);
  const w = 0.46, h = 0.56, d = 0.42, m = o.mat || M.woodDark;
  p.box(m, 0, 0, -d / 2 + 0.01, w, h, 0.02);
  p.box(m, -w / 2 + 0.01, 0, 0, 0.02, h, d);
  p.box(m, w / 2 - 0.01, 0, 0, 0.02, h, d);
  p.box(m, 0, h - 0.02, 0, w + 0.02, 0.03, d + 0.02);
  p.box(m, 0, 0, 0, w, 0.05, d);
  p.box(m, 0, 0.05, d / 2 - 0.01, w - 0.02, 0.26, 0.02); // нижняя дверца (глухая)
  p.col(0, 0, 0, w, h, d);
  // ящик
  const g = p.sub(0, 0.33, 0);
  p.box(m, 0, 0, d / 2 - 0.01, w - 0.03, 0.18, 0.02, { parent: g });
  p.box(M.dark, 0, 0, 0, w - 0.06, 0.02, d - 0.04, { parent: g });
  p.box(m, -w / 2 + 0.03, 0, 0, 0.015, 0.12, d - 0.04, { parent: g });
  p.box(m, w / 2 - 0.03, 0, 0, 0.015, 0.12, d - 0.04, { parent: g });
  p.box(m, 0, 0, -d / 2 + 0.03, w - 0.06, 0.12, 0.015, { parent: g });
  p.box(M.gold, 0, 0.07, d / 2 + 0.01, 0.08, 0.025, 0.025, { parent: g });
  p.finish();
  const cont = W.addContainer({
    id: o.id, kind: 'drawer', group: g, base: g.position.z, dist: 0.3,
    pos: p.wpos(0, 0.42, d / 2 + 0.05), label: 'ящик', locked: o.locked || null,
  });
  if (o.spot) W.addSpot({ id: o.spot, f: o.f, room: o.room, parent: g, local: new THREE.Vector3(0, 0.03, 0.02), container: cont, big: false });
  if (o.topSpot) W.addSpot({ id: o.topSpot, f: o.f, room: o.room, parent: W.scene, local: p.wpos(0.05, h + 0.02, 0), container: null, big: false });
  return { p, cont, top: p.wpos(0, h, 0) };
}

// ---------------- Шкаф (укрытие) ----------------
export function wardrobe(W, x, y, z, rot, o = {}) {
  const p = new Piece(W, x, y, z, rot);
  const w = 1.1, h = 2.1, d = 0.62, t = 0.03, m = o.mat || M.woodDark;
  p.box(m, 0, 0, -d / 2 + t / 2, w, h, t);
  p.box(m, -w / 2 + t / 2, 0, 0, t, h, d);
  p.box(m, w / 2 - t / 2, 0, 0, t, h, d);
  p.box(m, 0, h - t, 0, w, t, d);
  p.box(m, 0, 0, 0, w, 0.08, d);
  p.box(m, 0, h, 0, w + 0.06, 0.06, d + 0.04);
  p.box(M.chrome, 0, 1.78, -0.05, w - 0.1, 0.02, 0.02);
  p.box(M.suitDark, -0.24, 0.85, -0.1, 0.36, 0.92, 0.1);
  p.box(M.suit, 0.2, 0.95, -0.12, 0.3, 0.82, 0.08);
  const doors = [];
  for (const side of [-1, 1]) {
    const g = p.sub(side * (w / 2 - t), 0.08, d / 2 - 0.015);
    const dw = w / 2 - t - 0.005;
    for (let i = 0; i < 10; i++) p.box(m, -side * dw / 2, 0.12 + i * 0.185, 0, dw - 0.06, 0.11, 0.02, { parent: g, rx: -0.55 });
    p.box(m, -side * 0.025, 0, 0, 0.05, h - 0.12, 0.03, { parent: g });
    p.box(m, -side * (dw - 0.025), 0, 0, 0.05, h - 0.12, 0.03, { parent: g });
    p.box(m, -side * dw / 2, 0, 0, dw, 0.1, 0.03, { parent: g });
    p.box(m, -side * dw / 2, h - 0.22, 0, dw, 0.1, 0.03, { parent: g });
    p.box(M.gold, -side * (dw - 0.07), 1.05, 0.025, 0.02, 0.12, 0.02, { parent: g });
    doors.push({ g, side });
  }
  p.col(0, 0, 0, w, h, d, true);
  p.finish();
  W.addHide({
    id: o.hide, kind: 'wardrobe', f: o.f,
    eye: p.wpos(0, 1.5, 0.02), yaw: yawFor(p, 0, 1),
    exit: p.wpos(0, 0, d / 2 + 0.6), pos: p.wpos(0, 1.2, d / 2 + 0.02), doors,
  });
  return p;
}

// Металлический шкафчик (укрытие в подвале)
export function locker(W, x, y, z, rot, o = {}) {
  const p = new Piece(W, x, y, z, rot);
  const w = 0.7, h = 1.95, d = 0.55, t = 0.03, m = M.rust;
  p.box(m, 0, 0, -d / 2 + t / 2, w, h, t);
  p.box(m, -w / 2 + t / 2, 0, 0, t, h, d);
  p.box(m, w / 2 - t / 2, 0, 0, t, h, d);
  p.box(m, 0, h - t, 0, w, t, d);
  p.box(m, 0, 0, 0, w, 0.06, d);
  const g = p.sub(-w / 2 + t, 0.06, d / 2 - 0.015);
  p.box(m, (w - 2 * t) / 2, 0, 0, w - 2 * t, h - 0.1, 0.02, { parent: g });
  for (let i = 0; i < 5; i++) p.box(M.black, (w - 2 * t) / 2, 1.45 + i * 0.06, 0.012, 0.3, 0.02, 0.01, { parent: g });
  p.col(0, 0, 0, w, h, d, true);
  p.finish();
  W.addHide({
    id: o.hide, kind: 'wardrobe', f: o.f,
    eye: p.wpos(0, 1.55, 0.0), yaw: yawFor(p, 0, 1),
    exit: p.wpos(0, 0, d / 2 + 0.55), pos: p.wpos(0, 1.2, d / 2 + 0.02), doors: [{ g, side: -1 }],
  });
  return p;
}

// ---------------- Столы, стулья ----------------
export function table(W, x, y, z, rot, o = {}) {
  const p = new Piece(W, x, y, z, rot);
  const w = o.w || 1.2, d = o.d || 0.8, h = o.h || 0.76, m = o.mat || M.woodLight;
  p.box(m, 0, h - 0.05, 0, w, 0.05, d);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.box(m, sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.05), 0.06, h - 0.05, 0.06);
  p.box(m, 0, h - 0.16, -d / 2 + 0.05, w - 0.1, 0.1, 0.03);
  p.col(0, 0, 0, w, h, d);
  p.finish();
  return { p, top: (lx, lz) => p.wpos(lx, h, lz) };
}

export function chair(W, x, y, z, rot, o = {}) {
  const p = new Piece(W, x, y, z, rot);
  const m = o.mat || M.woodDark;
  p.box(m, 0, 0.44, 0, 0.44, 0.04, 0.44);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.box(m, sx * 0.19, 0, sz * 0.19, 0.04, 0.44, 0.04);
  if (o.broken) p.box(m, 0.05, 0.48, -0.2, 0.3, 0.3, 0.03, { rz: 0.4 });
  else {
    p.box(m, 0, 0.48, -0.2, 0.44, 0.04, 0.03);
    p.box(m, 0, 0.8, -0.2, 0.44, 0.08, 0.03);
    for (const sx of [-1, 1]) p.box(m, sx * 0.19, 0.48, -0.2, 0.04, 0.42, 0.04);
  }
  p.col(0, 0, 0, 0.46, o.broken ? 0.5 : 0.9, 0.46);
  p.finish();
  return p;
}

export function desk(W, x, y, z, rot, o = {}) {
  const p = new Piece(W, x, y, z, rot);
  const w = 1.5, d = 0.75, h = 0.78, m = M.woodDark;
  p.box(m, 0, h - 0.05, 0, w, 0.05, d);
  // правая тумба (ящики), левые ножки
  const px = w / 2 - 0.25;
  p.box(m, px, 0, 0, 0.48, h - 0.05, d - 0.04);
  for (const sz of [-1, 1]) p.box(m, -w / 2 + 0.05, 0, sz * (d / 2 - 0.06), 0.06, h - 0.05, 0.06);
  p.box(m, 0, h - 0.2, -d / 2 + 0.05, w - 0.1, 0.15, 0.03);
  p.box(m, px, 0.05, d / 2 - 0.01, 0.44, 0.3, 0.02); // нижний ящик (глухой)
  p.box(M.gold, px, 0.2, d / 2 + 0.005, 0.1, 0.02, 0.02);
  p.col(0, 0, 0, w, h, d);
  // верхний ящик — запертый (тайник)
  const g = p.sub(px, 0.42, 0);
  p.box(m, 0, 0, d / 2 - 0.01, 0.44, 0.24, 0.025, { parent: g });
  p.box(M.dark, 0, 0, 0.02, 0.4, 0.02, d - 0.12, { parent: g });
  for (const sx of [-1, 1]) p.box(m, sx * 0.2, 0, 0.02, 0.015, 0.16, d - 0.12, { parent: g });
  p.box(m, 0, 0, -d / 2 + 0.08, 0.4, 0.16, 0.015, { parent: g });
  p.box(M.gold, 0, 0.13, d / 2 + 0.01, 0.1, 0.02, 0.02, { parent: g });
  p.box(M.black, 0, 0.18, d / 2 + 0.005, 0.03, 0.04, 0.01, { parent: g }); // скважина
  // вещи на столе
  p.box(M.paperTeacher, -0.3, h, 0.05, 0.3, 0.01, 0.22, { ry: 0.3 });
  p.mesh(cyl(0.05, 0.06, 0.12), M.grey, -0.55, h + 0.06, -0.2);
  p.finish();
  const cont = W.addContainer({
    id: o.id, kind: 'drawer', group: g, base: g.position.z, dist: 0.35,
    pos: p.wpos(px, 0.55, d / 2 + 0.05), label: 'ящик стола', locked: o.locked || null,
  });
  if (o.spot) W.addSpot({ id: o.spot, f: o.f, room: o.room, parent: g, local: new THREE.Vector3(0, 0.03, 0.05), container: cont, big: false, locked: true });
  return { p, top: (lx, lz) => p.wpos(lx, h, lz) };
}

export function schoolDesk(W, x, y, z, rot) {
  const p = new Piece(W, x, y, z, rot);
  const m = M.woodLight;
  p.box(m, 0, 0.7, 0, 1.0, 0.04, 0.5, { rx: -0.08 });
  p.box(M.grey, 0, 0.15, -0.15, 0.95, 0.05, 0.3);
  for (const sx of [-1, 1]) { p.box(M.grey, sx * 0.45, 0, 0, 0.04, 0.72, 0.04); p.box(M.grey, sx * 0.45, 0, -0.2, 0.04, 0.72, 0.04); }
  p.col(0, 0, 0, 1.0, 0.75, 0.5);
  // стул сзади
  p.box(m, 0, 0.42, 0.5, 0.4, 0.04, 0.36);
  p.box(m, 0, 0.6, 0.7, 0.4, 0.25, 0.03);
  for (const sx of [-1, 1]) for (const sz of [0.35, 0.65]) p.box(M.grey, sx * 0.17, 0, sz, 0.03, 0.42, 0.03);
  p.col(0, 0, 0.52, 0.42, 0.85, 0.42);
  p.finish();
  return p;
}

// ---------------- Шкафы, полки ----------------
export function bookshelf(W, x, y, z, rot, o = {}) {
  const p = new Piece(W, x, y, z, rot);
  const w = o.w || 1.2, h = o.h || 2.0, d = 0.36, m = M.woodDark;
  p.box(m, 0, 0, -d / 2 + 0.01, w, h, 0.02);
  for (const sx of [-1, 1]) p.box(m, sx * (w / 2 - 0.015), 0, 0, 0.03, h, d);
  const n = 5;
  for (let i = 0; i <= n; i++) p.box(m, 0, (i * (h - 0.03)) / n, 0, w - 0.03, 0.03, d);
  for (let i = 0; i < n; i++) {
    if (o.gap === i) continue;
    const by = (i * (h - 0.03)) / n + 0.03;
    const bw = (w - 0.1) * (0.55 + ((i * 37) % 40) / 100);
    p.box(M.books, -w / 2 + 0.05 + bw / 2, by, 0.02, bw, 0.27, d - 0.1);
  }
  p.col(0, 0, 0, w, h, d, false);
  p.finish();
  const shelfY = (i) => (i * (h - 0.03)) / n + 0.03;
  if (o.spot) {
    const i = o.gap ?? 2;
    W.addSpot({ id: o.spot, f: o.f, room: o.room, parent: W.scene, local: p.wpos(w / 4, shelfY(i), 0.05), container: null, big: false });
  }
  return { p, shelfY: (i) => p.wpos(w / 4, shelfY(i), 0.05) };
}

export function metalShelf(W, x, y, z, rot, o = {}) {
  const p = new Piece(W, x, y, z, rot);
  const w = o.w || 1.4, h = 1.8, d = 0.45, m = M.rust;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.box(m, sx * (w / 2 - 0.02), 0, sz * (d / 2 - 0.02), 0.04, h, 0.04);
  for (let i = 0; i < 4; i++) p.box(m, 0, 0.1 + i * 0.55, 0, w, 0.03, d);
  // коробки и банки
  p.box(M.cardboard, -w / 4, 0.13, 0, 0.4, 0.3, 0.35);
  p.box(M.cardboard, w / 4, 1.23, 0, 0.45, 0.35, 0.38);
  p.mesh(cyl(0.08, 0.08, 0.22), M.metal, 0.1, 0.13 + 0.55 + 0.11, 0.05);
  p.mesh(cyl(0.08, 0.08, 0.22), M.red, 0.3, 0.13 + 0.55 + 0.11, -0.05);
  p.col(0, 0, 0, w, h, d);
  p.finish();
  if (o.spot) W.addSpot({ id: o.spot, f: o.f, room: o.room, parent: W.scene, local: p.wpos(-0.25, 0.13 + 0.55, 0.06), container: null, big: false });
  return p;
}

export function counter(W, x, y, z, rot, o = {}) {
  const p = new Piece(W, x, y, z, rot);
  const w = o.w || 2.0, h = 0.9, d = 0.6;
  p.box(M.woodLight, 0, 0, 0, w, h - 0.04, d - 0.02);
  p.box(M.grey, 0, h - 0.04, 0, w + 0.02, 0.04, d);
  const n = Math.round(w / 0.5);
  for (let i = 0; i < n; i++) {
    const cx = -w / 2 + (i + 0.5) * (w / n);
    p.box(M.woodDark, cx, 0.1, d / 2 - 0.005, w / n - 0.03, h - 0.2, 0.02);
    p.box(M.chrome, cx + 0.15, h - 0.25, d / 2 + 0.01, 0.02, 0.1, 0.02);
  }
  if (o.sink) {
    p.box(M.chrome, o.sink, h - 0.03, 0, 0.5, 0.02, 0.4);
    p.box(M.dark, o.sink, h - 0.02, 0, 0.42, 0.02, 0.32);
    p.box(M.chrome, o.sink, h, -0.22, 0.03, 0.3, 0.03);
    p.box(M.chrome, o.sink, h + 0.27, -0.15, 0.03, 0.03, 0.16);
  }
  p.col(0, 0, 0, w, h, d);
  p.finish();
  return { p, top: (lx, lz) => p.wpos(lx, h, lz) };
}

export function upperCabinet(W, x, y, z, rot, o = {}) {
  const p = new Piece(W, x, y, z, rot);
  const w = o.w || 0.8, h = 0.7, d = 0.35, by = 1.45, m = M.woodLight;
  p.box(m, 0, by, -d / 2 + 0.01, w, h, 0.02);
  for (const sx of [-1, 1]) p.box(m, sx * (w / 2 - 0.01), by, 0, 0.02, h, d);
  p.box(m, 0, by, 0, w, 0.02, d);
  p.box(m, 0, by + h - 0.02, 0, w, 0.02, d);
  p.box(m, 0, by + h / 2, 0, w - 0.04, 0.02, d - 0.04);
  p.mesh(cyl(0.04, 0.04, 0.1), M.white, 0.2, by + 0.07, 0);
  p.mesh(cyl(0.04, 0.04, 0.1), M.white, 0.28, by + 0.07, 0.02);
  const g = p.sub(-w / 2, by, d / 2 + 0.01);
  p.box(m, w / 2, 0.01, 0, w - 0.01, h - 0.02, 0.02, { parent: g });
  p.box(M.chrome, w - 0.07, h / 2 - 0.05, 0.02, 0.02, 0.1, 0.02, { parent: g });
  p.finish();
  const cont = W.addContainer({
    id: o.id, kind: 'hinge', group: g, angle: -1.9,
    pos: p.wpos(0, by + h / 2, d / 2 + 0.05), label: 'шкафчик',
  });
  if (o.spot) W.addSpot({ id: o.spot, f: o.f, room: o.room, parent: W.scene, local: p.wpos(-0.15, by + 0.025, 0.02), container: cont, big: false });
  return { p, cont };
}

export function fridge(W, x, y, z, rot, o = {}) {
  const p = new Piece(W, x, y, z, rot);
  const w = 0.72, h = 1.8, d = 0.66, m = M.white;
  p.box(m, 0, 0, -d / 2 + 0.02, w, h, 0.04);
  for (const sx of [-1, 1]) p.box(m, sx * (w / 2 - 0.02), 0, 0, 0.04, h, d);
  p.box(m, 0, 0, 0, w, 0.08, d);
  p.box(m, 0, h - 0.04, 0, w, 0.04, d);
  p.box(M.dark, 0, 0.08, -d / 2 + 0.05, w - 0.08, h - 0.16, 0.02);
  for (const sy of [0.5, 0.95, 1.4]) p.box(M.glass, 0, sy, 0, w - 0.08, 0.015, d - 0.1);
  p.mesh(cyl(0.05, 0.05, 0.2), M.glassBrown, 0.2, 0.95 + 0.11, -0.1);
  p.box(M.red, -0.15, 0.5 + 0.015, 0, 0.2, 0.12, 0.15);
  p.col(0, 0, 0, w, h, d, false);
  const g = p.sub(w / 2, 0.04, d / 2);
  p.box(m, -w / 2, 0, 0.02, w, h - 0.06, 0.05, { parent: g });
  p.box(M.chrome, -w + 0.08, 0.7, 0.07, 0.03, 0.5, 0.03, { parent: g });
  p.finish();
  const cont = W.addContainer({ id: o.id, kind: 'hinge', group: g, angle: 1.9, pos: p.wpos(0, 1.1, d / 2 + 0.06), label: 'холодильник' });
  if (o.spot) W.addSpot({ id: o.spot, f: o.f, room: o.room, parent: W.scene, local: p.wpos(-0.05, 0.95 + 0.015, 0.05), container: cont, big: false });
  return { p, cont };
}

export function stove(W, x, y, z, rot) {
  const p = new Piece(W, x, y, z, rot);
  p.box(M.white, 0, 0, 0, 0.6, 0.88, 0.6);
  p.box(M.dark, 0, 0.88, 0, 0.6, 0.02, 0.6);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.mesh(cyl(0.09, 0.09, 0.02), M.black, sx * 0.14, 0.91, sz * 0.13);
  p.box(M.dark, 0, 0.15, 0.3, 0.5, 0.45, 0.01);
  p.col(0, 0, 0, 0.6, 0.9, 0.6);
  p.finish();
  return p;
}

// ---------------- Гостиная ----------------
export function sofa(W, x, y, z, rot, o = {}) {
  const p = new Piece(W, x, y, z, rot);
  const w = o.w || 2.0, d = 0.85, m = M.sofa;
  p.box(m, 0, 0.1, 0, w, 0.32, d);
  p.box(m, 0, 0.1, -d / 2 + 0.12, w, 0.75, 0.24);
  for (const sx of [-1, 1]) p.box(m, sx * (w / 2 - 0.1), 0.1, 0, 0.2, 0.55, d);
  for (let i = 0; i < 2; i++) p.box(m, -w / 4 + (i * w) / 2, 0.42, 0.08, w / 2 - 0.25, 0.12, d - 0.3);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.box(M.woodDark, sx * (w / 2 - 0.08), 0, sz * (d / 2 - 0.08), 0.06, 0.1, 0.06);
  p.col(0, 0, 0, w, 0.85, d);
  p.finish();
  if (o.spot) W.addSpot({ id: o.spot, f: o.f, room: o.room, parent: W.scene, local: p.wpos(w / 4, 0.55, 0.05), container: null, big: false });
  return p;
}

export function armchair(W, x, y, z, rot) {
  const p = new Piece(W, x, y, z, rot);
  const m = M.sofa;
  p.box(m, 0, 0.1, 0, 0.85, 0.32, 0.85);
  p.box(m, 0, 0.1, -0.31, 0.85, 0.8, 0.22);
  for (const sx of [-1, 1]) p.box(m, sx * 0.34, 0.1, 0, 0.17, 0.58, 0.85);
  p.col(0, 0, 0, 0.85, 0.9, 0.85);
  p.finish();
  return p;
}

export function tvStand(W, x, y, z, rot, o = {}) {
  const p = new Piece(W, x, y, z, rot);
  const w = 1.2, h = 0.5, d = 0.45, m = M.woodDark;
  p.box(m, 0, 0, -d / 2 + 0.01, w, h, 0.02);
  for (const sx of [-1, 1]) p.box(m, sx * (w / 2 - 0.01), 0, 0, 0.02, h, d);
  p.box(m, 0, h - 0.02, 0, w, 0.03, d);
  p.box(m, 0, 0, 0, w, 0.04, d);
  p.box(m, 0.3, 0.04, d / 2 - 0.01, 0.56, 0.42, 0.02);
  // телевизор
  p.box(M.dark, 0, h, -0.02, 0.75, 0.55, 0.45);
  p.box(M.black, 0, h + 0.07, 0.205, 0.6, 0.42, 0.01);
  p.col(0, 0, 0, w, h + 0.55, d);
  const g = p.sub(-0.3, 0.06, 0);
  p.box(m, 0, 0, d / 2 - 0.01, 0.56, 0.38, 0.02, { parent: g });
  p.box(M.dark, 0, 0, 0, 0.52, 0.02, d - 0.05, { parent: g });
  for (const sx of [-1, 1]) p.box(m, sx * 0.26, 0, 0, 0.015, 0.2, d - 0.05, { parent: g });
  p.box(M.gold, 0, 0.3, d / 2 + 0.01, 0.1, 0.02, 0.02, { parent: g });
  p.finish();
  const cont = W.addContainer({ id: o.id, kind: 'drawer', group: g, base: g.position.z, dist: 0.32, pos: p.wpos(-0.3, 0.3, d / 2 + 0.05), label: 'ящик тумбы' });
  if (o.spot) W.addSpot({ id: o.spot, f: o.f, room: o.room, parent: g, local: new THREE.Vector3(0, 0.03, 0.02), container: cont, big: false });
  return p;
}

export function commode(W, x, y, z, rot, o = {}) {
  const p = new Piece(W, x, y, z, rot);
  const w = o.w || 1.0, h = 0.85, d = 0.48, m = o.mat || M.woodDark;
  p.box(m, 0, 0, -d / 2 + 0.01, w, h, 0.02);
  for (const sx of [-1, 1]) p.box(m, sx * (w / 2 - 0.01), 0, 0, 0.02, h, d);
  p.box(m, 0, h - 0.03, 0, w + 0.03, 0.03, d + 0.02);
  p.box(m, 0, 0, 0, w, 0.06, d);
  p.box(m, 0, 0.06, d / 2 - 0.01, w - 0.04, 0.5, 0.02);
  p.box(M.gold, -0.2, 0.3, d / 2 + 0.005, 0.1, 0.02, 0.02);
  p.box(M.gold, 0.2, 0.3, d / 2 + 0.005, 0.1, 0.02, 0.02);
  p.col(0, 0, 0, w, h, d);
  const g = p.sub(0, 0.58, 0);
  p.box(m, 0, 0, d / 2 - 0.01, w - 0.04, 0.22, 0.02, { parent: g });
  p.box(M.dark, 0, 0, 0, w - 0.08, 0.02, d - 0.05, { parent: g });
  for (const sx of [-1, 1]) p.box(m, sx * (w / 2 - 0.04), 0, 0, 0.015, 0.14, d - 0.05, { parent: g });
  p.box(M.gold, 0, 0.1, d / 2 + 0.01, 0.12, 0.02, 0.02, { parent: g });
  p.finish();
  const cont = W.addContainer({ id: o.id, kind: 'drawer', group: g, base: g.position.z, dist: 0.32, pos: p.wpos(0, 0.7, d / 2 + 0.05), label: 'ящик комода' });
  if (o.spot) W.addSpot({ id: o.spot, f: o.f, room: o.room, parent: g, local: new THREE.Vector3(0.1, 0.03, 0.02), container: cont, big: false });
  return { p, top: (lx, lz) => p.wpos(lx, h, lz) };
}

export function fireplace(W, x, y, z, rot) {
  const p = new Piece(W, x, y, z, rot);
  p.box(M.brick, -0.6, 0, 0, 0.3, 1.1, 0.5);
  p.box(M.brick, 0.6, 0, 0, 0.3, 1.1, 0.5);
  p.box(M.brick, 0, 0.8, 0, 0.9, 0.3, 0.5);
  p.box(M.black, 0, 0, -0.15, 0.9, 0.8, 0.2);
  p.box(M.woodDark, 0, 1.1, 0.02, 1.7, 0.07, 0.6);
  p.box(M.dark, 0, 0, 0.1, 0.6, 0.06, 0.3);
  p.col(0, 0, 0, 1.5, 1.17, 0.6);
  p.finish();
  return p;
}

export function clock(W, x, y, z, rot) {
  const p = new Piece(W, x, y, z, rot);
  p.box(M.woodDark, 0, 0, 0, 0.5, 2.0, 0.35);
  p.box(M.woodDark, 0, 2.0, 0, 0.56, 0.12, 0.4);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.19, 24), M.clock);
  face.position.set(0, 1.7, 0.176);
  p.bake(face);
  p.box(M.glass, 0, 0.5, 0.17, 0.3, 0.8, 0.01);
  p.col(0, 0, 0, 0.5, 2.1, 0.35, true);
  p.finish();
  return p;
}

export function coatRack(W, x, y, z) {
  const p = new Piece(W, x, y, z, 0);
  p.mesh(cyl(0.025, 0.025, 1.8), M.woodDark, 0, 0.9, 0);
  p.mesh(cyl(0.2, 0.22, 0.04), M.woodDark, 0, 0.02, 0);
  p.box(M.suitDark, 0.08, 0.7, 0, 0.35, 0.95, 0.15, { ry: 0.4 });
  p.col(0, 0, 0, 0.4, 1.8, 0.4);
  p.finish();
  return p;
}

// ---------------- Ванная ----------------
export function bathtub(W, x, y, z, rot) {
  const p = new Piece(W, x, y, z, rot);
  const w = 1.7, d = 0.75, h = 0.58, m = M.white;
  p.box(m, 0, 0, 0, w, 0.08, d);
  p.box(m, 0, 0, -d / 2 + 0.04, w, h, 0.08);
  p.box(m, 0, 0, d / 2 - 0.04, w, h, 0.08);
  p.box(m, -w / 2 + 0.04, 0, 0, 0.08, h, d);
  p.box(m, w / 2 - 0.04, 0, 0, 0.08, h, d);
  p.box(M.rust, 0, 0.08, 0, w - 0.2, 0.06, d - 0.2); // ржавая вода
  p.box(M.chrome, -w / 2 + 0.12, h, -d / 2 + 0.05, 0.04, 0.25, 0.04);
  p.col(0, 0, 0, w, h, d);
  p.finish();
  return p;
}

export function bathSink(W, x, y, z, rot, o = {}) {
  const p = new Piece(W, x, y, z, rot);
  p.mesh(cyl(0.09, 0.12, 0.78), M.white, 0, 0.39, -0.1);
  p.box(M.white, 0, 0.78, -0.05, 0.6, 0.12, 0.45);
  p.box(M.dark, 0, 0.86, -0.04, 0.46, 0.05, 0.32);
  p.box(M.chrome, 0, 0.9, -0.24, 0.03, 0.16, 0.03);
  p.col(0, 0, -0.05, 0.6, 0.9, 0.45);
  // зеркальный шкафчик
  const by = 1.35;
  p.box(M.white, 0, by, -0.2, 0.6, 0.6, 0.02);
  for (const sx of [-1, 1]) p.box(M.white, sx * 0.29, by, -0.12, 0.02, 0.6, 0.16);
  p.box(M.white, 0, by, -0.12, 0.6, 0.02, 0.16);
  p.box(M.white, 0, by + 0.58, -0.12, 0.6, 0.02, 0.16);
  p.mesh(cyl(0.025, 0.025, 0.09), M.red, 0.18, by + 0.065, -0.12);
  const g = p.sub(-0.3, by, -0.035);
  p.box(M.white, 0.3, 0, 0, 0.6, 0.6, 0.02, { parent: g });
  p.box(M.chrome, 0.3, 0.05, 0.012, 0.52, 0.5, 0.005, { parent: g });
  p.finish();
  const cont = W.addContainer({ id: o.id, kind: 'hinge', group: g, angle: -1.8, pos: p.wpos(0, by + 0.3, 0.0), label: 'зеркальный шкафчик' });
  if (o.spot) W.addSpot({ id: o.spot, f: o.f, room: o.room, parent: W.scene, local: p.wpos(-0.08, by + 0.02, -0.12), container: cont, big: false });
  return p;
}

export function toilet(W, x, y, z, rot) {
  const p = new Piece(W, x, y, z, rot);
  p.mesh(cyl(0.15, 0.12, 0.4), M.white, 0, 0.2, 0.05);
  p.mesh(cyl(0.2, 0.18, 0.06), M.white, 0, 0.43, 0.08);
  p.box(M.white, 0, 0.4, -0.2, 0.45, 0.4, 0.18);
  p.col(0, 0, -0.03, 0.45, 0.8, 0.6);
  p.finish();
  return p;
}

// ---------------- Подвал / гараж ----------------
export function crate(W, x, y, z, rot, o = {}) {
  const p = new Piece(W, x, y, z, rot);
  const w = 0.7, h = 0.5, d = 0.5, m = o.mat || M.woodLight;
  p.box(m, 0, 0, 0, w, 0.03, d);
  p.box(m, 0, 0, -d / 2 + 0.015, w, h, 0.03);
  p.box(m, 0, 0, d / 2 - 0.015, w, h, 0.03);
  for (const sx of [-1, 1]) p.box(m, sx * (w / 2 - 0.015), 0, 0, 0.03, h, d);
  p.col(0, 0, 0, w, h + 0.05, d);
  const g = p.sub(0, h, -d / 2);
  p.box(m, 0, 0, d / 2, w + 0.02, 0.04, d + 0.02, { parent: g });
  p.finish();
  const cont = W.addContainer({ id: o.id, kind: 'lid', group: g, angle: -1.9, pos: p.wpos(0, h, 0.1), label: o.label || 'ящик' });
  if (o.spot) W.addSpot({ id: o.spot, f: o.f, room: o.room, parent: W.scene, local: p.wpos(0, 0.04, 0), container: cont, big: false });
  return p;
}

export function boxPile(W, x, y, z, rot) {
  const p = new Piece(W, x, y, z, rot);
  p.box(M.cardboard, 0, 0, 0, 0.6, 0.45, 0.5);
  p.box(M.cardboard, 0.05, 0.45, 0.02, 0.5, 0.38, 0.42, { ry: 0.2 });
  p.box(M.cardboard, 0.55, 0, 0.1, 0.45, 0.5, 0.45, { ry: -0.15 });
  p.col(0.25, 0, 0.05, 1.1, 0.85, 0.55);
  p.finish();
  return p;
}

export function workbench(W, x, y, z, rot, o = {}) {
  const p = new Piece(W, x, y, z, rot);
  const w = o.w || 2.0, d = 0.7, h = 0.9;
  p.box(M.woodLight, 0, h - 0.06, 0, w, 0.06, d);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.box(M.rust, sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.05), 0.06, h - 0.06, 0.06);
  p.box(M.woodLight, 0, 0.2, 0, w - 0.1, 0.03, d - 0.1);
  p.box(M.rust, -w / 2 + 0.25, h, 0.2, 0.18, 0.14, 0.15); // тиски
  p.box(M.boards, 0, h, -d / 2 + 0.02, w, 0.9, 0.03); // перфорированная доска
  p.box(M.metal, -0.3, h + 0.35, -d / 2 + 0.06, 0.04, 0.3, 0.02, { rz: 0.3 });
  p.box(M.metal, 0.1, h + 0.3, -d / 2 + 0.06, 0.25, 0.04, 0.02);
  p.col(0, 0, 0, w, h, d);
  p.finish();
  if (o.spot) W.addSpot({ id: o.spot, f: o.f, room: o.room, parent: W.scene, local: p.wpos(w / 4, h, 0.1), container: null, big: false });
  return { p, top: (lx, lz) => p.wpos(lx, h, lz) };
}

export function toolbox(W, x, y, z, rot, o = {}) {
  const p = new Piece(W, x, y, z, rot);
  const w = 0.55, h = 0.24, d = 0.28, m = M.red;
  p.box(m, 0, 0, 0, w, 0.02, d);
  p.box(m, 0, 0, -d / 2 + 0.01, w, h, 0.02);
  p.box(m, 0, 0, d / 2 - 0.01, w, h, 0.02);
  for (const sx of [-1, 1]) p.box(m, sx * (w / 2 - 0.01), 0, 0, 0.02, h, d);
  p.col(0, 0, 0, w, h + 0.04, d);
  const g = p.sub(0, h, -d / 2);
  p.box(m, 0, 0, d / 2, w + 0.01, 0.03, d + 0.01, { parent: g });
  p.box(M.black, 0, 0.03, d / 2, 0.2, 0.03, 0.03, { parent: g });
  p.finish();
  const cont = W.addContainer({ id: o.id, kind: 'lid', group: g, angle: -1.8, pos: p.wpos(0, h, 0.05), label: 'ящик с инструментами' });
  if (o.spot) W.addSpot({ id: o.spot, f: o.f, room: o.room, parent: W.scene, local: p.wpos(0, 0.025, 0), container: cont, big: false });
  return p;
}

export function boiler(W, x, y, z) {
  const p = new Piece(W, x, y, z, 0);
  p.mesh(cyl(0.45, 0.45, 2.0, 18), M.rust, 0, 1.0, 0);
  p.mesh(cyl(0.08, 0.08, 1.2), M.rust, 0, 2.6, 0);
  p.mesh(cyl(0.06, 0.06, 2.5), M.metal, 0.6, 1.4, 0, { rz: Math.PI / 2 });
  p.col(0, 0, 0, 0.92, 2.0, 0.92, true);
  p.finish();
  return p;
}

export function barrel(W, x, y, z) {
  const p = new Piece(W, x, y, z, 0);
  p.mesh(cyl(0.3, 0.3, 0.9, 14), M.rust, 0, 0.45, 0);
  p.mesh(cyl(0.31, 0.31, 0.04, 14), M.dark, 0, 0.2, 0);
  p.mesh(cyl(0.31, 0.31, 0.04, 14), M.dark, 0, 0.7, 0);
  p.col(0, 0, 0, 0.6, 0.9, 0.6);
  p.finish();
  return p;
}

export function tires(W, x, y, z) {
  const p = new Piece(W, x, y, z, 0);
  const tg = new THREE.TorusGeometry(0.3, 0.11, 8, 16);
  for (let i = 0; i < 3; i++) p.mesh(tg, M.tire, 0, 0.11 + i * 0.22, 0, { rx: Math.PI / 2 });
  p.col(0, 0, 0, 0.8, 0.66, 0.8);
  p.finish();
  return p;
}

// ---------------- Декор стен ----------------
// Окно, заколоченное досками; ставится на стену. (x,z) — точка на поверхности стены, rot — куда смотрит лицевая сторона.
export function boardedWindow(W, x, y, z, rot) {
  const p = new Piece(W, x, y, z, rot);
  const w = 1.2, h = 1.3, sill = 0.95;
  p.box(M.moon, 0, sill + 0.05, 0.005, w - 0.1, h - 0.1, 0.01); // лунный свет в щелях
  p.box(M.black, 0, sill + 0.05, 0.012, w - 0.1, h - 0.1, 0.005);
  for (const sx of [-1, 1]) p.box(M.woodDark, sx * (w / 2), sill, 0.03, 0.08, h, 0.06);
  p.box(M.woodDark, 0, sill - 0.05, 0.04, w + 0.2, 0.08, 0.1);
  p.box(M.woodDark, 0, sill + h - 0.04, 0.03, w + 0.08, 0.08, 0.06);
  const boards = [[0.2, 0.08], [0.5, -0.06], [0.82, 0.05], [1.1, -0.03]];
  for (const [by, rz] of boards) p.box(M.boards, 0, sill + by, 0.06, w + 0.25, 0.16, 0.03, { rz });
  // светящиеся щели между досками
  for (const by of [0.36, 0.67, 0.97]) p.box(M.moon, 0, sill + by, 0.02, w - 0.15, 0.025, 0.005);
  p.finish();
  return p;
}

export function picture(W, x, y, z, rot, o = {}) {
  const p = new Piece(W, x, y, z, rot);
  const w = o.w || 0.5, h = o.h || 0.62, by = o.y || 1.5;
  p.box(M.woodDark, 0, by - 0.04, 0.015, w + 0.08, h + 0.08, 0.03);
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), o.mat || M.portrait);
  pl.position.set(0, by + h / 2 - 0.04, 0.032);
  if (o.tilt) pl.rotation.z = o.tilt;
  p.bake(pl);
  p.finish();
  return p;
}

export function chalkboard(W, x, y, z, rot) {
  const p = new Piece(W, x, y, z, rot);
  const w = 3.2, h = 1.4, by = 0.9;
  p.box(M.woodDark, 0, by - 0.06, 0.02, w + 0.12, h + 0.12, 0.04);
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), M.chalkboard);
  pl.position.set(0, by + h / 2, 0.045);
  p.bake(pl);
  p.box(M.woodDark, 0, by - 0.08, 0.08, w, 0.04, 0.1);
  p.box(M.white, -0.6, by - 0.04, 0.08, 0.08, 0.02, 0.02);
  p.finish();
  return p;
}

export function rug(W, x, y, z, w, d, rotY = 0) {
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, d), M.rug);
  pl.rotation.x = -Math.PI / 2;
  pl.rotation.z = rotY;
  pl.position.set(x, y + 0.012, z);
  pl.updateMatrix();
  W.batch.add(pl.geometry, M.rug, pl.matrix);
}

// Лампа под потолком (свет назначается из пула ближайших источников)
export function lamp(W, x, y, z, o = {}) {
  const p = new Piece(W, x, y, z, 0);
  const drop = o.drop ?? 0.6;
  if (o.tube) {
    p.box(M.grey, 0, -0.08, 0, 1.3, 0.06, 0.2);
    p.box(o.off ? M.bulbOff : M.tube, 0, -0.12, 0, 1.2, 0.04, 0.06);
  } else {
    p.mesh(cyl(0.006, 0.006, drop), M.black, 0, -drop / 2, 0);
    p.mesh(cyl(0.05, 0.18, 0.14, 14, true), M.dark, 0, -drop - 0.02, 0);
    p.mesh(new THREE.SphereGeometry(0.055, 10, 8), o.off ? M.bulbOff : M.bulb, 0, -drop - 0.08, 0);
  }
  p.finish();
  if (!o.off) W.addLamp({ x, y: y - (o.tube ? 0.2 : drop + 0.12), z, color: o.color ?? 0xffc98a, power: o.power ?? 1, flicker: !!o.flicker, f: o.f });
  return p;
}

// ---------------- Машина ----------------
export function car(W, x, y, z) {
  // машина смотрит в +x (к воротам)
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const add = (geo, mat, px, py, pz, r = {}) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(px, py, pz);
    if (r.rx) m.rotation.x = r.rx;
    if (r.rz) m.rotation.z = r.rz;
    if (r.ry) m.rotation.y = r.ry;
    g.add(m);
    return m;
  };
  const L = 4.3, Wd = 1.75;
  add(boxGeo(L, 0.55, Wd), M.carPaint, 0, 0.55, 0);
  add(boxGeo(L - 0.1, 0.2, Wd - 0.1), M.dark, 0, 0.32, 0);
  add(boxGeo(2.2, 0.5, Wd - 0.12), M.carPaint, -0.25, 1.07, 0);
  add(boxGeo(2.0, 0.42, Wd - 0.08), M.carGlass, -0.25, 1.08, 0);
  add(boxGeo(0.06, 0.4, Wd - 0.2), M.carGlass, 0.87, 1.05, 0, { rz: 0.5 });
  add(boxGeo(0.06, 0.4, Wd - 0.2), M.carGlass, -1.37, 1.05, 0, { rz: -0.5 });
  const wheel = new THREE.CylinderGeometry(0.33, 0.33, 0.22, 16);
  for (const wx of [-1.35, 1.35]) for (const wz of [-1, 1]) add(wheel, M.tire, wx, 0.33, wz * (Wd / 2 - 0.05), { rx: Math.PI / 2 });
  for (const wz of [-0.6, 0.6]) {
    add(boxGeo(0.04, 0.14, 0.3), M.headlight, L / 2 + 0.01, 0.62, wz);
    add(boxGeo(0.04, 0.12, 0.3), M.taillight, -L / 2 - 0.01, 0.62, wz);
  }
  add(boxGeo(0.06, 0.12, Wd - 0.2), M.chrome, L / 2 + 0.02, 0.38, 0);
  add(boxGeo(0.06, 0.12, Wd - 0.2), M.chrome, -L / 2 - 0.02, 0.38, 0);
  add(boxGeo(0.04, 0.12, 0.18), M.dark, -1.5, 0.7, -Wd / 2 - 0.01); // лючок бака
  // руль и сиденья
  add(new THREE.TorusGeometry(0.17, 0.02, 6, 16), M.black, 0.35, 1.05, -0.38, { ry: Math.PI / 2, rz: 0.4 });
  add(boxGeo(0.5, 0.15, 0.5), M.suitDark, -0.15, 0.75, -0.38);
  add(boxGeo(0.12, 0.6, 0.5), M.suitDark, -0.45, 0.82, -0.38);
  add(boxGeo(0.5, 0.15, 0.5), M.suitDark, -0.15, 0.75, 0.38);
  add(boxGeo(0.12, 0.6, 0.5), M.suitDark, -0.45, 0.82, 0.38);
  add(boxGeo(0.25, 0.25, Wd - 0.3), M.dark, 0.6, 0.85, 0);
  W.scene.add(g);
  const col = addCollider(x - L / 2, y, z - Wd / 2, x + L / 2, y + 1.35, z + Wd / 2, { sight: false });
  return {
    group: g, col,
    doorPos: new THREE.Vector3(x - 0.1, y + 1.0, z - Wd / 2 - 0.05),
    fuelPos: new THREE.Vector3(x - 1.5, y + 0.7, z - Wd / 2 - 0.05),
    seat: new THREE.Vector3(x - 0.2, y + 1.25, z - 0.38),
  };
}

// ---------------- Бьющиеся/звенящие предметы ----------------
export function knockable(W, kind, x, y, z, o = {}) {
  const g = new THREE.Group();
  let r = 0.1, h = 0.3, mat = 'glass';
  if (kind === 'bottle') {
    const m = o.brown ? M.glassBrown : M.glass;
    const b = new THREE.Mesh(cyl(0.045, 0.045, 0.22, 10), m); b.position.y = 0.11; g.add(b);
    const n = new THREE.Mesh(cyl(0.015, 0.04, 0.1, 8), m); n.position.y = 0.27; g.add(n);
    r = 0.06; h = 0.32;
  } else if (kind === 'vase') {
    const pts = [];
    for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new THREE.Vector2(0.05 + Math.sin(t * Math.PI) * 0.09 + (t > 0.85 ? (t - 0.85) * 0.4 : 0), t * 0.38)); }
    const v = new THREE.Mesh(new THREE.LatheGeometry(pts, 12), M.vase); g.add(v);
    r = 0.13; h = 0.38;
  } else if (kind === 'plates') {
    for (let i = 0; i < 5; i++) { const pl = new THREE.Mesh(cyl(0.12, 0.09, 0.02, 14), M.white); pl.position.y = 0.01 + i * 0.022; g.add(pl); }
    r = 0.12; h = 0.12;
  } else if (kind === 'glasses') {
    for (let i = 0; i < 3; i++) { const gl = new THREE.Mesh(cyl(0.035, 0.03, 0.1, 8), M.glass); gl.position.set((i - 1) * 0.08, 0.05, (i % 2) * 0.05); g.add(gl); }
    r = 0.12; h = 0.1;
  } else if (kind === 'can') {
    const c = new THREE.Mesh(cyl(0.05, 0.05, 0.14, 10), M.metal); c.position.y = 0.07; g.add(c);
    r = 0.06; h = 0.14; mat = 'metal';
  } else if (kind === 'bucket') {
    const c = new THREE.Mesh(cyl(0.16, 0.12, 0.3, 12, true), M.metal); c.position.y = 0.15; g.add(c);
    const bt = new THREE.Mesh(cyl(0.12, 0.12, 0.01, 12), M.metal); bt.position.y = 0.005; g.add(bt);
    const hd = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.006, 4, 12, Math.PI), M.metal); hd.position.y = 0.3; g.add(hd);
    r = 0.16; h = 0.3; mat = 'metal';
  } else if (kind === 'pot') {
    const c = new THREE.Mesh(cyl(0.14, 0.13, 0.16, 12), M.metal); c.position.y = 0.08; g.add(c);
    const hd = new THREE.Mesh(boxGeo(0.18, 0.02, 0.03), M.dark); hd.position.set(0.22, 0.14, 0); g.add(hd);
    r = 0.15; h = 0.16; mat = 'metal';
  } else if (kind === 'flask') {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), M.glass); b.position.y = 0.08; g.add(b);
    const n = new THREE.Mesh(cyl(0.02, 0.025, 0.12, 8), M.glass); n.position.y = 0.2; g.add(n);
    r = 0.08; h = 0.26;
  }
  g.position.set(x, y, z);
  g.rotation.y = Math.random() * Math.PI * 2;
  W.scene.add(g);
  return W.addKnock({ kind, mat, group: g, x, y, z, r, h, f: o.f, home: { x, y, z } });
}

// ---------------- Предметы (создаёт игра) ----------------
export function noteMesh(teacher) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.2), teacher ? M.paperTeacher : M.paperVictim);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.004;
  g.add(m);
  return g;
}

export function keyMesh(color = M.keyMetal) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.007, 6, 14), color);
  ring.rotation.x = Math.PI / 2; ring.position.set(-0.05, 0.008, 0); g.add(ring);
  const sh = new THREE.Mesh(boxGeo(0.08, 0.01, 0.012), color); sh.position.set(0.01, 0.008, 0); g.add(sh);
  const t1 = new THREE.Mesh(boxGeo(0.012, 0.01, 0.02), color); t1.position.set(0.035, 0.008, 0.012); g.add(t1);
  const t2 = new THREE.Mesh(boxGeo(0.012, 0.01, 0.015), color); t2.position.set(0.05, 0.008, 0.01); g.add(t2);
  // бирка, чтобы было видно в темноте
  const tag = new THREE.Mesh(boxGeo(0.04, 0.006, 0.025), M.paperTeacher); tag.position.set(-0.1, 0.004, 0); g.add(tag);
  g.scale.setScalar(1.6);
  return g;
}

export function gascanMesh() {
  const g = new THREE.Group();
  const b = new THREE.Mesh(boxGeo(0.34, 0.42, 0.18), M.gascan); b.position.y = 0.21; g.add(b);
  const h = new THREE.Mesh(boxGeo(0.2, 0.04, 0.04), M.dark); h.position.set(-0.03, 0.45, 0); g.add(h);
  const s = new THREE.Mesh(cyl(0.025, 0.03, 0.12, 8), M.dark); s.position.set(0.13, 0.46, 0); s.rotation.z = -0.5; g.add(s);
  return g;
}

export function padlockMesh() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(boxGeo(0.1, 0.11, 0.04), M.lock); body.position.y = 0; g.add(body);
  const sh = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.009, 6, 12, Math.PI), M.chrome); sh.position.y = 0.06; g.add(sh);
  for (let i = 0; i < 4; i++) { const d = new THREE.Mesh(boxGeo(0.018, 0.03, 0.01), M.lockDial); d.position.set(-0.03 + i * 0.02, -0.01, 0.022); g.add(d); }
  return g;
}
