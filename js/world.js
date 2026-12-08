// Дом Учителя: 3 этажа (подвал+гараж, первый, второй), стены, лестницы, двери, мебель,
// тайники, укрытия, лампы, точки навигации.
import * as THREE from 'three';
import { Batch, boxGeo, mergeChildren } from './builder.js';
import { M, scratchTexture, alphabetTexture, matrixScratchTexture, plateTexture } from './materials.js';
import { addCollider, addFlat, addRamp, segClear, segHitsRect } from './physics.js';
import { LOCKS } from './data.js';
import * as P from './props.js';

export const FY = { B: -3.2, G: 0, U: 3.2 };
export const ROOM_H = 3.0;
const WT = 0.2;

export function floorOf(y) {
  if (y < -1.6) return 'B';
  if (y < 1.6) return 'G';
  return 'U';
}

const ROOMS = [
  { id: 'wake', name: 'Комната пробуждения', f: 'U', rects: [[0, 7, 7.5, 14]], floor: 'boardsFloor', ceil: 'ceiling' },
  { id: 'storage', name: 'Кладовка', f: 'U', rects: [[0, 0, 7.5, 7]], floor: 'boardsFloor', ceil: 'ceiling' },
  { id: 'uhall', name: 'Коридор 2 этажа', f: 'U', rects: [[7.5, 0, 12.5, 7], [8.9, 7, 12.5, 14], [7.5, 12, 8.9, 14], [7.5, 7, 7.7, 12]], floor: 'woodFloor', ceil: 'ceiling', ceilRects: [[7.5, 0, 12.5, 14]] },
  { id: 'tbed', name: 'Спальня Учителя', f: 'U', rects: [[12.5, 0, 20, 7]], floor: 'woodFloor', ceil: 'ceiling' },
  { id: 'bath', name: 'Ванная', f: 'U', rects: [[12.5, 7, 20, 14]], floor: 'checker', ceil: 'ceiling' },
  { id: 'living', name: 'Гостиная', f: 'G', rects: [[0, 0, 7.5, 8]], floor: 'woodFloor', ceil: 'ceiling' },
  { id: 'kitchen', name: 'Кухня', f: 'G', rects: [[0, 8, 7.5, 14]], floor: 'checker', ceil: 'ceiling' },
  {
    id: 'ghall', name: 'Прихожая', f: 'G',
    rects: [[7.5, 0, 11, 7], [8.9, 7, 11, 14], [7.5, 12, 8.9, 14], [11, 0, 12.5, 7], [11, 12, 12.5, 14]],
    floor: 'woodFloor', ceil: 'ceiling',
    ceilRects: [[7.5, 0, 12.5, 7], [8.9, 7, 12.5, 14], [7.5, 12, 8.9, 14], [7.5, 7, 7.7, 12]],
  },
  { id: 'study', name: 'Кабинет', f: 'G', rects: [[12.5, 0, 20, 7]], floor: 'woodFloor', ceil: 'ceiling' },
  { id: 'class', name: 'Класс', f: 'G', rects: [[12.5, 7, 20, 14]], floor: 'linoleum', ceil: 'ceiling' },
  { id: 'workshop', name: 'Мастерская', f: 'B', rects: [[0, 0, 7.5, 14]], floor: 'concrete', ceil: 'concrete' },
  { id: 'bcorr', name: 'Подвал', f: 'B', rects: [[7.5, 0, 12.5, 7], [7.5, 7, 11, 14]], floor: 'concrete', ceil: 'concrete' },
  { id: 'garage', name: 'Гараж', f: 'B', rects: [[12.5, 0, 20, 14]], floor: 'concrete', ceil: 'concrete' },
];

// [этаж, ось, фикс. координата, от, до, материал с «минус»-стороны, с «плюс»-стороны, проёмы]
const WALLS = [
  // ---- первый этаж ----
  ['G', 'x', 0, 0, 7.5, 'ext', 'wpBlue', []],
  ['G', 'x', 0, 7.5, 12.5, 'ext', 'wpGreen', [{ c: 10, w: 1.2, h: 2.3 }]],
  ['G', 'x', 0, 12.5, 20, 'ext', 'wpDark', []],
  ['G', 'x', 14, 0, 7.5, 'tiles', 'ext', []],
  ['G', 'x', 14, 7.5, 12.5, 'wpGreen', 'ext', []],
  ['G', 'x', 14, 12.5, 20, 'school', 'ext', []],
  ['G', 'z', 0, 0, 8, 'ext', 'wpBlue', []],
  ['G', 'z', 0, 8, 14, 'ext', 'tiles', []],
  ['G', 'z', 20, 0, 7, 'wpDark', 'ext', []],
  ['G', 'z', 20, 7, 14, 'school', 'ext', []],
  ['G', 'z', 7.5, 0, 8, 'wpBlue', 'wpGreen', [{ c: 3.6, w: 1.0 }]],
  ['G', 'z', 7.5, 8, 14, 'tiles', 'wpGreen', [{ c: 13.2, w: 1.0 }]],
  ['G', 'x', 8, 0, 7.5, 'wpBlue', 'tiles', [{ c: 3.75, w: 1.0 }]],
  ['G', 'z', 12.5, 0, 7, 'wpGreen', 'wpDark', [{ c: 3.6, w: 1.0 }]],
  ['G', 'z', 12.5, 7, 12.8, 'boards', 'school', []],
  ['G', 'z', 12.5, 12.8, 14, 'wpGreen', 'school', [{ c: 13.4, w: 1.0 }]],
  ['G', 'x', 7, 12.5, 20, 'wpDark', 'school', [{ c: 17.5, w: 1.0 }]],
  ['G', 'z', 11, 7, 12.8, 'wpGreen', 'boards', []],
  ['G', 'x', 7, 11, 12.5, 'wpGreen', 'boards', []],
  ['G', 'x', 12.8, 11, 12.5, 'boards', 'wpGreen', [{ c: 11.75, w: 1.0 }]],
  // ---- второй этаж ----
  ['U', 'x', 0, 0, 7.5, 'ext', 'plaster', []],
  ['U', 'x', 0, 7.5, 12.5, 'ext', 'wpGreen', []],
  ['U', 'x', 0, 12.5, 20, 'ext', 'wpDark', []],
  ['U', 'x', 14, 0, 7.5, 'wpWarm', 'ext', []],
  ['U', 'x', 14, 7.5, 12.5, 'wpGreen', 'ext', []],
  ['U', 'x', 14, 12.5, 20, 'tiles', 'ext', []],
  ['U', 'z', 0, 0, 7, 'ext', 'plaster', []],
  ['U', 'z', 0, 7, 14, 'ext', 'wpWarm', []],
  ['U', 'z', 20, 0, 7, 'wpDark', 'ext', []],
  ['U', 'z', 20, 7, 14, 'tiles', 'ext', []],
  ['U', 'z', 7.5, 0, 7, 'plaster', 'wpGreen', [{ c: 5.1, w: 1.0 }]],
  ['U', 'z', 7.5, 7, 14, 'wpWarm', 'wpGreen', [{ c: 13.0, w: 1.0 }]],
  ['U', 'x', 7, 0, 7.5, 'plaster', 'wpWarm', []],
  ['U', 'z', 12.5, 0, 7, 'wpGreen', 'wpDark', [{ c: 5.6, w: 1.0 }]],
  ['U', 'z', 12.5, 7, 14, 'wpGreen', 'tiles', [{ c: 8.6, w: 1.0 }]],
  ['U', 'x', 7, 12.5, 20, 'wpDark', 'tiles', []],
  // ---- подвал ----
  ['B', 'x', 0, 0, 7.5, 'ext', 'brick', []],
  ['B', 'x', 0, 7.5, 12.5, 'ext', 'concrete', []],
  ['B', 'x', 0, 12.5, 20, 'ext', 'concrete', []],
  ['B', 'x', 14, 0, 7.5, 'brick', 'ext', []],
  ['B', 'x', 14, 7.5, 12.5, 'concrete', 'ext', []],
  ['B', 'x', 14, 12.5, 20, 'concrete', 'ext', []],
  ['B', 'z', 0, 0, 14, 'ext', 'brick', []],
  ['B', 'z', 20, 0, 14, 'concrete', 'ext', [{ c: 7, w: 4, h: 2.6 }]],
  ['B', 'z', 7.5, 0, 14, 'brick', 'concrete', [{ c: 4.6, w: 1.0 }]],
  ['B', 'z', 12.5, 0, 7, 'concrete', 'concrete', [{ c: 2.6, w: 1.0 }]],
  ['B', 'z', 12.5, 7, 14, 'concrete', 'concrete', []],
  ['B', 'z', 11, 7, 14, 'concrete', 'concrete', []],
];

// Двери: ось стены, координата стены, центр проёма, ширина, в какую сторону открывается, где петли
const DOORS = [
  { id: 'wake', f: 'U', axis: 'z', fixed: 7.5, c: 13.0, w: 1.0, side: -1, hinge: -1, lock: 'code' },
  { id: 'storage', f: 'U', axis: 'z', fixed: 7.5, c: 5.1, w: 1.0, side: -1, hinge: -1 },
  { id: 'tbed', f: 'U', axis: 'z', fixed: 12.5, c: 5.6, w: 1.0, side: 1, hinge: -1 },
  { id: 'bath', f: 'U', axis: 'z', fixed: 12.5, c: 8.6, w: 1.0, side: 1, hinge: 1 },
  { id: 'front', f: 'G', axis: 'x', fixed: 0, c: 10, w: 1.2, h: 2.3, side: -1, hinge: -1, lock: 'front' },
  { id: 'living', f: 'G', axis: 'z', fixed: 7.5, c: 3.6, w: 1.0, side: -1, hinge: -1 },
  { id: 'kitchen', f: 'G', axis: 'z', fixed: 7.5, c: 13.2, w: 1.0, side: -1, hinge: 1 },
  { id: 'livkit', f: 'G', axis: 'x', fixed: 8, c: 3.75, w: 1.0, side: 1, hinge: -1 },
  { id: 'study', f: 'G', axis: 'z', fixed: 12.5, c: 3.6, w: 1.0, side: 1, hinge: -1 },
  { id: 'class', f: 'G', axis: 'z', fixed: 12.5, c: 13.4, w: 1.0, side: 1, hinge: 1 },
  { id: 'studyclass', f: 'G', axis: 'x', fixed: 7, c: 17.5, w: 1.0, side: 1, hinge: 1 },
  // открывается внутрь, к лестнице — чтобы распахнутая дверь не перегораживала прихожую
  { id: 'basement', f: 'G', axis: 'x', fixed: 12.8, c: 11.75, w: 1.0, side: -1, hinge: -1, lock: 'key:basement' },
  { id: 'workshop', f: 'B', axis: 'z', fixed: 7.5, c: 4.6, w: 1.0, side: -1, hinge: -1 },
  { id: 'garage', f: 'B', axis: 'z', fixed: 12.5, c: 2.6, w: 1.0, side: 1, hinge: -1 },
];

// Узлы навигации Учителя [id, x, z, этаж] (S — на лестнице, только ручные связи)
const NODES = [
  ['U_wake_c', 4.2, 9.6, 'U'], ['U_wake_d', 6.2, 13.0, 'U'], ['U_land', 8.3, 13.0, 'U'],
  ['U_hall_n', 10.7, 13.0, 'U'], ['U_hall_m', 10.7, 9.5, 'U'], ['U_hall_s2', 10.2, 5.6, 'U'], ['U_hall_s', 10.0, 2.4, 'U'],
  ['U_sto_d', 6.2, 5.1, 'U'], ['U_sto_c', 3.6, 3.4, 'U'],
  ['U_bed_d', 13.8, 5.6, 'U'], ['U_bed_c', 16.0, 4.6, 'U'],
  ['U_bath_d', 13.8, 8.6, 'U'], ['U_bath_c', 15.6, 10.8, 'U'], ['U_bath_out', 11.4, 8.6, 'U'], ['U_sto_out', 8.6, 5.1, 'U'],
  ['S_up', 8.3, 9.5, 'S'], ['S_bas', 11.75, 9.5, 'S'],
  ['G_stair', 8.3, 6.3, 'G'], ['G_front', 10.0, 1.3, 'G'], ['G_hall_s', 10.2, 3.6, 'G'], ['G_pass', 9.95, 9.5, 'G'],
  ['G_hall_n', 9.8, 13.2, 'G'], ['G_bas_out', 11.75, 13.4, 'G'], ['G_bas_in', 11.75, 12.35, 'G'],
  ['G_liv_d', 6.2, 3.6, 'G'], ['G_liv_c', 3.5, 5.0, 'G'], ['G_liv_k', 3.75, 6.9, 'G'],
  ['G_kit_k', 3.75, 9.3, 'G'], ['G_kit_c', 5.3, 11.0, 'G'], ['G_kit_d', 6.0, 13.2, 'G'],
  ['G_study_d', 13.8, 3.6, 'G'], ['G_study_c', 15.2, 4.6, 'G'], ['G_study_n', 17.5, 5.7, 'G'],
  ['G_class_s', 17.4, 8.4, 'G'], ['G_class_c', 17.4, 10.6, 'G'], ['G_class_n', 17.0, 13.0, 'G'], ['G_class_d', 13.8, 13.25, 'G'],
  ['B_stair', 11.75, 6.2, 'B'], ['B_corr_s', 10.0, 2.0, 'B'], ['B_corr_m', 9.4, 5.0, 'B'], ['B_corr_n', 9.3, 9.0, 'B'], ['B_corr_nn', 9.3, 12.6, 'B'],
  ['B_ws_d', 6.2, 4.6, 'B'], ['B_ws_c', 3.8, 6.0, 'B'], ['B_ws_n', 3.8, 10.4, 'B'], ['B_ws_out', 8.6, 4.6, 'B'],
  ['B_gar_d', 13.8, 2.6, 'B'], ['B_gar_out', 11.4, 2.6, 'B'], ['B_gar_s', 16.0, 3.0, 'B'], ['B_gar_se', 19.0, 4.2, 'B'], ['B_gar_n', 16.0, 11.0, 'B'],
  ['B_gar_ne', 19.0, 10.4, 'B'], ['B_gar_w', 13.4, 7.0, 'B'],
];
const MANUAL_EDGES = [['G_stair', 'S_up'], ['S_up', 'U_land'], ['G_bas_in', 'S_bas'], ['S_bas', 'B_stair']];
export const PATROL = ['U_hall_m', 'U_hall_s', 'U_sto_c', 'U_bed_c', 'U_bath_c', 'U_wake_c', 'G_front', 'G_pass', 'G_liv_c', 'G_kit_c', 'G_study_c', 'G_class_c', 'G_class_n', 'G_hall_n', 'B_corr_m', 'B_ws_c', 'B_ws_n', 'B_gar_s', 'B_gar_n'];

export class World {
  constructor(scene) {
    this.scene = scene;
    this.batch = new Batch();
    this.doors = {};
    this.containers = {};
    this.spots = {};
    this.hides = [];
    this.knocks = [];
    this.lamps = [];
    this.inter = [];
    this.nodes = {};
    this.edges = [];
    this.padlocks = {};
    this.rooms = ROOMS;
    this.special = {};
  }

  addContainer(c) {
    c.open = false; c.t = 0; c.kind = c.kind || 'drawer';
    this.containers[c.id] = c;
    this.inter.push({ kind: 'container', ref: c, pos: c.pos, r: 0.25, range: 2.0 });
    return c;
  }
  addSpot(s) { this.spots[s.id] = s; return s; }
  addHide(h) {
    h.f = h.f || floorOf(h.pos.y);
    this.hides.push(h);
    if (h.kind !== 'bed' || h.id !== 'h_wake') this.inter.push({ kind: 'hide', ref: h, pos: h.pos, r: h.kind === 'bed' ? 0.7 : 0.35, range: 2.2 });
    return h;
  }
  addKnock(k) {
    k.id = 'k' + this.knocks.length;
    k.state = 'stand';
    this.knocks.push(k);
    this.inter.push({ kind: 'knock', ref: k, pos: new THREE.Vector3(k.x, k.y + k.h / 2, k.z), r: Math.max(0.12, k.r), range: 2.0 });
    return k;
  }
  addLamp(l) { l.f = l.f || floorOf(l.y); this.lamps.push(l); return l; }

  build() {
    this.shell();
    this.stairs();
    this.makeDoors();
    this.furnish();
    this.writings();
    this.navGraph();
    this.staticMeshes = this.batch.flush(this.scene);
    return this;
  }

  // ---------------- стены, полы, потолки ----------------
  slab(mat, x1, z1, x2, z2, y0, t) {
    const g = boxGeo(x2 - x1, t, z2 - z1);
    const m = new THREE.Matrix4().makeTranslation((x1 + x2) / 2, y0 + t / 2, (z1 + z2) / 2);
    this.batch.add(g, mat, m);
  }
  wbox(mat, cx, y0, cz, w, h, d) {
    const g = boxGeo(w, h, d);
    const m = new THREE.Matrix4().makeTranslation(cx, y0 + h / 2, cz);
    this.batch.add(g, mat, m);
  }
  wall(f, axis, fixed, a, b, mNeg, mPos, openings) {
    const y0 = FY[f];
    const ops = openings.slice().sort((p, q) => p.c - q.c);
    const seg = (s, e, yb, yt) => {
      if (e - s < 0.005 || yt - yb < 0.005) return;
      const len = e - s, mid = (s + e) / 2, h = yt - yb;
      if (axis === 'x') {
        this.wbox(M[mNeg], mid, y0 + yb, fixed - WT / 4, len, h, WT / 2);
        this.wbox(M[mPos], mid, y0 + yb, fixed + WT / 4, len, h, WT / 2);
        if (yb < 2.1) addCollider(s, y0 + yb, fixed - WT / 2, e, y0 + yt, fixed + WT / 2, { sight: true });
      } else {
        this.wbox(M[mNeg], fixed - WT / 4, y0 + yb, mid, WT / 2, h, len);
        this.wbox(M[mPos], fixed + WT / 4, y0 + yb, mid, WT / 2, h, len);
        if (yb < 2.1) addCollider(fixed - WT / 2, y0 + yb, s, fixed + WT / 2, y0 + yt, e, { sight: true });
      }
    };
    let cur = a;
    for (const o of ops) {
      const s = o.c - o.w / 2, e = o.c + o.w / 2, top = (o.sill || 0) + (o.h || 2.2);
      seg(cur, s, 0, ROOM_H);
      seg(s, e, top, ROOM_H);
      if (o.sill) seg(s, e, 0, o.sill);
      // наличник
      const tm = M.woodDark;
      if (axis === 'x') {
        for (const side of [-1, 1]) {
          this.wbox(tm, s - 0.04, y0, fixed + side * 0.105, 0.08, top, 0.02);
          this.wbox(tm, e + 0.04, y0, fixed + side * 0.105, 0.08, top, 0.02);
          this.wbox(tm, (s + e) / 2, y0 + top, fixed + side * 0.105, e - s + 0.16, 0.08, 0.02);
        }
      } else {
        for (const side of [-1, 1]) {
          this.wbox(tm, fixed + side * 0.105, y0, s - 0.04, 0.02, top, 0.08);
          this.wbox(tm, fixed + side * 0.105, y0, e + 0.04, 0.02, top, 0.08);
          this.wbox(tm, fixed + side * 0.105, y0 + top, (s + e) / 2, 0.02, 0.08, e - s + 0.16);
        }
      }
      cur = e;
    }
    seg(cur, b, 0, ROOM_H);
  }

  shell() {
    for (const room of ROOMS) {
      const y = FY[room.f];
      for (const [x1, z1, x2, z2] of room.rects) {
        this.slab(M[room.floor], x1, z1, x2, z2, y - 0.1, 0.1);
        addFlat(x1, z1, x2, z2, y);
      }
      for (const [x1, z1, x2, z2] of room.ceilRects || room.rects) this.slab(M[room.ceil], x1, z1, x2, z2, y + ROOM_H, 0.1);
      // плинтус
    }
    // Под лестницей в подвал (закрытый объём) и над подвальной лестницей
    this.slab(M.ceiling, 11, 12, 12.5, 14, FY.G - 0.2, 0.1);
    for (const w of WALLS) this.wall(...w);
    // земля снаружи у парадной двери и пандус от ворот гаража
    this.slab(M.ext, 6, -8, 14, 0, -0.1, 0.1);
    addFlat(8.5, -3, 11.5, 0, 0);
    this.slab(M.concrete, 20, 4.8, 30, 9.2, FY.B - 0.1, 0.1);
    this.wbox(M.concrete, 25, FY.B, 4.7, 10, 3.2, 0.2);
    this.wbox(M.concrete, 25, FY.B, 9.3, 10, 3.2, 0.2);
  }

  stairs() {
    const n = 16, run = 5 / n, rise = 0.2;
    // Лестница наверх: x 7.7..8.9, z 7..12
    for (let i = 0; i < n; i++) {
      const z0 = 7 + i * run;
      this.wbox(M.woodDark, 8.3, 0, z0 + run / 2, 1.2, (i + 1) * rise, run);
      this.wbox(M.woodLight, 8.3, (i + 1) * rise - 0.02, z0 + run / 2 + 0.01, 1.2, 0.03, run + 0.02);
    }
    addRamp(7.7, 8.9, 7, 12, 0.1, 3.2);
    // боковина и задник лестницы на 1 этаже (под лестницей — глухой объём)
    addCollider(8.9, 0, 7.6, 9.05, 3.0, 12, { sight: true });
    addCollider(7.7, 0, 11.9, 8.9, 2.9, 12.0, { sight: true });
    // перила лестницы и ограждение проёма на 2 этаже
    this.handrail(8.97, 7.2, 12, 1.12, 4.1);
    for (let z = 7.05; z < 12; z += 0.45) this.wbox(M.woodDark, 8.97, FY.U, z, 0.04, 0.95, 0.04);
    this.wbox(M.woodDark, 8.97, FY.U + 0.92, 9.5, 0.07, 0.06, 5.0);
    for (let x = 7.6; x < 8.9; x += 0.45) this.wbox(M.woodDark, x, FY.U, 7.0, 0.04, 0.95, 0.04);
    this.wbox(M.woodDark, 8.25, FY.U + 0.92, 7.0, 1.5, 0.06, 0.07);
    addCollider(8.9, FY.U, 6.95, 9.05, FY.U + 1.0, 12, { sight: false });
    addCollider(7.5, FY.U, 6.95, 9.05, FY.U + 1.0, 7.05, { sight: false });
    // Лестница в подвал: x 11.1..12.4, z 12 → 7 вниз
    for (let i = 0; i < n - 1; i++) {
      const z1 = 12 - (i + 1) * run;
      const top = -(i + 1) * rise;
      this.wbox(M.concrete, 11.75, FY.B, z1 + run / 2, 1.3, top - FY.B, run);
      this.wbox(M.woodDark, 11.75, top - 0.02, z1 + run / 2, 1.3, 0.03, run);
    }
    addRamp(11.1, 12.4, 12, 7, 0, FY.B + 0.1);
  }

  handrail(x, z0, z1, y0, y1) {
    const len = Math.hypot(z1 - z0, y1 - y0);
    const g = boxGeo(0.06, 0.06, len);
    const m = new THREE.Mesh(g, M.woodDark);
    m.position.set(x, (y0 + y1) / 2, (z0 + z1) / 2);
    m.rotation.x = -Math.atan2(y1 - y0, z1 - z0);
    m.updateMatrix();
    this.batch.add(g, M.woodDark, m.matrix);
    for (let z = z0; z <= z1; z += 0.62) {
      const t = (z - z0) / (z1 - z0);
      const yy = 0.1 + (z - 7) / 5 * 3.1;
      this.wbox(M.woodDark, x, yy, z, 0.04, y0 + (y1 - y0) * t - yy, 0.04);
    }
  }

  makeDoors() {
    for (const d of DOORS) {
      const y0 = FY[d.f];
      const h = (d.h || 2.2) - 0.02;
      const w = d.w;
      // петля и направление полотна
      let hx, hz, dx, dz, nx, nz;
      if (d.axis === 'z') {
        hx = d.fixed; hz = d.c + d.hinge * w / 2; dx = 0; dz = -d.hinge; nx = d.side; nz = 0;
      } else {
        hz = d.fixed; hx = d.c + d.hinge * w / 2; dz = 0; dx = -d.hinge; nz = d.side; nx = 0;
      }
      const pivot = new THREE.Group();
      pivot.position.set(hx, y0, hz);
      const panelW = w - 0.03;
      const mat = d.id === 'front' ? M.woodDark : (d.f === 'B' ? M.rust : M.woodDark);
      const panel = new THREE.Mesh(boxGeo(panelW, h, 0.05), mat);
      panel.position.set(panelW / 2 + 0.015, h / 2, 0);
      pivot.add(panel);
      // филёнки и ручка
      const inset = new THREE.Mesh(boxGeo(panelW * 0.7, h * 0.35, 0.06), M.woodLight);
      inset.position.set(panelW / 2, h * 0.7, 0);
      pivot.add(inset);
      const inset2 = inset.clone(); inset2.position.y = h * 0.28; pivot.add(inset2);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), M.gold);
      knob.position.set(panelW - 0.08, 1.0, 0.05); pivot.add(knob);
      const knob2 = knob.clone(); knob2.position.z = -0.05; pivot.add(knob2);
      mergeChildren(pivot);
      const closedYaw = Math.atan2(-dz, dx);
      const openYaw = Math.atan2(-nz, nx);
      let delta = openYaw - closedYaw;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      pivot.rotation.y = closedYaw;
      this.scene.add(pivot);
      const thick = 0.12;
      const closedBox = rectFrom(hx, hz, hx + dx * w, hz + dz * w, thick);
      const openBox = rectFrom(hx + nx * 0.06, hz + nz * 0.06, hx + nx * w, hz + nz * w, thick);
      const col = addCollider(closedBox.minX, y0, closedBox.minZ, closedBox.maxX, y0 + h, closedBox.maxZ, { sight: true });
      const door = {
        id: d.id, f: d.f, y0, pivot, closedYaw, delta, open: false, t: 0, col, closedBox, openBox,
        lock: d.lock || null, locked: !!d.lock, w, h,
        center: new THREE.Vector3(d.axis === 'z' ? d.fixed : d.c, y0 + 1.1, d.axis === 'z' ? d.c : d.fixed),
        normal: { x: nx, z: nz },
      };
      col.door = door;
      this.doors[d.id] = door;
      this.inter.push({ kind: 'door', ref: door, pos: door.center, r: 0.55, range: 2.2 });
    }
  }

  // ---------------- мебель по комнатам ----------------
  furnish() {
    const U = FY.U, G = FY.G, B = FY.B;
    const W = this;

    // ===== Комната пробуждения =====
    P.bed(W, 1.3, U, 12.9, 2, { hide: 'h_wake', hideSide: -1, f: 'U', blanket: M.sheet });
    this.special.wakeBed = { pos: new THREE.Vector3(1.75, U + 0.6, 12.6), under: new THREE.Vector3(1.6, U + 0.02, 12.2) };
    this.inter.push({ kind: 'wakeBed', ref: null, pos: this.special.wakeBed.pos, r: 0.8, range: 2.4 });
    const ns = P.nightstand(W, 2.25, U, 13.65, 2, { id: 'c_wake_ns', f: 'U', room: 'wake' });
    this.addSpot({ id: 'wake_ns', f: 'U', room: 'wake', parent: ns.cont.group, local: new THREE.Vector3(0, 0.03, 0.02), container: ns.cont, big: false, fixed: true });
    P.chair(W, 0.6, U, 7.7, 1, { broken: true });
    P.boardedWindow(W, 0.1, U, 8.4, 1);
    P.lamp(W, 3.75, U + ROOM_H, 10.5, { drop: 0.75, flicker: true, power: 0.9, f: 'U' });
    P.knockable(W, 'bucket', 3.3, U, 12.1, { f: 'U' });
    P.knockable(W, 'bottle', 5.6, U, 12.6, { f: 'U', brown: true });
    // доски на полу, цепь у кровати
    this.wbox(M.metal, 0.9, U + 0.01, 11.6, 0.05, 0.02, 0.9);
    // кодовый замок на двери
    const wpl = P.padlockMesh();
    wpl.position.set(7.33, U + 1.05, 13.35);
    wpl.rotation.y = -Math.PI / 2;
    this.scene.add(wpl);
    this.wbox(M.chrome, 7.39, U + 1.0, 13.42, 0.02, 0.16, 0.12);
    this.padlocks.wake = { lock: 'wake', mesh: wpl, door: 'wake' };
    this.inter.push({ kind: 'padlock', ref: this.padlocks.wake, pos: new THREE.Vector3(7.33, U + 1.05, 13.35), r: 0.2, range: 2.0 });

    // ===== Кладовка =====
    P.metalShelf(W, 0.33, U, 2.6, 1, { spot: 'storage_shelf', f: 'U', room: 'storage' });
    P.crate(W, 2.7, U, 0.4, 0, { id: 'c_storage_box', spot: 'storage_box', f: 'U', room: 'storage', label: 'старый ящик' });
    P.boxPile(W, 4.9, U, 0.45, 0);
    P.boxPile(W, 0.5, U, 5.9, 1);
    this.wbox(M.mattress, 6.5, U, 0.3, 1.6, 1.9, 0.18);
    P.boardedWindow(W, 3.75, U, 0.1, 0);
    P.knockable(W, 'can', 5.6, U, 3.2, { f: 'U' });
    P.knockable(W, 'bottle', 3.4, U, 4.6, { f: 'U' });
    this.addSpot({ id: 'storage_floor', f: 'U', room: 'storage', parent: this.scene, local: new THREE.Vector3(4.2, U, 6.3), container: null, big: true });
    P.lamp(W, 3.75, U + ROOM_H, 3.5, { off: true });

    // ===== Коридор 2 этажа =====
    P.wardrobe(W, 12.09, U, 1.25, 3, { hide: 'h_uhall', f: 'U' });
    const t1 = P.table(W, 11.95, U, 11.4, 0, { w: 0.5, d: 0.5, h: 0.8, mat: M.woodDark });
    P.knockable(W, 'vase', 11.78, U + 0.8, 11.35, { f: 'U' });
    P.knockable(W, 'bottle', 9.5, U, 12.9, { f: 'U' });
    P.commode(W, 7.85, U, 2.4, 1, { id: 'c_uhall_commode', w: 1.0 });
    P.picture(W, 12.4, U, 3.4, 3, {});
    P.rug(W, 10.4, U, 4.0, 1.4, 5.0);
    P.lamp(W, 10.3, U + ROOM_H, 4.0, { drop: 0.5, f: 'U' });
    P.lamp(W, 10.6, U + ROOM_H, 11.0, { drop: 0.5, flicker: true, power: 0.7, f: 'U' });
    void t1;

    // ===== Спальня Учителя =====
    P.bed(W, 18.9, U, 3.5, 3, { double: true, w: 1.6, hide: 'h_tbed_bed', hideSide: 1, f: 'U' });
    P.nightstand(W, 19.6, U, 2.25, 3, { id: 'c_tbed_ns', spot: 'tbed_nightstand', f: 'U', room: 'tbed' });
    const dr = P.commode(W, 16.0, U, 0.35, 0, { id: 'c_tbed_dresser', spot: 'tbed_dresser', f: 'U', room: 'tbed', w: 1.2 });
    P.knockable(W, 'vase', 16.45, U + 0.85, 0.5, { f: 'U' });
    void dr;
    P.wardrobe(W, 14.2, U, 6.59, 2, { hide: 'h_tbed', f: 'U' });
    P.chair(W, 15.0, U, 1.2, 0);
    P.picture(W, 19.9, U, 3.5, 3, { w: 0.8, h: 0.6, y: 1.55 });
    P.boardedWindow(W, 18.0, U, 0.1, 0);
    P.rug(W, 16.5, U, 3.6, 2.6, 2.0);
    P.lamp(W, 16.2, U + ROOM_H, 3.5, { drop: 0.5, f: 'U', power: 0.8 });

    // ===== Ванная =====
    P.bathtub(W, 17.45, U, 13.52, 2);
    P.bathSink(W, 19.62, U, 10.0, 3, { id: 'c_bath_cab', spot: 'bath_cabinet', f: 'U', room: 'bath' });
    P.toilet(W, 19.6, U, 12.0, 3);
    P.knockable(W, 'bucket', 13.65, U, 7.75, { f: 'U' });
    P.knockable(W, 'bottle', 16.0, U, 11.4, { f: 'U' });
    P.lamp(W, 16.2, U + ROOM_H, 10.5, { drop: 0.4, flicker: true, power: 0.7, f: 'U' });

    // ===== Прихожая =====
    P.coatRack(W, 8.0, G, 0.6);
    P.wardrobe(W, 7.91, G, 1.9, 1, { hide: 'h_ghall', f: 'G' });
    P.commode(W, 12.16, G, 1.8, 3, { id: 'c_hall_commode', spot: 'hall_commode', f: 'G', room: 'ghall' });
    P.knockable(W, 'bucket', 9.0, G, 0.45, { f: 'G' });
    P.clock(W, 12.22, G, 5.6, 3);
    P.table(W, 11.3, G, 6.45, 0, { w: 0.5, d: 0.45, h: 0.8, mat: M.woodDark });
    P.knockable(W, 'vase', 11.1, G + 0.8, 6.42, { f: 'G' });
    P.knockable(W, 'bottle', 10.3, G, 13.55, { f: 'G', brown: true });
    P.picture(W, 7.6, G, 5.5, 1, {});
    P.rug(W, 10.0, G, 3.2, 1.6, 4.2);
    P.lamp(W, 10.0, G + ROOM_H, 3.4, { drop: 0.5, f: 'G' });
    P.lamp(W, 10.0, G + ROOM_H, 12.6, { drop: 0.5, flicker: true, power: 0.6, f: 'G' });
    // кодовые замки на парадной двери
    for (let i = 0; i < 3; i++) {
      const pl = P.padlockMesh();
      pl.position.set(10.42, G + 0.85 + i * 0.3, 0.09);
      pl.scale.setScalar(1.2);
      this.scene.add(pl);
      this.wbox(M.chrome, 10.62, G + 0.8 + i * 0.3, 0.11, 0.12, 0.1, 0.02);
      const id = 'front' + (i + 1);
      // табличка с номером
      const tagTex = plateTexture(['I', 'II', 'III'][i]);
      const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.08), new THREE.MeshLambertMaterial({ map: tagTex, emissive: 0x3a362c, emissiveMap: tagTex }));
      tag.position.set(10.2, G + 0.85 + i * 0.3, 0.105);
      this.scene.add(tag);
      this.padlocks[id] = { lock: id, mesh: pl, door: 'front', tag };
      this.inter.push({ kind: 'padlock', ref: this.padlocks[id], pos: new THREE.Vector3(10.42, G + 0.85 + i * 0.3, 0.09), r: 0.12, range: 2.0 });
    }

    // ===== Гостиная =====
    P.sofa(W, 0.55, G, 2.6, 1, { w: 2.2, spot: 'living_sofa', f: 'G', room: 'living' });
    P.table(W, 2.2, G, 3.0, 1, { w: 1.0, d: 0.6, h: 0.45, mat: M.woodDark });
    P.knockable(W, 'glasses', 2.45, G + 0.45, 3.35, { f: 'G' });
    P.knockable(W, 'bottle', 2.0, G + 0.45, 2.6, { f: 'G' });
    P.tvStand(W, 3.6, G, 0.33, 0, { id: 'c_living_tv', spot: 'living_tvstand', f: 'G', room: 'living' });
    P.armchair(W, 4.9, G, 2.2, 3);
    P.bookshelf(W, 1.3, G, 7.72, 2, { spot: 'living_bookshelf', gap: 2, f: 'G', room: 'living' });
    P.fireplace(W, 0.35, G, 6.0, 1);
    P.boardedWindow(W, 5.6, G, 0.1, 0);
    P.picture(W, 7.4, G, 6.2, 3, { w: 0.7, h: 0.5 });
    P.rug(W, 2.5, G, 3.0, 2.2, 3.0);
    P.knockable(W, 'bottle', 5.4, G, 5.6, { f: 'G' });
    P.lamp(W, 3.75, G + ROOM_H, 3.8, { drop: 0.6, f: 'G', power: 0.8 });

    // ===== Кухня =====
    P.counter(W, 2.65, G, 13.6, 2, { w: 3.6, sink: 0.8 });
    P.upperCabinet(W, 3.4, G, 13.725, 2, { id: 'c_kitchen_cab', spot: 'kitchen_cabinet', f: 'G', room: 'kitchen' });
    P.upperCabinet(W, 1.8, G, 13.725, 2, { id: 'c_kitchen_cab2' });
    P.stove(W, 4.75, G, 13.6, 2);
    P.fridge(W, 0.47, G, 13.57, 2, { id: 'c_fridge', spot: 'kitchen_fridge', f: 'G', room: 'kitchen' });
    const kt = P.table(W, 3.0, G, 10.6, 0, { w: 1.4, d: 0.9 });
    this.addSpot({ id: 'kitchen_table', f: 'G', room: 'kitchen', parent: this.scene, local: kt.top(-0.3, 0.1), container: null, big: false });
    P.chair(W, 3.0, G, 9.75, 0);
    P.chair(W, 3.0, G, 11.45, 2);
    P.knockable(W, 'plates', 4.05, G + 0.9, 13.4, { f: 'G' });
    P.knockable(W, 'pot', 6.3, G, 12.0, { f: 'G' });
    P.boardedWindow(W, 0.1, G, 11.0, 1);
    this.addSpot({ id: 'kitchen_pantry', f: 'G', room: 'kitchen', parent: this.scene, local: new THREE.Vector3(6.9, G, 8.6), container: null, big: true });
    P.lamp(W, 3.6, G + ROOM_H, 11.0, { drop: 0.6, f: 'G', power: 0.8 });

    // ===== Кабинет =====
    P.desk(W, 16.8, G, 1.6, 0, { id: 'c_desk', spot: 'study_desk', locked: 'key:desk', f: 'G', room: 'study' });
    P.chair(W, 16.6, G, 0.7, 0);
    P.bookshelf(W, 19.72, G, 4.2, 3, { w: 1.4, spot: 'study_bookshelf', gap: 1, f: 'G', room: 'study' });
    P.bookshelf(W, 19.72, G, 2.2, 3, { w: 1.4 });
    P.armchair(W, 14.0, G, 1.2, 0);
    P.table(W, 13.3, G, 6.35, 0, { w: 0.5, d: 0.45, h: 0.8, mat: M.woodDark });
    P.knockable(W, 'vase', 13.5, G + 0.8, 6.3, { f: 'G' });
    P.boardedWindow(W, 14.5, G, 0.1, 0);
    P.picture(W, 12.6, G, 5.6, 1, { w: 0.6, h: 0.8 });
    P.rug(W, 16.5, G, 3.6, 3.0, 2.4);
    P.lamp(W, 16.2, G + ROOM_H, 3.4, { drop: 0.6, f: 'G', power: 0.9 });

    // ===== Класс =====
    P.chalkboard(W, 19.88, G, 10.5, 3);
    const tt = P.table(W, 18.6, G, 10.5, 3, { w: 1.2, d: 0.7 });
    this.addSpot({ id: 'class_table', f: 'G', room: 'class', parent: this.scene, local: tt.top(0.3, 0.0), container: null, big: false });
    P.chair(W, 19.3, G, 10.3, 3);
    for (const cx of [14.4, 16.4]) for (const cz of [8.4, 10.2, 12.0]) P.schoolDesk(W, cx, G, cz, 3);
    P.knockable(W, 'flask', 18.35, G + 0.76, 11.0, { f: 'G' });
    // журнал (лор)
    const jr = new THREE.Mesh(boxGeo(0.24, 0.03, 0.32), M.red);
    jr.position.set(18.7, G + 0.775, 10.0);
    jr.rotation.y = 0.2;
    this.scene.add(jr);
    this.inter.push({ kind: 'lore', ref: 'journal', pos: new THREE.Vector3(18.7, G + 0.8, 10.0), r: 0.2, range: 2.0 });
    P.boardedWindow(W, 16.2, G, 13.9, 2);
    P.lamp(W, 16.2, G + ROOM_H, 9.4, { tube: true, flicker: true, color: 0xcfe6ff, power: 0.8, f: 'G' });
    P.lamp(W, 16.2, G + ROOM_H, 12.3, { tube: true, off: true });

    // ===== Мастерская (подвал) =====
    P.boiler(W, 1.2, B, 12.5);
    P.workbench(W, 0.45, B, 6.5, 1, { w: 2.2 });
    P.toolbox(W, 1.2, B, 3.2, 0, { id: 'c_toolbox', spot: 'workshop_toolbox', f: 'B', room: 'workshop' });
    P.metalShelf(W, 3.5, B, 0.33, 0, { w: 1.6, spot: 'workshop_shelf', f: 'B', room: 'workshop' });
    P.barrel(W, 5.8, B, 13.3);
    P.barrel(W, 6.6, B, 12.7);
    this.addSpot({ id: 'workshop_floor', f: 'B', room: 'workshop', parent: this.scene, local: new THREE.Vector3(5.5, B, 8.5), container: null, big: true });
    P.knockable(W, 'can', 3.0, B, 4.2, { f: 'B' });
    P.knockable(W, 'can', 4.5, B, 6.1, { f: 'B' });
    P.knockable(W, 'bottle', 2.4, B, 9.5, { f: 'B', brown: true });
    P.lamp(W, 3.75, B + ROOM_H, 6.5, { drop: 0.4, flicker: true, power: 0.8, f: 'B' });
    for (const z of [2, 12]) this.wbox(M.rust, 3.75, B + 2.7, z, 7.3, 0.12, 0.12);

    // ===== Коридор подвала =====
    P.locker(W, 7.88, B, 10.5, 1, { hide: 'h_bcorr', f: 'B' });
    P.boxPile(W, 8.3, B, 13.2, 0);
    P.knockable(W, 'bucket', 10.6, B, 6.25, { f: 'B' });
    P.lamp(W, 9.8, B + ROOM_H, 3.5, { drop: 0.4, f: 'B', power: 0.7 });

    // ===== Гараж =====
    this.car = P.car(W, 16.4, B, 7.0);
    this.inter.push({ kind: 'car', ref: this.car, pos: this.car.doorPos, r: 0.5, range: 2.2 });
    this.inter.push({ kind: 'fuel', ref: this.car, pos: this.car.fuelPos, r: 0.25, range: 1.8 });
    // ворота
    const gate = new THREE.Group();
    gate.position.set(19.95, B, 7);
    const gp = new THREE.Mesh(boxGeo(0.08, 2.6, 4.0), M.garageDoor);
    gp.position.y = 1.3;
    gate.add(gp);
    this.scene.add(gate);
    for (const z of [4.95, 9.05]) this.wbox(M.rust, 19.85, B, z, 0.1, 2.7, 0.1);
    const gateCol = addCollider(19.85, B, 5, 20.05, B + 2.6, 9, { sight: true });
    this.gate = { group: gate, col: gateCol, open: false, t: 0 };
    // пульт ворот
    this.wbox(M.dark, 19.85, B + 1.1, 10.2, 0.08, 0.32, 0.22);
    const led = new THREE.Mesh(boxGeo(0.02, 0.03, 0.03), M.panelLedRed);
    led.position.set(19.8, B + 1.35, 10.2);
    this.scene.add(led);
    this.gate.led = led;
    this.inter.push({ kind: 'panel', ref: 'gate', pos: new THREE.Vector3(19.8, B + 1.25, 10.2), r: 0.22, range: 2.0 });
    P.workbench(W, 16.0, B, 0.45, 0, { w: 2.0, spot: 'garage_bench', f: 'B', room: 'garage' });
    P.tires(W, 13.3, B, 12.9);
    P.tires(W, 14.3, B, 13.2);
    P.metalShelf(W, 16.6, B, 13.67, 2, { w: 1.6 });
    this.addSpot({ id: 'garage_corner', f: 'B', room: 'garage', parent: this.scene, local: new THREE.Vector3(19.2, B, 13.1), container: null, big: true });
    P.knockable(W, 'can', 13.6, B, 4.3, { f: 'B' });
    P.knockable(W, 'bucket', 18.6, B, 3.0, { f: 'B' });
    P.lamp(W, 16.4, B + ROOM_H, 4.0, { tube: true, color: 0xd8f0ff, power: 0.9, f: 'B' });
    P.lamp(W, 16.4, B + ROOM_H, 10.5, { tube: true, flicker: true, color: 0xd8f0ff, power: 0.8, f: 'B' });
    // масляное пятно
    this.wbox(M.black, 16.6, B + 0.002, 7.2, 1.2, 0.005, 0.8);
  }

  // ---------------- надписи на стенах (комната пробуждения) ----------------
  decal(tex, x, y, z, w, h, facing) {
    const mat = new THREE.MeshLambertMaterial({ map: tex, transparent: true, emissive: 0x2a2824, emissiveMap: tex, depthWrite: false });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z);
    m.rotation.y = { px: Math.PI / 2, nx: -Math.PI / 2, pz: 0, nz: Math.PI }[facing];
    m.renderOrder = 1;
    this.scene.add(m);
    return m;
  }
  writings() {
    const U = FY.U;
    const H = (id, pos, r) => this.inter.push({ kind: 'hint', ref: id, pos, r, range: 2.6 });
    // правило шифра — у окна на западной стене
    this.decal(scratchTexture([
      { t: 'ОН ВСЁ ШИФРУЕТ', size: 40 },
      { t: 'ШИФР = СЛОВО · K', size: 40 },
      { t: 'A=1 … Z=26, по строкам', size: 32 },
      { t: 'СЛОВО = ШИФР · K⁻¹', size: 40, color: '235,150,140' },
      { t: 'умножай СПРАВА!', size: 34 },
    ], { w: 512, h: 300 }), 0.115, U + 1.75, 10.6, 1.6, 0.94, 'px');
    H('rule', new THREE.Vector3(0.12, U + 1.75, 10.6), 0.8);
    // алфавит — южная стена
    this.decal(alphabetTexture(), 3.0, U + 1.55, 7.115, 1.5, 1.5, 'pz');
    H('alpha', new THREE.Vector3(3.0, U + 1.55, 7.12), 0.75);
    // шифр двери — восточная стена
    this.decal(matrixScratchTexture('КОД ДВЕРИ?', LOCKS.wake.cipher), 7.385, U + 1.65, 9.6, 1.3, 0.81, 'nx');
    H('door', new THREE.Vector3(7.38, U + 1.65, 9.6), 0.65);
    // выходы — у двери
    this.decal(scratchTexture([
      { t: 'ДВЕРЬ ВНИЗУ — 3 ЗАМКА', size: 34 },
      { t: 'I · II · III', size: 34 },
      { t: 'В ПОДВАЛЕ МАШИНА', size: 34 },
      { t: 'ИЩИ КЛЮЧИ И ЛИСТКИ', size: 30 },
    ], { w: 512, h: 220 }), 7.385, U + 1.6, 11.55, 1.25, 0.54, 'nx');
    H('exits', new THREE.Vector3(7.38, U + 1.6, 11.55), 0.62);
    // «он слышит всё» — над кроватью
    this.decal(scratchTexture([
      { t: 'ОН СЛЫШИТ ВСЁ', size: 46, color: '230,140,130' },
      { t: 'не урони ничего', size: 34 },
    ], { w: 512, h: 150 }), 1.3, U + 1.95, 13.885, 1.4, 0.41, 'nz');
    H('hear', new THREE.Vector3(1.3, U + 1.95, 13.88), 0.7);
    // «к доске» — северная стена справа
    this.decal(scratchTexture([
      { t: 'ПОЙМАЕТ — «К ДОСКЕ!»', size: 46, color: '235,150,140' },
    ], { w: 512, h: 76, pad: 10 }), 4.6, U + 1.7, 13.885, 1.6, 0.24, 'nz');
    H('det', new THREE.Vector3(4.6, U + 1.7, 13.88), 0.75);
    // счёт дней
    this.decal(scratchTexture([{ t: 'IIII IIII IIII IIII III', size: 40 }], { w: 512, h: 80 }), 0.115, U + 1.2, 12.3, 1.0, 0.16, 'px');
  }

  // ---------------- граф навигации ----------------
  navGraph() {
    for (const [id, x, z, f] of NODES) {
      const y = f === 'S' ? null : FY[f];
      this.nodes[id] = { id, x, z, f, y, edges: [] };
    }
    this.nodes.S_up.y = 0.1 + (9.5 - 7) / 5 * 3.1;
    this.nodes.S_bas.y = (9.5 - 7) / 5 * (0 - (FY.B + 0.1)) + FY.B + 0.1;
    const list = Object.values(this.nodes);
    const doorList = Object.values(this.doors);
    const link = (a, b) => {
      const f = a.f === 'S' ? b.f : a.f;
      const doorsCrossed = doorList.filter((d) => d.f === f && segHitsRect(a.x, a.z, b.x, b.z, d.closedBox, 0.05));
      // двери, чьё распахнутое полотно встаёт поперёк этого ребра
      const panels = doorList.filter((d) => d.f === f && segHitsRect(a.x, a.z, b.x, b.z, d.openBox, 0.3));
      const len = Math.hypot(a.x - b.x, a.z - b.z) + Math.abs(a.y - b.y);
      const e = { a: a.id, b: b.id, len, doors: doorsCrossed, panels };
      a.edges.push(e);
      b.edges.push({ ...e, a: b.id, b: a.id });
      this.edges.push(e);
    };
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        if (a.f === 'S' || b.f === 'S' || a.f !== b.f) continue;
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        if (d > 9.5) continue;
        const y0 = FY[a.f] + 0.15, y1 = FY[a.f] + 1.8;
        if (!segClear(a.x, a.z, b.x, b.z, y0, y1, 0.32, { ignoreAllDoors: true })) continue;
        link(a, b);
      }
    }
    for (const [a, b] of MANUAL_EDGES) link(this.nodes[a], this.nodes[b]);
  }
}

function rectFrom(x1, z1, x2, z2, thick) {
  const minX = Math.min(x1, x2), maxX = Math.max(x1, x2), minZ = Math.min(z1, z2), maxZ = Math.max(z1, z2);
  if (maxX - minX < thick) return { minX: (minX + maxX) / 2 - thick / 2, maxX: (minX + maxX) / 2 + thick / 2, minZ, maxZ };
  return { minX, maxX, minZ: (minZ + maxZ) / 2 - thick / 2, maxZ: (minZ + maxZ) / 2 + thick / 2 };
}
