// Учитель: модель из примитивов + ИИ (патруль, слух, зрение, погоня, поиск, оглушение).
import * as THREE from 'three';
import { boxGeo } from './builder.js';
import { M } from './materials.js';
import { moveAgent, segClear } from './physics.js';
import { FY, floorOf, PATROL } from './world.js';
import { angleDiff, rand, pick } from './util.js';

const FLOOR_I = { B: 0, G: 1, U: 2 };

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
  root.traverse((o) => { o.frustumCulled = true; });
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
    this.seenT = 0;     // сколько подряд видит
    this.lostT = 0;
    this.lastSeen = null;
    this.sightTimer = 0;
    this.repathT = 0;
    this.phase = 0;
    this.stepDist = 0;
    this.stuckT = 0;
    this.lastPos = { x: this.x, z: this.z };
    this.sawHide = null;
    this.lastPatrol = null;
    this.speed = 0;
    this.diff = DIFF.normal;
    this.anim = { t: 0, kneel: 0, reach: 0, look: 0 };
    this.frozen = false;
    this.graceT = 0;
    this.humT = rand(12, 25);
  }

  get floor() { return floorOf(this.y + 0.1); }

  setPos(x, y, z, heading = 0) {
    this.x = x; this.y = y; this.z = z; this.heading = heading;
    this.path = []; this.goal = null;
    this.lastPos = { x, z };
    this.syncModel();
  }

  // ---------------- навигация ----------------
  nearestNode(x, y, z, needClear = true) {
    let best = null, bd = Infinity, bestAny = null, bdAny = Infinity;
    for (const n of Object.values(this.W.nodes)) {
      const dy = Math.abs(n.y - y);
      if (dy > 1.3) continue;
      const d = Math.hypot(n.x - x, n.z - z) + dy * 2;
      if (d < bdAny) { bdAny = d; bestAny = n; }
      if (d >= bd) continue;
      if (needClear) {
        const yb = Math.min(n.y, y) + 0.15, yt = Math.max(n.y, y) + 1.7;
        if (!segClear(x, z, n.x, n.z, yb, yt, 0.2, { ignoreDoors: true })) continue;
      }
      best = n; bd = d;
    }
    return best || bestAny;
  }

  astar(start, goal) {
    if (!start || !goal) return null;
    if (start === goal) return [start];
    const open = new Set([start.id]);
    const g = { [start.id]: 0 };
    const f = { [start.id]: this.h(start, goal) };
    const from = {};
    const N = this.W.nodes;
    while (open.size) {
      let cur = null, cf = Infinity;
      for (const id of open) if (f[id] < cf) { cf = f[id]; cur = id; }
      if (cur === goal.id) {
        const out = [N[cur]];
        while (from[cur]) { cur = from[cur]; out.unshift(N[cur]); }
        return out;
      }
      open.delete(cur);
      for (const e of N[cur].edges) {
        if (e.doors.some((d) => d.locked)) continue;
        const ng = g[cur] + e.len + (e.doors.length ? 0.6 : 0);
        if (g[e.b] === undefined || ng < g[e.b]) {
          from[e.b] = cur; g[e.b] = ng; f[e.b] = ng + this.h(N[e.b], goal);
          open.add(e.b);
        }
      }
    }
    return null;
  }
  h(a, b) { return Math.hypot(a.x - b.x, a.z - b.z) + Math.abs(a.y - b.y) * 2; }

  goTo(tx, ty, tz) {
    const s = this.nearestNode(this.x, this.y, this.z);
    const e = this.nearestNode(tx, ty, tz);
    const nodes = this.astar(s, e);
    if (!nodes) { this.path = []; this.goal = null; return false; }
    this.path = nodes.map((n) => ({ x: n.x, z: n.z, y: n.y }));
    this.path.push({ x: tx, z: tz, y: ty, final: true });
    // срезаем первый узел, если до следующего можно идти напрямую
    while (this.path.length > 1 && this.direct(this.path[1])) this.path.shift();
    this.goal = { x: tx, y: ty, z: tz };
    return true;
  }
  direct(p) {
    if (Math.abs((p.y ?? this.y) - this.y) > 0.6) return false;
    return segClear(this.x, this.z, p.x, p.z, this.y + 0.15, this.y + 1.8, 0.3, { ignoreDoors: false });
  }
  reachable(tx, ty, tz) {
    const s = this.nearestNode(this.x, this.y, this.z);
    const e = this.nearestNode(tx, ty, tz);
    return !!this.astar(s, e);
  }

  // шаг к точке; true — дошли
  stepTo(p, speed, dt) {
    const dx = p.x - this.x, dz = p.z - this.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.3) return true;
    const step = Math.min(d, speed * dt);
    const st = { x: this.x, y: this.y, z: this.z };
    moveAgent(st, (dx / d) * step, (dz / d) * step, this.r, 1.9);
    const moved = Math.hypot(st.x - this.x, st.z - this.z);
    this.x = st.x; this.y = st.y; this.z = st.z;
    this.speed = moved / Math.max(dt, 1e-4);
    const want = Math.atan2(dx, dz);
    this.heading += angleDiff(this.heading, want) * Math.min(1, dt * 8);
    return false;
  }

  followPath(speed, dt) {
    if (!this.path.length) return true;
    const p = this.path[0];
    if (this.stepTo(p, speed, dt)) {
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
    if (!this.reachable(n.x, n.y, n.z)) return false;
    const wasCalm = this.state === 'patrol';
    this.state = 'investigate';
    this.goTo(n.x, n.y, n.z);
    this.searchT = rand(3.5, 5.5);
    return wasCalm;
  }

  // ---------------- главный апдейт ----------------
  update(dt, P, game) {
    this.anim.t += dt;
    if (this.frozen) { this.syncModel(dt); return; }
    if (this.graceT > 0) this.graceT -= dt;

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
          game.onChaseStart();
        }
      } else {
        this.seenT = 0;
      }
      this.canSee = saw;
    }

    const d = this.diff;
    if (this.state === 'chase') {
      // игрок спрятался у него на глазах
      if (P.hidden && this.sawHide === P.hidden) {
        const ex = P.hidden.exit;
        this.repathT -= dt;
        if (this.repathT <= 0 || !this.path.length) { this.repathT = 0.8; this.goTo(ex.x, ex.y, ex.z); }
        this.followPath(d.chase, dt);
        if (Math.hypot(ex.x - this.x, ex.z - this.z) < 0.9) game.onCaught(true);
      } else if (this.canSee) {
        if (this.direct({ x: P.x, z: P.z, y: P.y })) { this.path = []; this.stepTo({ x: P.x, z: P.z }, d.chase, dt); }
        else {
          this.repathT -= dt;
          if (this.repathT <= 0 || !this.path.length) { this.repathT = 0.5; this.goTo(P.x, P.y, P.z); }
          this.followPath(d.chase, dt);
        }
        const dist = Math.hypot(P.x - this.x, P.z - this.z);
        if (dist < 1.05 && Math.abs(P.y - this.y) < 1.0 && !P.hidden) game.onCaught(false);
      } else {
        this.lostT += dt;
        if (this.lastSeen) {
          if (!this.path.length) this.goTo(this.lastSeen.x, this.lastSeen.y, this.lastSeen.z);
          const done = this.followPath(d.chase * 0.92, dt);
          if (done || this.lostT > 6) {
            this.state = 'search'; this.searchT = rand(4, 6);
            game.onChaseLost();
          }
        } else { this.state = 'search'; this.searchT = 3; }
      }
    } else if (this.state === 'investigate') {
      const done = this.followPath(d.search, dt);
      if (done) { this.state = 'search'; }
    } else if (this.state === 'search') {
      this.searchT -= dt;
      this.speed = 0;
      this.heading += Math.sin(this.anim.t * 1.3) * dt * 1.4;
      if (this.searchT <= 0) { this.state = 'patrol'; this.path = []; this.waitT = 0.5; }
    } else if (this.state === 'patrol') {
      if (!this.path.length) {
        this.speed = 0;
        this.waitT -= dt;
        if (this.waitT <= 0) this.pickPatrol(P);
      } else if (this.followPath(d.walk, dt)) {
        this.waitT = rand(1.2, 3.2);
      }
      this.humT -= dt;
      if (this.humT <= 0) { this.humT = rand(16, 32); game.teacherHum(); }
    }

    // двери на пути — открывает
    this.handleDoors(game);

    // застревание
    this.stuckT += dt;
    if (this.stuckT > 1.2) {
      const moved = Math.hypot(this.x - this.lastPos.x, this.z - this.lastPos.z);
      const tryingToMove = this.path.length > 0 && this.state !== 'search';
      if (tryingToMove && moved < 0.15) {
        if (this.path.length > 1) this.path.shift();
        else if (this.goal) this.goTo(this.goal.x, this.goal.y, this.goal.z);
        if (moved < 0.05 && this.path.length <= 1) { this.path = []; if (this.state === 'investigate') this.state = 'search'; }
      }
      this.stuckT = 0;
      this.lastPos = { x: this.x, z: this.z };
    }

    // шаги
    if (this.speed > 0.3) {
      this.stepDist += this.speed * dt;
      const stride = this.state === 'chase' ? 1.1 : 0.85;
      if (this.stepDist > stride) { this.stepDist = 0; game.teacherStep(this); }
    }
    this.syncModel(dt);
  }

  pickPatrol(P) {
    const pf = P.floor;
    let ids = PATROL.slice();
    const r = Math.random();
    let target = null;
    if (r < 0.3 && !P.hidden) {
      // «чует» игрока: идёт в ближайшую к нему комнату
      const n = this.nearestNode(P.x, P.y, P.z, false);
      if (n && n.f !== 'S') target = n;
    } else if (r < 0.65) {
      const same = ids.filter((id) => this.W.nodes[id].f === pf);
      if (same.length) ids = same;
    }
    for (let tries = 0; tries < 8 && !target; tries++) {
      const id = pick(ids);
      if (id === this.lastPatrol) continue;
      const n = this.W.nodes[id];
      if (this.reachable(n.x, n.y, n.z)) target = n;
    }
    if (!target) { this.waitT = 1; return; }
    this.lastPatrol = target.id;
    this.goTo(target.x + rand(-0.4, 0.4), target.y, target.z + rand(-0.4, 0.4));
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
