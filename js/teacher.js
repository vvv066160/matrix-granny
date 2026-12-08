// Учитель: модель из примитивов + ИИ (патруль, слух, зрение, погоня, поиск, оглушение).
import * as THREE from 'three';
import { boxGeo } from './builder.js';
import { M } from './materials.js';
import { moveAgent, segClear, colliders, groundAt, segHitsRect } from './physics.js';
import { FY, floorOf, PATROL } from './world.js';
import { angleDiff, rand, pick } from './util.js';

const FLOOR_I = { B: 0, G: 1, U: 2 };

function circleHits(cx, cz, r, c) {
  if (cx + r <= c.minX || cx - r >= c.maxX || cz + r <= c.minZ || cz - r >= c.maxZ) return false;
  const px = cx < c.minX ? c.minX : cx > c.maxX ? c.maxX : cx;
  const pz = cz < c.minZ ? c.minZ : cz > c.maxZ ? c.maxZ : cz;
  const dx = cx - px, dz = cz - pz;
  return dx * dx + dz * dz < r * r;
}

class MinHeap {
  constructor() { this.k = []; this.f = []; }
  get size() { return this.k.length; }
  push(key, pr) {
    const k = this.k, f = this.f;
    let i = k.length;
    k.push(key); f.push(pr);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (f[p] <= f[i]) break;
      [k[p], k[i]] = [k[i], k[p]]; [f[p], f[i]] = [f[i], f[p]];
      i = p;
    }
  }
  pop() {
    const k = this.k, f = this.f;
    const top = k[0];
    const lk = k.pop(), lf = f.pop();
    if (k.length) {
      k[0] = lk; f[0] = lf;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < k.length && f[l] < f[m]) m = l;
        if (r < k.length && f[r] < f[m]) m = r;
        if (m === i) break;
        [k[m], k[i]] = [k[i], k[m]]; [f[m], f[i]] = [f[i], f[m]];
        i = m;
      }
    }
    return top;
  }
}

export const DIFF = {
  normal: { walk: 1.45, search: 2.5, chase: 3.35, hearing: 1.0, vision: 1.0, notebookPause: true, label: 'Нормально' },
  nightmare: { walk: 1.75, search: 2.9, chase: 3.85, hearing: 1.35, vision: 1.25, notebookPause: false, label: 'Кошмар' },
};

function buildModel() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const legGeo = boxGeo(0.15, 0.98, 0.17); legGeo.translate(0, -0.49, 0);
  const shoeGeo = boxGeo(0.16, 0.08, 0.3); shoeGeo.translate(0, -0.94, 0.06);
  const mkLeg = (x) => {
    const g = new THREE.Group(); g.position.set(x, 0.98, 0);
    g.add(new THREE.Mesh(legGeo, M.suitDark));
    g.add(new THREE.Mesh(shoeGeo, M.black));
    body.add(g); return g;
  };
  const legL = mkLeg(-0.11), legR = mkLeg(0.11);
  const torso = new THREE.Mesh(boxGeo(0.46, 0.74, 0.26), M.suit);
  torso.position.y = 1.34; body.add(torso);
  const shirt = new THREE.Mesh(boxGeo(0.13, 0.32, 0.01), M.shirt); shirt.position.set(0, 1.55, 0.131); body.add(shirt);
  const tie = new THREE.Mesh(boxGeo(0.05, 0.36, 0.012), M.tie); tie.position.set(0, 1.47, 0.138); body.add(tie);
  const armGeo = boxGeo(0.11, 0.8, 0.12); armGeo.translate(0, -0.4, 0);
  const handGeo = new THREE.SphereGeometry(0.06, 8, 6); handGeo.scale(1, 1.3, 0.8); handGeo.translate(0, -0.85, 0);
  const mkArm = (x) => {
    const g = new THREE.Group(); g.position.set(x, 1.67, 0);
    g.add(new THREE.Mesh(armGeo, M.suit));
    g.add(new THREE.Mesh(handGeo, M.skin));
    body.add(g); return g;
  };
  const armL = mkArm(-0.3), armR = mkArm(0.3);
  // указка в правой руке
  const ptr = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.95, 6), M.pointer);
  ptr.position.set(0, -0.86, 0.35); ptr.rotation.x = Math.PI / 2 - 0.25;
  armR.add(ptr);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.14, 8), M.skin);
  neck.position.y = 1.77; body.add(neck);
  const head = new THREE.Group(); head.position.y = 1.93; body.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), M.hair);
  skull.scale.set(0.95, 1.15, 1.0); head.add(skull);
  const maskGeo = new THREE.SphereGeometry(0.138, 20, 14, Math.PI / 2 - 1.1, 2.2, 0.35, 2.2);
  const mask = new THREE.Mesh(maskGeo, M.mask);
  mask.scale.set(0.95, 1.15, 1.0); head.add(mask);
  const eyeGeo = new THREE.SphereGeometry(0.011, 6, 4);
  for (const ex of [-0.04, 0.04]) {
    const e = new THREE.Mesh(eyeGeo, M.eyeGlow); e.position.set(ex, 0.044, 0.118); head.add(e);
  }
  return { root, body, legL, legR, armL, armR, head };
}

export class Teacher {
  constructor(scene, world) {
    this.W = world;
    this.m = buildModel();
    scene.add(this.m.root);
    this.x = 16; this.y = 0; this.z = 4.6; this.heading = 0;
    this.r = 0.34;
    this.state = 'patrol';
    this.path = [];
    this.goal = null;
    this.waitT = 0;
    this.searchT = 0;
    this.stunT = 0;
    this.canSee = false;
    this.seenT = 0;
    this.lostT = 0;
    this.lastSeen = null;
    this.sightTimer = 0;
    this.repathT = 0;
    this.lookT = 0;
    this.phase = 0;
    this.stepDist = 0;
    this.progT = 0;
    this.stuck = 0;
    this.side = null;
    this.lastPos = { x: this.x, z: this.z };
    this.sawHide = null;
    this.lastPatrol = null;
    this.senseCD = 20;
    this.sensing = false;
    this.speed = 0;
    this.diff = DIFF.normal;
    this.anim = { t: 0, kneel: 0, reach: 0 };
    this.frozen = false;
    this.graceT = 0;
    this.humT = rand(12, 25);
  }

  get floor() { return floorOf(this.y + 0.1); }

  setPos(x, y, z, heading = 0) {
    this.x = x; this.y = y; this.z = z; this.heading = heading;
    this.path = []; this.goal = null;
    this.lastPos = { x, z };
    this.stuck = 0; this.side = null; this.sensing = false;
    this.syncModel();
  }

  // ---------------- навигация ----------------
  // Узлы графа, до которых из точки можно дойти по прямой (закрытые незапертые двери он открывает сам,
  // распахнутые двери и запертые — препятствия).
  linkNodes(x, y, z) {
    const out = [];
    let best = null, bd = Infinity;
    for (const n of Object.values(this.W.nodes)) {
      const dy = Math.abs(n.y - y);
      if (dy > 1.3) continue;
      const d = Math.hypot(n.x - x, n.z - z);
      if (d + dy < bd) { bd = d + dy; best = n; }
      if (d > 11) continue;
      const yb = Math.min(n.y, y) + 0.15, yt = Math.max(n.y, y) + 1.7;
      if (!segClear(x, z, n.x, n.z, yb, yt, 0.22, { passClosedDoors: true })) continue;
      out.push({ n, d: d + dy });
    }
    if (!out.length && best) out.push({ n: best, d: bd + 6 });
    return out;
  }

  edgeOK(e) {
    for (const d of e.doors) if (d.locked) return false;
    for (const d of e.panels) if (d.t >= 0.5) return false; // распахнутая дверь перегородила проход
    return true;
  }

  // Обход мебели и косяков рядом с целью: A* по сетке 25 см в окне вокруг старта и цели (на одном этаже)
  gridPath(sx, sy, sz, tx, tz) {
    const cs = 0.25, r = this.r + 0.03, pad = 2.5;
    const minX = Math.max(-1, Math.min(sx, tx) - pad), maxX = Math.min(31, Math.max(sx, tx) + pad);
    const minZ = Math.max(-9, Math.min(sz, tz) - pad), maxZ = Math.min(15, Math.max(sz, tz) + pad);
    const W = Math.ceil((maxX - minX) / cs), H = Math.ceil((maxZ - minZ) / cs);
    if (W < 1 || H < 1 || W * H > 9000) return null;
    const y0 = sy + 0.15, y1 = sy + 1.8;
    const cols = [];
    for (const c of colliders) {
      if (c.off || y1 <= c.minY || y0 >= c.maxY) continue;
      if (c.maxX < minX - r || c.minX > maxX + r || c.maxZ < minZ - r || c.minZ > maxZ + r) continue;
      if (c.door && !c.door.locked && c.door.t < 0.5) continue; // закрытую дверь откроет
      cols.push(c);
    }
    const free = new Uint8Array(W * H);
    for (let j = 0; j < H; j++) {
      const cz = minZ + (j + 0.5) * cs;
      for (let i = 0; i < W; i++) {
        const cx = minX + (i + 0.5) * cs;
        const gy = groundAt(cx, cz, sy + 0.3);
        if (gy === -Infinity || Math.abs(gy - sy) > 0.3) continue;
        let ok = true;
        for (let k = 0; k < cols.length; k++) if (circleHits(cx, cz, r, cols[k])) { ok = false; break; }
        if (ok) free[j * W + i] = 1;
      }
    }
    const nearestFree = (x, z, maxCells) => {
      const i0 = Math.floor((x - minX) / cs), j0 = Math.floor((z - minZ) / cs);
      let best = -1, bd = Infinity;
      for (let dj = -maxCells; dj <= maxCells; dj++) {
        for (let di = -maxCells; di <= maxCells; di++) {
          const i = i0 + di, j = j0 + dj;
          if (i < 0 || j < 0 || i >= W || j >= H || !free[j * W + i]) continue;
          const d = di * di + dj * dj;
          if (d < bd) { bd = d; best = j * W + i; }
        }
      }
      return best;
    };
    const s = nearestFree(sx, sz, 3), t = nearestFree(tx, tz, 5);
    if (s < 0 || t < 0) return null;
    const g = new Float32Array(W * H).fill(Infinity);
    const from = new Int32Array(W * H).fill(-1);
    const closed = new Uint8Array(W * H);
    const ti = t % W, tj = (t / W) | 0;
    const hh = (k) => { const di = Math.abs((k % W) - ti), dj = Math.abs(((k / W) | 0) - tj); return Math.max(di, dj) + 0.414 * Math.min(di, dj); };
    const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
    const heap = new MinHeap();
    g[s] = 0; heap.push(s, hh(s));
    let found = false, iter = 0;
    while (heap.size && iter++ < 25000) {
      const k = heap.pop();
      if (closed[k]) continue;
      if (k === t) { found = true; break; }
      closed[k] = 1;
      const i = k % W, j = (k / W) | 0;
      for (const [di, dj, c] of NB) {
        const ni = i + di, nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
        const nk = nj * W + ni;
        if (!free[nk] || closed[nk]) continue;
        if (di && dj && (!free[j * W + ni] || !free[nj * W + i])) continue; // не срезаем углы
        const ng = g[k] + c;
        if (ng < g[nk]) { g[nk] = ng; from[nk] = k; heap.push(nk, ng + hh(nk)); }
      }
    }
    if (!found) return null;
    const cells = [];
    for (let k = t; k !== -1; k = from[k]) cells.unshift(k);
    const pts = cells.map((k) => ({ x: minX + ((k % W) + 0.5) * cs, z: minZ + (((k / W) | 0) + 0.5) * cs, y: sy }));
    const ci = Math.floor((tx - minX) / cs), cj = Math.floor((tz - minZ) / cs);
    if (cj * W + ci === t) pts[pts.length - 1] = { x: tx, z: tz, y: sy };
    // вытягиваем ломаную в несколько прямых отрезков
    const clear = (a, b) => { for (const c of cols) if (segHitsRect(a.x, a.z, b.x, b.z, c, r - 0.06)) return false; return true; };
    const out = [];
    let cur = { x: sx, z: sz };
    let i = 0;
    while (i < pts.length) {
      let j = pts.length - 1;
      while (j > i && !clear(cur, pts[j])) j--;
      out.push(pts[j]);
      cur = pts[j];
      i = j + 1;
    }
    out[out.length - 1].final = true;
    out[out.length - 1].gridTried = true;
    return out;
  }

  // Путь: напрямую → по сетке (тот же этаж, рядом) → по графу узлов (A* от всех видимых узлов ко всем узлам у цели)
  plan(sx, sy, sz, tx, ty, tz) {
    const sameLevel = Math.abs(sy - ty) < 0.4;
    if (sameLevel && segClear(sx, sz, tx, tz, sy + 0.15, sy + 1.8, 0.24, { passClosedDoors: true })) {
      return [{ x: tx, z: tz, y: ty, final: true }];
    }
    if (sameLevel && Math.hypot(tx - sx, tz - sz) < 12) {
      const gp = this.gridPath(sx, sy, sz, tx, tz);
      if (gp) return gp;
    }
    const N = this.W.nodes;
    const starts = this.linkNodes(sx, sy, sz);
    const goals = new Map();
    for (const o of this.linkNodes(tx, ty, tz)) goals.set(o.n.id, o.d);
    if (!starts.length || !goals.size) return null;
    const hT = (n) => Math.hypot(n.x - tx, n.z - tz) + Math.abs(n.y - ty);
    const g = {}, from = {}, open = new Set();
    for (const { n, d } of starts) if (g[n.id] === undefined || d < g[n.id]) { g[n.id] = d; open.add(n.id); }
    let best = Infinity, end = null;
    while (open.size) {
      let cur = null, cf = Infinity;
      for (const id of open) { const f = g[id] + hT(N[id]); if (f < cf) { cf = f; cur = id; } }
      if (cf >= best) break;
      open.delete(cur);
      if (goals.has(cur)) {
        const tot = g[cur] + goals.get(cur);
        if (tot < best) { best = tot; end = cur; }
      }
      for (const e of N[cur].edges) {
        if (!this.edgeOK(e)) continue;
        const ng = g[cur] + e.len + (e.doors.length ? 0.4 : 0);
        if (g[e.b] === undefined || ng < g[e.b] - 1e-6) { g[e.b] = ng; from[e.b] = cur; open.add(e.b); }
      }
    }
    if (end === null) return null;
    const nodes = [];
    for (let c = end; c !== undefined; c = from[c]) nodes.unshift(N[c]);
    const path = nodes.map((n) => ({ x: n.x, z: n.z, y: n.y }));
    path.push({ x: tx, z: tz, y: ty, final: true });
    return path;
  }

  goTo(tx, ty, tz) {
    const p = this.plan(this.x, this.y, this.z, tx, ty, tz);
    this.goal = { x: tx, y: ty, z: tz };
    if (!p) { this.path = []; return false; }
    this.path = p;
    while (this.path.length > 1 && this.direct(this.path[1])) this.path.shift();
    this.stuck = 0;
    return true;
  }
  direct(p) {
    if (Math.abs((p.y ?? this.y) - this.y) > 0.6) return false;
    return segClear(this.x, this.z, p.x, p.z, this.y + 0.15, this.y + 1.8, 0.22, { passClosedDoors: true });
  }
  reachable(tx, ty, tz) { return !!this.plan(this.x, this.y, this.z, tx, ty, tz); }

  // шаг к точке; true — дошли
  stepTo(p, speed, dt, arrive = 0.3) {
    const dx = p.x - this.x, dz = p.z - this.z;
    const d = Math.hypot(dx, dz);
    if (d < arrive) { this.speed = 0; return true; }
    const step = Math.min(d, speed * dt);
    const st = { x: this.x, y: this.y, z: this.z };
    moveAgent(st, (dx / d) * step, (dz / d) * step, this.r, 1.9);
    const moved = Math.hypot(st.x - this.x, st.z - this.z);
    this.x = st.x; this.y = st.y; this.z = st.z;
    this.speed = moved / Math.max(dt, 1e-4);
    if (d > 0.05) this.heading += angleDiff(this.heading, Math.atan2(dx, dz)) * Math.min(1, dt * 8);
    return false;
  }

  followPath(speed, dt) {
    if (!this.path.length) return true;
    // срезаем углы: если следующий узел уже виден напрямую — идём к нему
    this.lookT -= dt;
    if (this.lookT <= 0) {
      this.lookT = 0.25;
      while (this.path.length > 1 && this.direct(this.path[1])) this.path.shift();
    }
    let p = this.path[0];
    // последний отрезок упирается в мебель — достраиваем обход по сетке
    if (p.final && !p.gridTried && Math.abs((p.y ?? this.y) - this.y) < 0.4 && Math.hypot(p.x - this.x, p.z - this.z) < 12 && !this.direct(p)) {
      p.gridTried = true;
      const gp = this.gridPath(this.x, this.y, this.z, p.x, p.z);
      if (gp) { this.path = gp; p = gp[0]; }
    }
    if (this.stepTo(p, speed, dt, p.final ? 0.35 : 0.45)) {
      this.path.shift();
      while (this.path.length > 1 && this.direct(this.path[1])) this.path.shift();
      return this.path.length === 0;
    }
    return false;
  }

  // ---------------- восприятие ----------------
  checkSight(p, game) {
    if (p.hidden) return false;
    const dx = p.x - this.x, dz = p.z - this.z, dy = p.y - this.y;
    if (Math.abs(dy) > 2.0) return false;
    const dist = Math.hypot(dx, dz);
    let range = 11.5 * this.diff.vision;
    if (p.crouch) range *= 0.62;
    if (!game.flashOn) range *= 0.8;
    if (dist > range) return false;
    if (dist > 1.7) {
      const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
      const dot = (dx * fx + dz * fz) / dist;
      if (dot < 0.45) return false;
    }
    const y0 = Math.min(this.y, p.y) + 0.6, y1 = Math.max(this.y, p.y) + 1.5;
    return segClear(this.x, this.z, p.x, p.z, y0, y1, 0, { sightOnly: true });
  }

  hear(n) {
    if (this.state === 'stunned' || this.frozen) return false;
    if (this.state === 'chase' && this.canSee) return false;
    const df = Math.abs(FLOOR_I[floorOf(n.y + 0.1)] - FLOOR_I[this.floor]);
    const d = Math.hypot(n.x - this.x, n.z - this.z) + df * 7;
    if (d > n.radius * this.diff.hearing) return false;
    const keep = { path: this.path, goal: this.goal };
    if (!this.goTo(n.x, n.y, n.z)) { this.path = keep.path; this.goal = keep.goal; return false; }
    const wasCalm = this.state === 'patrol';
    this.state = 'investigate';
    this.sensing = false;
    this.searchT = rand(3.5, 5.5);
    return wasCalm;
  }

  // ---------------- главный апдейт ----------------
  update(dt, P, game) {
    this.anim.t += dt;
    if (this.frozen) { this.syncModel(dt); return; }
    if (this.graceT > 0) this.graceT -= dt;
    if (this.senseCD > 0) this.senseCD -= dt;

    if (this.state === 'stunned') {
      this.stunT -= dt;
      this.speed = 0;
      if (this.stunT <= 0) {
        this.state = 'search';
        this.searchT = 3;
        game.say('Учитель', pick(['Ты… пожалеешь об этом.', 'Урок ещё не окончен!', 'Сейчас я тебя найду.']));
      }
      this.syncModel(dt);
      return;
    }

    // зрение
    this.sightTimer -= dt;
    if (this.sightTimer <= 0) {
      this.sightTimer = 0.12;
      const saw = this.graceT <= 0 && this.checkSight(P, game);
      if (saw) {
        this.seenT += 0.12;
        this.lastSeen = { x: P.x, y: P.y, z: P.z };
        this.lostT = 0;
        if (this.state !== 'chase' && (this.seenT > 0.3 || Math.hypot(P.x - this.x, P.z - this.z) < 4)) {
          this.state = 'chase';
          this.path = [];
          this.sensing = false;
          game.onChaseStart();
        }
      } else {
        this.seenT = 0;
      }
      this.canSee = saw;
    }

    const d = this.diff;
    this.speed = 0;
    if (this.state === 'chase') {
      if (P.hidden && this.sawHide === P.hidden) {
        // игрок спрятался у него на глазах — идёт вытаскивать
        const ex = P.hidden.exit;
        this.repathT -= dt;
        if (this.repathT <= 0 || !this.path.length) { this.repathT = 0.8; this.goTo(ex.x, ex.y, ex.z); }
        this.followPath(d.chase, dt);
        if (Math.hypot(ex.x - this.x, ex.z - this.z) < 0.9) game.onCaught(true);
      } else if (this.canSee) {
        const dist = Math.hypot(P.x - this.x, P.z - this.z);
        const dyP = Math.abs(P.y - this.y);
        if (dyP < 0.6 && (dist < 1.1 || this.direct(P))) {
          // видит и рядом — идёт прямо на игрока
          this.path = [];
          this.goal = { x: P.x, y: P.y, z: P.z };
          this.stepTo(P, d.chase, dt, 0.05);
        } else {
          this.repathT -= dt;
          const moved = this.goal ? Math.hypot(P.x - this.goal.x, P.z - this.goal.z) : 99;
          if (!this.path.length || (this.repathT <= 0 && moved > 0.8)) { this.repathT = 0.45; this.goTo(P.x, P.y, P.z); }
          this.followPath(d.chase, dt);
        }
        if (dist < 1.05 && dyP < 1.0 && !P.hidden) game.onCaught(false);
      } else {
        this.lostT += dt;
        if (this.lastSeen) {
          const ls = this.lastSeen;
          if (!this.path.length && (!this.goal || Math.hypot(ls.x - this.goal.x, ls.z - this.goal.z) > 0.3)) this.goTo(ls.x, ls.y, ls.z);
          const done = this.followPath(d.chase * 0.92, dt);
          if (done || this.lostT > 6) {
            this.state = 'search'; this.searchT = rand(4, 6); this.path = [];
            game.onChaseLost();
          }
        } else { this.state = 'search'; this.searchT = 3; }
      }
    } else if (this.state === 'investigate') {
      if (this.followPath(d.search, dt)) { this.state = 'search'; this.path = []; }
    } else if (this.state === 'search') {
      this.searchT -= dt;
      this.heading += Math.sin(this.anim.t * 1.3) * dt * 1.6;
      if (this.searchT <= 0) { this.state = 'patrol'; this.path = []; this.waitT = 0.6; }
    } else if (this.state === 'patrol') {
      if (!this.path.length) {
        this.waitT -= dt;
        if (this.waitT <= 0) this.pickPatrol(P);
      } else if (this.followPath(d.walk, dt)) {
        if (this.sensing) { this.sensing = false; this.state = 'search'; this.searchT = rand(3, 4.5); }
        else this.waitT = rand(1.2, 3.2);
      }
      this.humT -= dt;
      if (this.humT <= 0) { this.humT = rand(16, 32); game.teacherHum(); }
    }

    // двери на пути — открывает
    this.handleDoors(game);
    this.unstick(dt);

    // шаги
    if (this.speed > 0.3) {
      this.stepDist += this.speed * dt;
      const stride = this.state === 'chase' ? 1.1 : 0.85;
      if (this.stepDist > stride) { this.stepDist = 0; game.teacherStep(this); }
    }
    this.syncModel(dt);
  }

  // Если упёрся (мебель, косяк, распахнутая дверь) — шаг в сторону, потом новый маршрут, потом сдаётся
  unstick(dt) {
    if (this.side && this.side.t > 0) {
      this.side.t -= dt;
      const px = Math.cos(this.heading) * this.side.s, pz = -Math.sin(this.heading) * this.side.s;
      const st = { x: this.x, y: this.y, z: this.z };
      moveAgent(st, px * 1.4 * dt, pz * 1.4 * dt, this.r, 1.9);
      this.x = st.x; this.y = st.y; this.z = st.z;
    }
    this.progT += dt;
    if (this.progT < 0.6) return;
    const moved = Math.hypot(this.x - this.lastPos.x, this.z - this.lastPos.z);
    const trying = this.state !== 'search' && (this.path.length > 0 || (this.state === 'chase' && this.canSee));
    if (trying && moved < 0.12) {
      this.stuck++;
      if (this.stuck === 1 || this.stuck === 3) this.side = { t: 0.55, s: Math.random() < 0.5 ? -1 : 1 };
      else if (this.stuck === 2 && this.goal) { const g = this.goal; this.goTo(g.x, g.y, g.z); this.stuck = 2; }
      else if (this.stuck >= 4) {
        this.stuck = 0;
        this.path = [];
        if (this.state !== 'chase') { this.state = 'search'; this.searchT = 2.5; this.sensing = false; }
      }
    } else if (moved >= 0.12) {
      this.stuck = 0;
    }
    this.progT = 0;
    this.lastPos = { x: this.x, z: this.z };
  }

  pickPatrol(P) {
    // иногда «чует» игрока: идёт прямо к тому месту, где он стоит, и осматривается
    if (!P.hidden && this.senseCD <= 0 && Math.random() < 0.3) {
      this.senseCD = rand(18, 30);
      for (let i = 0; i < 3; i++) {
        const a = rand(0, Math.PI * 2), r = rand(0.3, 1.2);
        if (this.goTo(P.x + Math.cos(a) * r, P.y, P.z + Math.sin(a) * r)) { this.sensing = true; return; }
      }
    }
    let ids = PATROL.slice();
    if (Math.random() < 0.5) {
      const same = ids.filter((id) => this.W.nodes[id].f === P.floor);
      if (same.length) ids = same;
    }
    for (let tries = 0; tries < 6; tries++) {
      const id = pick(ids);
      if (id === this.lastPatrol) continue;
      const n = this.W.nodes[id];
      if (this.goTo(n.x + rand(-0.4, 0.4), n.y, n.z + rand(-0.4, 0.4))) { this.lastPatrol = id; return; }
    }
    this.waitT = 1;
  }

  handleDoors(game) {
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    for (const door of Object.values(this.W.doors)) {
      if (door.open || door.locked || door.f !== this.floor) continue;
      const dx = door.center.x - this.x, dz = door.center.z - this.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 1.5) continue;
      if ((dx * fx + dz * fz) / (dist || 1) < 0.2 && dist > 0.6) continue;
      game.openDoor(door, true);
    }
  }

  stun(sec) {
    this.state = 'stunned';
    this.stunT = sec;
    this.path = [];
    this.canSee = false;
    this.sawHide = null;
    this.sensing = false;
  }

  // ---------------- анимация ----------------
  syncModel(dt = 0) {
    const m = this.m, a = this.anim;
    m.root.position.set(this.x, this.y, this.z);
    m.root.rotation.y = this.heading;
    const sp = Math.min(this.speed / 2.2, 1.4);
    this.phase += dt * (2.5 + this.speed * 2.6);
    const sw = Math.sin(this.phase) * 0.6 * sp;
    const stunned = this.state === 'stunned';
    a.kneel += ((stunned ? 1 : 0) - a.kneel) * Math.min(1, dt * 6);
    const chasing = this.state === 'chase' || this.state === 'catch';
    a.reach += ((chasing ? 1 : 0) - a.reach) * Math.min(1, dt * 5);
    m.legL.rotation.x = sw * (1 - a.kneel) - a.kneel * 1.4;
    m.legR.rotation.x = -sw * (1 - a.kneel) + a.kneel * 0.2;
    const armSw = -sw * 0.7;
    m.armL.rotation.x = armSw * (1 - a.reach) + a.reach * (-1.35 + Math.sin(this.phase * 2) * 0.12);
    m.armR.rotation.x = -armSw * (1 - a.reach) + a.reach * (-1.25 + Math.cos(this.phase * 2) * 0.12);
    m.armL.rotation.z = -0.05 - a.kneel * 0.3;
    m.armR.rotation.z = 0.05 + a.kneel * 0.3;
    m.body.position.y = -a.kneel * 0.42 + (sp > 0.1 ? Math.abs(Math.sin(this.phase)) * 0.03 : Math.sin(a.t * 1.6) * 0.008);
    m.body.rotation.x = a.kneel * 0.35 + a.reach * 0.12;
    const searching = this.state === 'search';
    m.head.rotation.y = searching ? Math.sin(a.t * 1.7) * 0.8 : Math.sin(a.t * 0.4) * 0.15;
    m.head.rotation.z = 0.22 + Math.sin(a.t * 0.7) * 0.05 - a.kneel * 0.2;
    m.head.rotation.x = a.kneel * 0.6;
  }
}

export { FY };
