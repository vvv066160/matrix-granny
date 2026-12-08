// Главный модуль: состояние игры, цикл, взаимодействия, замки, поимка, сохранения.
import * as THREE from 'three';
import { initMaterials, M, drawScareFace } from './materials.js';
import { World, FY, floorOf, PATROL } from './world.js';
import { Player } from './player.js';
import { Teacher, DIFF } from './teacher.js';
import { Input } from './input.js';
import { Sfx } from './audio.js';
import { UI, ITEM_INFO } from './ui.js';
import { newSave, loadSave, writeSave, clearSave, loadSettings, writeSettings } from './save.js';
import { LOCKS, CIPHER_NOTES, selfCheck } from './data.js';
import { noteMesh, keyMesh, gascanMesh } from './props.js';
import { segClear, groundAt, colliders, rayBlocked, moveAgent } from './physics.js';
import { boxGeo } from './builder.js';
import { mulberry32, shuffle, rand, randi, pick, clamp, fmtTime, isTouchDevice, plural } from './util.js';

const CATCH_SECONDS = 15;
const LIVES = 5;
const BED_SPAWN = { x: 2.55, z: 11.55, yaw: -1.2 };
const ITEM_KEYS = { key_basement: 'basement', key_car: 'car', key_desk: 'desk', gascan: 'gascan' };
const KNOCK_NAMES = { bottle: 'бутылку', vase: 'вазу', plates: 'тарелки', glasses: 'стаканы', can: 'банку', bucket: 'ведро', pot: 'кастрюлю', flask: 'колбу' };
const PLAY_LIKE = new Set(['play', 'lock', 'car']);

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

class Game {
  constructor() {
    this.state = 'loading';
    this.settings = loadSettings();
    this.save = null;
    this.diff = DIFF.normal;
    this.items = [];
    this.projectiles = [];
    this.held = null;
    this.flashOn = false;
    this.dirty = false;
    this.saveT = 0; this.posT = 0;
    this.sayT = 0; this.hbT = 0; this.distantT = 12; this.chaseOffT = 0;
    this.returnTo = null;
    this.pick = null;
    this.catchData = null;
    this.ending = null;
    this.menuT = 0;
    this.first = {};
    this.last = performance.now();
    this.tmp = new THREE.Vector3();
  }

  // ======================= ЗАГРУЗКА =======================
  async boot() {
    this.canvas = document.getElementById('view');
    this.input = new Input(this.canvas);
    this.input.sens = this.settings.sens;
    this.input.onLockChange = (locked) => this.onLockChange(locked);
    this.input.onModeChange = () => {
      this.input.exitLock();
      if (!['menu', 'loading', 'intro', 'dead'].includes(this.state)) this.ui.hud(true);
      document.body.classList.add('touch');
      this.ui.hide('ov-resume');
      this.resize();
    };
    this.canvas.addEventListener('click', () => { if (this.state === 'play' && !this.input.locked) this.ensureLock(); });
    this.sfx = new Sfx();
    this.sfx.setVolume(this.settings.volume);
    this.ui = new UI(this);
    this.ui.loading(0.1, 'Загружаем шрифты…');
    try {
      await Promise.race([
        Promise.all(['bold 40px Caveat', '40px Rubik', '40px "Rubik Wet Paint"'].map((f) => document.fonts.load(f))),
        wait(2500),
      ]);
    } catch (e) { /* без шрифтов тоже работает */ }
    this.ui.loading(0.3, 'Рисуем обои…');
    await wait(30);
    initMaterials();
    if (!selfCheck()) console.warn('Самопроверка шифров не прошла');

    const quality = this.quality();
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: quality === 'high', powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.applyPixelRatio();
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x020203);
    this.scene.fog = new THREE.FogExp2(0x030305, 0.075);
    this.camera = new THREE.PerspectiveCamera(72, 1, 0.04, 70);
    this.scene.add(this.camera);
    this.scene.add(new THREE.AmbientLight(0x7a86a8, 0.55));
    this.scene.add(new THREE.HemisphereLight(0x6a7aa0, 0x2a2018, 0.45));
    this.flash = new THREE.SpotLight(0xfff1d8, 0, 24, 0.5, 0.5, 1.3);
    this.flash.position.set(0.12, -0.08, 0.05);
    this.camera.add(this.flash);
    this.flash.target.position.set(0, -0.05, -1);
    this.camera.add(this.flash.target);
    this.ui.loading(0.55, 'Строим дом…');
    await wait(30);
    this.world = new World(this.scene).build();
    this.ui.loading(0.8, 'Учитель готовит урок…');
    await wait(30);
    this.player = new Player(this.camera);
    this.teacher = new Teacher(this.scene, this.world);
    this.makeLightPool();
    this.heldView = new THREE.Group();
    this.heldView.position.set(0.26, -0.24, -0.5);
    this.camera.add(this.heldView);
    drawScareFace(document.getElementById('scare-canvas'));
    this.initDynamic();
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { this.persist(); if (this.state === 'play') this.pause(); }
    });
    window.addEventListener('pagehide', () => this.persist());
    this.resize();
    this.ui.loading(1, 'Готово');
    this.renderer.compile(this.scene, this.camera);
    await wait(80);
    this.ui.hide('ov-loading');
    this.toMenu(true);
    requestAnimationFrame((t) => this.loop(t));
    window.__game = this;
  }

  quality() {
    const q = this.settings.quality;
    if (q === 'auto') return isTouchDevice() ? 'low' : 'high';
    return q;
  }
  applyPixelRatio() {
    const hi = this.quality() === 'high';
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, hi ? 1.6 : 1));
  }
  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 85 : 72;
    this.camera.updateProjectionMatrix();
    const portrait = this.input.touchMode && h > w && this.state === 'play';
    document.getElementById('rotate-hint').classList.toggle('hidden', !portrait);
  }

  // пул точечных источников: свет получают ближайшие к игроку лампы
  makeLightPool() {
    const n = this.quality() === 'high' ? 6 : 4;
    this.pool = [];
    for (let i = 0; i < n; i++) {
      const l = new THREE.PointLight(0xffc98a, 0, 10, 1.7);
      this.scene.add(l);
      this.pool.push({ light: l, lamp: null, cur: 0 });
    }
    this.poolT = 0;
  }
  updateLights(dt, px, py, pz) {
    this.poolT -= dt;
    if (this.poolT <= 0) {
      this.poolT = 0.35;
      const lamps = this.world.lamps.map((l) => ({ l, s: Math.hypot(l.x - px, l.z - pz) + Math.abs(l.y - py - 1.5) * 2.5 }))
        .sort((a, b) => a.s - b.s).slice(0, this.pool.length).map((o) => o.l);
      const free = lamps.filter((l) => !this.pool.some((p) => p.lamp === l));
      for (const p of this.pool) {
        if (!p.lamp || !lamps.includes(p.lamp)) {
          if (p.cur > 0.05 && p.lamp) { p.fadeOut = true; continue; }
          p.lamp = free.shift() || null; p.cur = 0; p.fadeOut = false;
          if (p.lamp) { p.light.position.set(p.lamp.x, p.lamp.y, p.lamp.z); p.light.color.setHex(p.lamp.color); }
        }
      }
    }
    const t = performance.now() / 1000;
    for (const p of this.pool) {
      let target = 0;
      if (p.lamp && !p.fadeOut) {
        target = 7.5 * p.lamp.power;
        if (p.lamp.flicker) {
          const f = Math.sin(t * 13 + p.lamp.x) * Math.sin(t * 7.3 + p.lamp.z);
          if (f > 0.82) target *= 0.15;
          else if (Math.random() < 0.012) target *= 0.3;
        }
      }
      p.cur += (target - p.cur) * Math.min(1, dt * (p.fadeOut ? 5 : 3));
      if (p.fadeOut && p.cur < 0.05) { p.lamp = null; p.fadeOut = false; p.cur = 0; }
      p.light.intensity = p.cur;
    }
  }

  // ======================= МЕНЮ / НАЧАЛО =======================
  hasSave() { return !!loadSave(); }

  toMenu(first = false) {
    if (!first) this.persist();
    this.state = 'menu';
    for (const id of ['ov-pause', 'ov-end', 'ov-over', 'ov-notebook', 'ov-paper', 'ov-lock', 'ov-catch', 'ov-car', 'ov-dead', 'ov-resume', 'ov-intro']) this.ui.hide(id);
    this.ui.hud(false);
    this.ui.fade(false);
    this.input.exitLock();
    this.sfx.setChase(false);
    this.sfx.stopEngine();
    this.sfx.setDuck(1);
    this.ending = null;
    this.ui.menu(loadSave());
    // декорация меню: Учитель стоит в конце коридора
    this.teacher.frozen = true;
    this.teacher.state = 'patrol';
    this.teacher.setPos(10.2, 0, 12.4, Math.PI);
    this.flash.intensity = 0;
  }

  newGame(diff) {
    this.sfx.init();
    clearSave();
    this.save = newSave(diff);
    this.placeItems();
    writeSave(this.save);
    this.startSession(true);
  }
  continueGame() {
    this.sfx.init();
    this.save = loadSave();
    if (!this.save) { this.ui.menu(null); return; }
    if (!this.save.placements) this.placeItems();
    this.startSession(false);
  }

  startSession(intro) {
    this.ui.hide('ov-menu');
    this.diff = DIFF[this.save.diff] || DIFF.normal;
    this.teacher.diff = this.diff;
    this.resetWorld();
    this.ui.setLives(this.save.lives);
    this.refreshInv();
    this.setFlash(!!this.save.flash, true);
    if (intro) this.playIntro();
    else {
      const p = this.save.pos;
      if (p && groundAt(p.x, p.z, p.y + 0.1) > -50) this.player.place(p.x, p.y, p.z, p.yaw);
      else this.spawnAtBed();
      this.placeTeacherFar(5);
      this.beginPlay(true);
      this.ui.msg('С возвращением. Прогресс загружен.', 'good');
    }
  }

  // раскладка ключей, канистры и листков по тайникам (по сиду сохранения)
  placeItems() {
    const rnd = mulberry32(this.save.seed);
    const W = this.world;
    const notes = ['N1', 'N2', 'N3', 'N4', 'N5'];
    const deskNote = notes[Math.floor(rnd() * notes.length)];
    const pl = { study_desk: deskNote, wake_ns: 'K3' };
    const small = shuffle(Object.values(W.spots).filter((s) => !s.big && !s.fixed && s.id !== 'study_desk'), rnd);
    const used = new Set();
    const items = ['key_basement', ...shuffle(['key_car', 'key_desk', ...notes.filter((n) => n !== deskNote)], rnd)];
    for (const it of items) {
      const s = small.find((sp) => !used.has(sp.id) && !(it === 'key_basement' && sp.f === 'B'));
      if (!s) continue;
      used.add(s.id);
      pl[s.id] = it;
    }
    const big = Object.values(W.spots).filter((s) => s.big);
    pl[big[Math.floor(rnd() * big.length)].id] = 'gascan';
    this.save.placements = pl;
  }

  // ======================= СОСТОЯНИЕ МИРА =======================
  initDynamic() {
    const W = this.world;
    // K2 под кроватью
    this.k2Mesh = noteMesh(false);
    this.k2Mesh.position.copy(W.special.wakeBed.under);
    this.k2Mesh.rotation.y = 0.5;
    this.scene.add(this.k2Mesh);
    for (const k of W.knocks) {
      k.home = { x: k.x, y: k.y, z: k.z, ry: k.group.rotation.y };
      k.inter = W.inter.find((i) => i.ref === k);
    }
  }

  resetWorld() {
    const S = this.save, W = this.world;
    // предметы
    for (const it of this.items) { it.mesh.parent && it.mesh.parent.remove(it.mesh); }
    this.items = [];
    W.inter = W.inter.filter((i) => i.kind !== 'item');
    for (const [spotId, itemId] of Object.entries(S.placements || {})) {
      if (S.picked.includes(itemId)) continue;
      const spot = W.spots[spotId];
      if (!spot) continue;
      let mesh;
      if (itemId === 'gascan') mesh = gascanMesh();
      else if (itemId.startsWith('key_')) mesh = keyMesh(itemId === 'key_car' ? M.chrome : itemId === 'key_basement' ? M.gold : M.keyMetal);
      else mesh = noteMesh(itemId.startsWith('N'));
      mesh.position.copy(spot.local);
      mesh.rotation.y = (spotId.length * 0.7) % 3;
      spot.parent.add(mesh);
      const it = { id: itemId, spot, mesh };
      it.inter = { kind: 'item', ref: it, pos: new THREE.Vector3(), r: itemId === 'gascan' ? 0.3 : 0.17, range: 2.0 };
      W.inter.push(it.inter);
      this.items.push(it);
    }
    this.k2Mesh.visible = !S.papers.includes('K2');
    // контейнеры закрыты
    for (const c of Object.values(W.containers)) {
      c.open = false; c.t = 0; this.animContainer(c);
      if (c.id === 'c_desk') c.locked = S.unlocked.includes('desk') ? null : 'key:desk';
    }
    // двери
    for (const d of Object.values(W.doors)) {
      d.open = false; d.t = 0; this.animDoor(d, 0);
      if (d.id === 'wake') d.locked = !S.locks.includes('wake');
      if (d.id === 'basement') d.locked = !S.unlocked.includes('basement');
      if (d.id === 'front') d.locked = true;
    }
    for (const [id, p] of Object.entries(W.padlocks)) p.mesh.visible = !S.locks.includes(id);
    // ворота
    const g = W.gate;
    g.open = !!S.gate; g.t = g.open ? 1 : 0;
    g.group.position.y = FY.B + g.t * 2.45;
    g.col.off = g.open;
    g.led.material = g.open ? M.panelLed : M.panelLedRed;
    // машина
    W.car.group.position.set(16.4, FY.B, 7.0);
    W.car.col.off = false;
    // предметы, которые роняются
    for (const k of W.knocks) {
      k.state = 'stand'; k.anim = null;
      k.x = k.home.x; k.y = k.home.y; k.z = k.home.z;
      k.group.visible = true;
      k.group.position.set(k.x, k.y, k.z);
      k.group.quaternion.setFromEuler(new THREE.Euler(0, k.home.ry, 0));
      if (k.shards) { this.scene.remove(k.shards); k.shards = null; }
      k.inter.pos.set(k.x, k.y + k.h / 2, k.z);
    }
    this.projectiles.forEach((p) => p.k.group.visible = false);
    this.projectiles = [];
    this.setHeld(null);
    // Учитель
    this.teacher.frozen = false;
    this.teacher.state = 'patrol';
    this.teacher.setPos(17.4, FY.G, 10.6, Math.PI);
    this.teacher.path = [];
    this.teacher.graceT = 0;
    this.player.seat = null;
    this.player.hidden = null;
    this.player.heavy = S.inv.includes('gascan');
  }

  spawnAtBed() {
    this.player.place(BED_SPAWN.x, FY.U, BED_SPAWN.z, BED_SPAWN.yaw);
    this.player.pitch = -0.15;
  }

  placeTeacherFar(grace = 6) {
    const T = this.teacher, P = this.player;
    let best = null, bd = -1;
    for (const id of PATROL) {
      const n = this.world.nodes[id];
      const d = Math.hypot(n.x - P.x, n.z - P.z) + Math.abs(n.y - P.y) * 4;
      if (d < 9) continue;
      T.setPos(n.x, n.y, n.z);
      if (!T.reachable(P.x, P.y, P.z) && !(id.startsWith('G') || id.startsWith('U'))) continue;
      if (d > bd) { bd = d; best = n; }
    }
    if (!best) best = this.world.nodes.G_class_c;
    T.setPos(best.x, best.y, best.z, rand(0, 6));
    T.state = 'patrol'; T.path = []; T.waitT = 1; T.canSee = false; T.sawHide = null; T.frozen = false;
    T.graceT = grace;
  }

  // ======================= ИНТРО =======================
  playIntro() {
    this.state = 'intro';
    this.ui.show('ov-intro');
    const box = document.getElementById('intro-text');
    box.innerHTML = '';
    const lines = [
      [0, 'Ты возвращался домой по пустой улице.'],
      [2600, 'Шаги за спиной. Удар. Темнота.', () => this.sfx.thud(0.9)],
      [5600, '…Тесно. Пахнет бензином. Это багажник.', () => this.sfx.startRoad(), true],
      [8800, 'Машина едет долго. Асфальт сменяется гравием.'],
      [12200, 'Мотор глохнет. Скрип. Луч фонаря в лицо.', () => { this.sfx.stopRoad(); this.sfx.trunk(); }, true],
      [15000, '«Урок начинается», — шепчет кто-то.', () => this.sfx.whisper(1.8), false, 'whisper'],
    ];
    this.introTimers = lines.map(([ms, text, fx, clear, cls]) => setTimeout(() => {
      if (this.state !== 'intro') return;
      if (clear) box.innerHTML = '';
      const p = document.createElement('p');
      p.textContent = text;
      if (cls) p.className = cls;
      box.appendChild(p);
      fx && fx();
    }, ms));
    this.introTimers.push(setTimeout(() => this.endIntro(), 18600));
  }
  skipIntro() { if (this.state === 'intro') this.endIntro(); }
  endIntro() {
    (this.introTimers || []).forEach(clearTimeout);
    this.introTimers = [];
    this.sfx.stopRoad();
    this.ui.hide('ov-intro');
    this.spawnAtBed();
    this.beginPlay(true);
    this.ui.wakeEffect();
    setTimeout(() => this.ui.subtitle('Где я?.. Голова раскалывается.', 3.5), 1200);
    setTimeout(() => this.ui.msg(this.input.touchMode
      ? 'Левая половина экрана — ходьба, правая — обзор. Наведи на предмет и жми «Действие».'
      : 'Осмотрись. Наведи на предмет и нажми <b>E</b>. Блокнот — <b>Tab</b>.', '', 7), 4200);
  }

  beginPlay(wake) {
    this.state = 'play';
    this.ui.hud(true);
    this.sfx.startAmbience();
    this.sfx.setDuck(1);
    this.ensureLock();
    if (wake && this.save.lives) this.ui.setLives(this.save.lives);
    this.resize();
  }

  // ======================= ПАУЗА / ЗАХВАТ МЫШИ =======================
  onLockChange(locked) {
    if (locked) { this.ui.hide('ov-resume'); return; }
    if (this.state === 'play' && !this.input.touchMode) this.pause();
  }
  ensureLock() {
    if (this.input.touchMode) return;
    try {
      const p = this.canvas.requestPointerLock();
      if (p && p.catch) p.catch(() => { if (PLAY_LIKE.has(this.state) && this.state === 'play') this.ui.show('ov-resume'); });
    } catch (e) { this.ui.show('ov-resume'); }
    setTimeout(() => { if (this.state === 'play' && !this.input.locked && !this.input.touchMode) this.ui.show('ov-resume'); }, 600);
  }
  pause() {
    if (this.state !== 'play') return;
    this.state = 'pause';
    this.ui.hide('ov-resume');
    this.ui.show('ov-pause');
    this.sfx.setDuck(0.35);
    this.persist();
  }
  resume() {
    this.ui.hide('ov-pause');
    this.ui.hide('ov-resume');
    if (this.state === 'pause' || this.state === 'play') {
      this.state = 'play';
      this.sfx.setDuck(1);
      this.ensureLock();
    }
  }
  onOverlayClosed() { /* настройки/помощь закрыты — ничего */ }

  applySettings(p) {
    Object.assign(this.settings, p);
    writeSettings(this.settings);
    if (p.volume !== undefined) this.sfx.setVolume(p.volume);
    if (p.sens !== undefined) this.input.sens = p.sens;
    if (p.quality !== undefined) this.applyPixelRatio();
  }

  // ======================= ЦИКЛ =======================
  loop(now) {
    requestAnimationFrame((t) => this.loop(t));
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (!(dt > 0)) dt = 0.016;
    dt = Math.min(dt, 0.05);
    if (this.state === 'menu') this.updateMenu(dt);
    else this.update(dt);
    this.renderer.render(this.scene, this.camera);
  }

  updateMenu(dt) {
    this.menuT += dt;
    const c = this.camera;
    c.position.set(10 + Math.sin(this.menuT * 0.15) * 0.4, 1.55, 1.6);
    c.rotation.order = 'YXZ';
    c.rotation.set(-0.04, Math.PI + Math.sin(this.menuT * 0.11) * 0.12, 0);
    this.updateLights(dt, c.position.x, 0, c.position.z);
    this.teacher.anim.t += dt;
    this.teacher.syncModel(dt);
    this.input.takeLook();
    this.input.clearHits();
  }

  worldRuns() {
    if (PLAY_LIKE.has(this.state)) return true;
    if ((this.state === 'notebook' || this.state === 'paper') && !this.diff.notebookPause) return true;
    return false;
  }

  update(dt) {
    const P = this.player, T = this.teacher;
    const runs = this.worldRuns();
    if (this.state === 'play') this.handleInput(dt);
    else this.input.clearHits();

    if (this.state === 'play') {
      P.frozen = false;
      P.update(dt, this.input, {
        step: (run, crouch) => this.playerStep(run, crouch),
        exhausted: () => this.sfx.gasp(),
      });
    } else if (this.state === 'catch') {
      this.updateCatch(dt);
    } else if (this.state === 'ending') {
      this.updateEnding(dt);
    } else {
      this.input.takeLook();
      P.applyCamera();
    }

    if (runs) {
      T.update(dt, P, this);
      this.updateKnocks(dt);
      this.updateProjectiles(dt);
      this.save.time += dt;
      this.posT -= dt;
      if (this.posT <= 0 && this.state === 'play' && !P.hidden && !P.seat) {
        this.posT = 3;
        this.save.pos = { x: +P.x.toFixed(2), y: +P.y.toFixed(2), z: +P.z.toFixed(2), yaw: +P.yaw.toFixed(3) };
        this.dirty = true;
      }
      this.updateDanger(dt);
    } else if (this.state !== 'catch') {
      T.syncModel(0);
    }
    this.animate(dt);
    this.updateLights(dt, P.x, P.y, P.z);
    const L = this.sfx.L;
    L.x = this.camera.position.x; L.y = this.camera.position.y; L.z = this.camera.position.z; L.yaw = P.yaw;

    if (this.state === 'play') this.updatePick();
    else if (this.state !== 'lock') this.ui.setPrompt(null);

    this.saveT -= dt;
    if (this.saveT <= 0) { this.saveT = 1; if (this.dirty) this.persist(); }
  }

  persist() {
    if (!this.save || this.save.finished) return;
    writeSave(this.save);
    this.dirty = false;
  }

  // ======================= ВВОД =======================
  handleInput() {
    const I = this.input, P = this.player;
    if (I.hit('pause')) { this.pause(); return; }
    if (I.hit('book')) { this.openNotebook(); return; }
    if (I.hit('flash')) this.setFlash(!this.flashOn);
    if (I.hit('crouch') && !P.hidden && !P.seat) { P.crouch = !P.crouch; this.ui.crouchState(P.crouch); }
    if (I.hit('throw')) this.throwHeld();
    if (I.hit('interact')) {
      if (P.hidden) this.toggleHide(P.hidden);
      else if (this.pick) this.use(this.pick);
    }
  }

  setFlash(on, silent = false) {
    this.flashOn = on;
    this.flash.intensity = on ? 34 : 0;
    if (this.save) { this.save.flash = on; this.dirty = true; }
    this.ui.flashState(on);
    if (!silent) this.sfx.click(0.3);
  }

  playerStep(run, crouch) {
    const P = this.player;
    const g = run ? 0.5 : crouch ? 0.08 : 0.2;
    this.sfx.step(g, 0, false);
    if (run) this.noise(P.x, P.y, P.z, 8.5);
    else if (!crouch) this.noise(P.x, P.y, P.z, 2.4);
  }

  noise(x, y, z, radius) {
    const T = this.teacher;
    const wasPatrol = T.state === 'patrol';
    const heard = T.hear({ x, y, z, radius });
    if (heard && wasPatrol && radius > 5) this.say('Учитель', pick(['Кто там шумит?', 'Я всё слышу…', 'Тишина в классе!', 'Опять балуемся?']));
  }

  say(who, text) {
    const now = performance.now();
    if (now - this.sayT < 3500) return;
    this.sayT = now;
    const T = this.teacher;
    const s = this.sfx.spatial(T.x, T.y + 1.8, T.z, 1.6);
    if (this.sfx.ok) this.sfx.voice(Math.min(2.2, 0.35 + text.length * 0.045), Math.max(0.15, Math.min(0.6, s.g)), s.pan, s.muffle);
    const far = s.g < 0.08;
    this.ui.subtitle(`<b>${who}:</b> ${far ? '<i>(где-то в доме)</i> ' : ''}${text}`, 3);
  }

  // ======================= ВЫБОР ПРЕДМЕТА ВЗГЛЯДОМ =======================
  updatePick() {
    const P = this.player, cam = this.camera;
    if (P.hidden) {
      this.pick = null;
      this.ui.setPrompt(P.hidden.kind === 'bed' ? 'Вылезти из-под кровати' : 'Выйти из укрытия');
      return;
    }
    const dir = this.tmp.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const o = cam.position;
    let best = null, bestScore = Infinity;
    const lenient = this.input.touchMode ? 0.11 : 0.05;
    for (const it of this.world.inter) {
      if (!this.canUse(it)) continue;
      const p = this.interPos(it);
      const vx = p.x - o.x, vy = p.y - o.y, vz = p.z - o.z;
      const dist = Math.hypot(vx, vy, vz);
      if (dist > it.range || dist < 0.05) continue;
      const cos = (vx * dir.x + vy * dir.y + vz * dir.z) / dist;
      if (cos < 0.5) continue;
      const ang = Math.acos(Math.min(1, cos));
      const allow = Math.atan(it.r / dist) + lenient;
      if (ang > allow) continue;
      const score = ang / allow + dist * 0.15;
      if (score >= bestScore) continue;
      // не через стену
      const pull = Math.min(0.2, dist * 0.3);
      if (rayBlocked(o.x, o.y, o.z, vx / dist, vy / dist, vz / dist, dist - pull)) continue;
      best = it; bestScore = score;
    }
    this.pick = best;
    this.ui.setPrompt(best ? this.label(best) : null);
  }

  interPos(it) {
    if (it.kind === 'item') return it.ref.mesh.getWorldPosition(it.pos);
    if (it.kind === 'container') {
      // позиция ручки следует за ящиком
      return it.pos;
    }
    return it.pos;
  }

  canUse(it) {
    const S = this.save;
    switch (it.kind) {
      case 'item': {
        const c = it.ref.spot.container;
        return !c || c.t > 0.6;
      }
      case 'knock': return it.ref.state === 'stand' || it.ref.state === 'lying';
      case 'padlock': return !S.locks.includes(it.ref.lock);
      case 'panel': return true;
      case 'hide': return true;
      default: return true;
    }
  }

  label(it) {
    const S = this.save;
    switch (it.kind) {
      case 'door': {
        const d = it.ref;
        if (d.locked) {
          if (d.id === 'basement') return S.inv.includes('basement') ? 'Отпереть подвал ключом' : 'Заперто (нужен ключ)';
          if (d.id === 'front') return this.frontOpenCount() === 3 ? 'Открыть дверь и бежать!' : `Заперто · снято замков: ${this.frontOpenCount()} из 3`;
          if (d.id === 'wake') return 'Заперто на кодовый замок';
          return 'Заперто';
        }
        return d.open ? 'Закрыть дверь' : 'Открыть дверь';
      }
      case 'container': {
        const c = it.ref;
        if (c.locked) return S.inv.includes('desk') ? 'Отпереть ящик ключиком' : 'Ящик заперт на ключ';
        return (c.open ? 'Закрыть ' : 'Открыть ') + c.label;
      }
      case 'item': {
        const id = it.ref.id;
        if (id === 'gascan') return 'Взять канистру';
        if (id.startsWith('key_')) return 'Взять ключ';
        return id.startsWith('N') ? 'Взять листок' : 'Взять записку';
      }
      case 'knock': return 'Взять ' + (KNOCK_NAMES[it.ref.kind] || 'предмет');
      case 'hide': return it.ref.kind === 'bed' ? 'Залезть под кровать' : 'Спрятаться внутри';
      case 'wakeBed': return S.papers.includes('K2') ? 'Залезть под кровать' : 'Заглянуть под кровать';
      case 'padlock': {
        const n = LOCKS[it.ref.lock].word.length;
        return `Кодовый замок · ${n} ${plural(n, ['буква', 'буквы', 'букв'])}`;
      }
      case 'panel': return S.gate ? 'Ворота открыты' : 'Пульт ворот · 6 букв';
      case 'car': return 'Сесть в машину';
      case 'fuel': return S.fuel ? 'Бак полон' : S.inv.includes('gascan') ? 'Залить бензин' : 'Лючок бензобака';
      case 'hint': return 'Осмотреть надпись';
      case 'lore': return 'Прочитать журнал';
      default: return 'Осмотреть';
    }
  }

  // ======================= ДЕЙСТВИЯ =======================
  use(it) {
    const S = this.save, P = this.player;
    switch (it.kind) {
      case 'door': return this.useDoor(it.ref);
      case 'container': return this.useContainer(it.ref);
      case 'item': return this.takeItem(it.ref);
      case 'knock': return this.pickKnock(it.ref);
      case 'hide': return this.toggleHide(it.ref);
      case 'wakeBed':
        if (!S.papers.includes('K2')) {
          P.crouch = true; this.ui.crouchState(true);
          this.k2Mesh.visible = false;
          this.foundPaper('paper', 'K2');
        } else this.toggleHide(this.world.hides.find((h) => h.id === 'h_wake'));
        return;
      case 'padlock': return this.openLock(it.ref.lock);
      case 'panel':
        if (S.gate) { this.ui.msg('Ворота уже открыты.'); return; }
        return this.openLock('gate');
      case 'car': return this.enterCar();
      case 'fuel': return this.useFuel();
      case 'hint': {
        const id = it.ref;
        this.sfx.paper();
        const fresh = !S.hints.includes(id);
        if (fresh) { S.hints.push(id); this.dirty = true; }
        this.openPaper('hint', id, fresh);
        return;
      }
      case 'lore':
        if (!S.lore.includes(it.ref)) { S.lore.push(it.ref); this.dirty = true; }
        this.sfx.paper();
        this.openPaper('lore', it.ref, false);
        return;
    }
  }

  frontOpenCount() { return ['front1', 'front2', 'front3'].filter((l) => this.save.locks.includes(l)).length; }

  useDoor(d) {
    const S = this.save, P = this.player;
    if (d.locked) {
      if (d.id === 'basement') {
        if (S.inv.includes('basement')) {
          d.locked = false; S.unlocked.push('basement'); this.dirty = true;
          this.sfx.unlock();
          this.ui.msg('Подвал отперт. Внизу должна быть его машина.', 'good');
          this.openDoor(d, false);
        } else { this.sfx.click(0.4); this.ui.msg('Заперто. Нужен ключ от подвала.'); }
        return;
      }
      if (d.id === 'front') {
        if (this.frontOpenCount() === 3) return this.escapeDoor();
        this.sfx.click(0.4);
        this.ui.msg(`Три кодовых замка: I, II, III. Открыто ${this.frontOpenCount()} из 3.`);
        return;
      }
      if (d.id === 'wake') { this.sfx.click(0.4); this.ui.msg('Дверь заперта на кодовый замок — 4 буквы.'); return; }
      return;
    }
    if (d.open) this.closeDoor(d);
    else this.openDoor(d, false);
    if (d.id === 'wake' && !this.first.wakeOut) {
      this.first.wakeOut = true;
      setTimeout(() => this.ui.subtitle('Тихо… Он где-то в доме.', 3), 600);
    }
  }

  openDoor(d, byTeacher) {
    if (d.open) return;
    d.open = true;
    const s = this.sfx.spatial(d.center.x, d.center.y, d.center.z, 1.2);
    this.sfx.creak(Math.min(0.7, s.g), s.pan, s.muffle);
    if (!byTeacher) this.noise(d.center.x, d.center.y, d.center.z, 6.5);
  }
  closeDoor(d) {
    if (!d.open) return;
    d.open = false;
    const s = this.sfx.spatial(d.center.x, d.center.y, d.center.z, 1.0);
    this.sfx.creak(Math.min(0.5, s.g * 0.8), s.pan, s.muffle);
    setTimeout(() => this.sfx.thud(0.25), 380);
    this.noise(d.center.x, d.center.y, d.center.z, 6.5);
  }

  useContainer(c) {
    const S = this.save;
    if (c.locked) {
      if (S.inv.includes('desk')) {
        c.locked = null;
        S.unlocked.push('desk'); this.dirty = true;
        this.sfx.unlock();
        this.ui.msg('Ящик стола отперт.', 'good');
      } else { this.sfx.click(0.4); this.ui.msg('Ящик заперт. Нужен маленький ключ.'); return; }
    }
    c.open = !c.open;
    this.sfx.creak(0.18, 0);
    this.noise(c.pos.x, c.pos.y, c.pos.z, 3);
  }

  takeItem(it) {
    const S = this.save;
    if (S.picked.includes(it.id)) return;
    if (it.id === 'gascan' && this.held) this.dropHeld();
    S.picked.push(it.id);
    it.mesh.parent && it.mesh.parent.remove(it.mesh);
    this.world.inter = this.world.inter.filter((i) => i !== it.inter);
    this.items = this.items.filter((x) => x !== it);
    this.dirty = true;
    if (ITEM_KEYS[it.id]) {
      const k = ITEM_KEYS[it.id];
      S.inv.push(k);
      this.sfx.pickup();
      this.ui.msg(`Найдено: <b>${ITEM_INFO[k].name}</b>. ${ITEM_INFO[k].desc}`, 'good', 4);
      if (k === 'gascan') this.player.heavy = true;
      this.refreshInv();
      this.persist();
      return;
    }
    if (it.id.startsWith('N')) this.foundPaper('cipher', it.id);
    else this.foundPaper('paper', it.id);
  }

  foundPaper(kind, id) {
    const S = this.save;
    if (!S.papers.includes(id)) S.papers.push(id);
    this.dirty = true;
    this.sfx.paper();
    this.persist();
    this.openPaper(kind, id, true);
  }

  openPaper(kind, id, fresh) {
    this.state = 'paper';
    this.input.exitLock();
    this.ui.setPrompt(null);
    this.input.keyHandler = (e) => {
      if (['Escape', 'KeyE', 'Enter', 'Space', 'Tab'].includes(e.code)) this.ui.paperClose && this.ui.paperClose();
      return true;
    };
    this.ui.showPaper(kind, id, () => {
      this.input.keyHandler = null;
      if (this.state !== 'paper') return;
      this.state = 'play';
      this.ensureLock();
      if (fresh && !this.first.notebook) {
        this.first.notebook = true;
        this.ui.msg(this.input.touchMode ? 'Записано в блокнот (кнопка «Блокнот» вверху).' : 'Записано в блокнот — открыть: <b>Tab</b>.', '', 4);
      }
    });
    this.paperKeyClose = true;
  }

  // ---------------- блокнот ----------------
  openNotebook(fromPause = false, fromLock = false) {
    if (fromLock) {
      this.returnTo = 'lock';
      this.ui.hide('ov-lock');
    } else this.returnTo = fromPause ? 'pause' : 'play';
    this.state = 'notebook';
    this.input.exitLock();
    this.ui.openNotebook();
    this.input.keyHandler = (e) => {
      if (e.code === 'Tab' || e.code === 'Escape' || e.code === 'KeyJ') { this.closeNotebook(); return true; }
      return false;
    };
  }
  closeNotebook() {
    this.ui.hide('ov-notebook');
    this.input.keyHandler = null;
    this.persist();
    const back = this.returnTo;
    this.returnTo = null;
    if (back === 'lock' && this.ui.lock) {
      this.state = 'lock';
      this.ui.show('ov-lock');
      this.input.keyHandler = (e) => this.ui.lockKeyEvent(e);
      return;
    }
    if (back === 'pause') { this.state = 'pause'; this.ui.show('ov-pause'); return; }
    this.state = 'play';
    this.ensureLock();
  }

  // ---------------- кодовые замки ----------------
  openLock(lockId) {
    if (this.save.locks.includes(lockId)) return;
    this.state = 'lock';
    this.lockFrom = this.player.seat ? 'car' : 'play';
    if (this.lockFrom === 'car') this.ui.hide('ov-car');
    this.input.exitLock();
    this.ui.setPrompt(null);
    this.ui.openLock(lockId, (word) => this.submitLock(lockId, word));
    this.input.keyHandler = (e) => this.ui.lockKeyEvent(e);
  }
  closeLock() {
    this.ui.hide('ov-lock');
    this.ui.lock = null;
    this.input.keyHandler = null;
    if (this.state === 'notebook') return;
    if (this.lockFrom === 'car' && this.player.seat) { this.state = 'car'; this.showCar(); return; }
    this.state = 'play';
    this.ensureLock();
  }
  submitLock(lockId, word) {
    const L = LOCKS[lockId], S = this.save;
    if (word === L.word) {
      this.ui.lockResult(true);
      this.sfx.unlock();
      S.locks.push(lockId);
      this.dirty = true;
      this.persist();
      setTimeout(() => {
        this.closeLock();
        this.onUnlocked(lockId);
      }, 900);
    } else {
      this.ui.lockResult(false);
      this.sfx.buzz();
      const p = this.lockPos(lockId);
      // первый (обучающий) замок пищит тише
      this.noise(p.x, p.y, p.z, lockId === 'wake' ? 12 : 26);
    }
  }
  lockPos(lockId) {
    const W = this.world;
    if (W.padlocks[lockId]) return W.padlocks[lockId].mesh.position;
    if (lockId === 'gate') return new THREE.Vector3(19.8, FY.B + 1.2, 10.2);
    return W.car.group.position;
  }
  onUnlocked(lockId) {
    const W = this.world, S = this.save;
    if (W.padlocks[lockId]) this.dropPadlock(W.padlocks[lockId]);
    if (lockId === 'wake') {
      W.doors.wake.locked = false;
      this.ui.msg('Замок открыт! Дверь больше не заперта. Двигайся тихо.', 'good', 4);
    } else if (lockId.startsWith('front')) {
      const n = this.frontOpenCount();
      if (n === 3) this.ui.msg('Все три замка сняты! Открой дверь — и беги!', 'good', 5);
      else this.ui.msg(`Замок снят. Осталось ${3 - n} из 3.`, 'good');
    } else if (lockId === 'gate') {
      this.openGate();
    } else if (lockId === 'ignition') {
      this.ui.msg('Код зажигания принят.', 'good');
    }
  }
  dropPadlock(pl) {
    const m = pl.mesh;
    const y0 = m.position.y;
    const floorY = groundAt(m.position.x, m.position.z + 0.3, y0) || 0;
    let t = 0;
    const tick = () => {
      t += 0.016;
      m.position.y = Math.max(floorY + 0.05, y0 - 4.9 * t * t);
      m.rotation.z += 0.2;
      if (m.position.y > floorY + 0.05) requestAnimationFrame(tick);
      else { this.sfx.clank(0.35); setTimeout(() => { m.visible = false; m.position.y = y0; m.rotation.z = 0; }, 1500); }
    };
    tick();
  }
  openGate() {
    const W = this.world, S = this.save;
    S.gate = true; this.dirty = true;
    W.gate.open = true;
    W.gate.led.material = M.panelLed;
    const s = this.sfx.spatial(20, FY.B + 1.3, 7, 1.4);
    this.sfx.motor(4.5, Math.max(0.25, s.g), s.pan, s.muffle);
    this.noise(19, FY.B, 7, 40);
    this.ui.msg('Ворота поползли вверх… Грохот на весь дом!', 'bad', 4);
  }

  // ---------------- укрытия ----------------
  toggleHide(h) {
    const P = this.player, T = this.teacher;
    if (!h) return;
    h.anim = { t: 0 };
    this.sfx.creak(0.25, 0);
    if (P.hidden === h) {
      P.hidden = null;
      P.x = h.exit.x; P.z = h.exit.z; P.y = groundAt(h.exit.x, h.exit.z, h.exit.y + 0.3);
      P.yaw = h.yaw + Math.PI;
      P.crouch = h.kind === 'bed';
      this.ui.crouchState(P.crouch);
      this.noise(P.x, P.y, P.z, 3);
      return;
    }
    if (this.held) this.dropHeld();
    P.hidden = h;
    P.yaw = h.yaw; P.pitch = h.kind === 'bed' ? 0.05 : -0.05;
    P.x = h.exit.x; P.z = h.exit.z;
    if (T.state === 'chase' && (T.canSee || T.lostT < 0.6)) T.sawHide = h;
    this.noise(h.pos.x, h.pos.y, h.pos.z, 3);
    if (!this.first.hide) { this.first.hide = true; this.ui.msg('Ты спрятался. Если он не видел — пройдёт мимо.'); }
  }

  // ---------------- бутылки и т.п. ----------------
  pickKnock(k) {
    if (this.player.heavy) { this.ui.msg('Руки заняты канистрой — бросать неудобно.'); }
    if (this.held) this.dropHeld();
    k.state = 'held';
    k.group.visible = false;
    this.setHeld(k);
    this.sfx.click(0.25);
    if (!this.first.held) { this.first.held = true; this.ui.msg(this.input.touchMode ? 'Кнопка «Бросить» — швырнуть подальше, чтобы отвлечь его.' : '<b>G</b> или <b>ПКМ</b> — бросить подальше, чтобы отвлечь его.', '', 5); }
  }
  setHeld(k) {
    this.held = k;
    this.heldView.clear();
    if (k) {
      const isGlass = k.mat === 'glass';
      const geo = isGlass ? new THREE.CylinderGeometry(0.035, 0.04, 0.2, 10) : new THREE.CylinderGeometry(0.045, 0.045, 0.13, 10);
      const m = new THREE.Mesh(geo, isGlass ? M.glass : M.metal);
      m.rotation.z = 0.2; m.rotation.x = 0.3;
      this.heldView.add(m);
    }
    this.refreshInv();
  }
  dropHeld() {
    const k = this.held; if (!k) return;
    const P = this.player;
    k.x = P.x + Math.sin(P.yaw) * -0.4; k.z = P.z + Math.cos(P.yaw) * -0.4;
    k.y = groundAt(k.x, k.z, P.y + 0.3);
    if (k.y === -Infinity) { k.x = P.x; k.z = P.z; k.y = P.y; }
    k.group.position.set(k.x, k.y, k.z);
    k.group.quaternion.identity();
    k.group.visible = true;
    k.state = 'stand';
    k.inter.pos.set(k.x, k.y + k.h / 2, k.z);
    this.setHeld(null);
  }
  throwHeld() {
    const k = this.held; if (!k) return;
    this.setHeld(null);
    const cam = this.camera;
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const p = cam.position.clone().addScaledVector(dir, 0.4);
    k.group.visible = true;
    k.group.position.copy(p);
    k.state = 'flying';
    const ceil = FY[this.player.floor] + 2.92;
    this.projectiles.push({ k, x: p.x, y: p.y, z: p.z, vx: dir.x * 10, vy: dir.y * 10 + 2, vz: dir.z * 10, spin: rand(-12, 12), ceil });
    this.sfx.click(0.2);
  }
  updateProjectiles(dt) {
    for (const pr of this.projectiles.slice()) {
      const steps = 4;
      let hit = false;
      for (let i = 0; i < steps && !hit; i++) {
        const h = dt / steps;
        pr.vy -= 9.8 * h;
        const nx = pr.x + pr.vx * h, ny = pr.y + pr.vy * h, nz = pr.z + pr.vz * h;
        for (const c of colliders) {
          if (c.off) continue;
          if (nx > c.minX - 0.04 && nx < c.maxX + 0.04 && nz > c.minZ - 0.04 && nz < c.maxZ + 0.04 && ny > c.minY && ny < c.maxY) { hit = true; break; }
        }
        const g = groundAt(nx, nz, pr.y + 0.3);
        if (ny <= g) hit = true;
        if (!hit) {
          pr.x = nx; pr.z = nz;
          if (ny > pr.ceil) { pr.y = pr.ceil; pr.vy = -Math.abs(pr.vy) * 0.3; } else pr.y = ny;
        }
      }
      pr.k.group.position.set(pr.x, pr.y, pr.z);
      pr.k.group.rotation.x += pr.spin * dt;
      if (hit) {
        this.projectiles.splice(this.projectiles.indexOf(pr), 1);
        const k = pr.k;
        const g = groundAt(pr.x, pr.z, pr.y + 0.3);
        k.x = pr.x; k.z = pr.z; k.y = g === -Infinity ? pr.y : g;
        this.landKnock(k, 20);
      }
    }
  }

  updateKnocks(dt) {
    const P = this.player;
    for (const k of this.world.knocks) {
      if (k.state === 'stand' && !P.crouch && !P.hidden && !P.seat && P.speed > 1.6) {
        const dx = k.x - P.x, dz = k.z - P.z;
        const reach = P.r + k.r + 0.1;
        if (dx * dx + dz * dz < reach * reach && k.y < P.y + 1.3 && k.y > P.y - 0.4) this.knockOver(k, dx, dz);
      }
      if (k.anim) {
        const a = k.anim;
        a.t += dt;
        const tilt = Math.min(1, a.t / 0.3);
        a.vy -= 9.8 * dt;
        a.y = Math.max(a.floorY, a.y + a.vy * dt);
        a.x += a.dx * dt * 0.9; a.z += a.dz * dt * 0.9;
        k.group.position.set(a.x, a.y, a.z);
        k.group.quaternion.setFromAxisAngle(a.axis, tilt * Math.PI / 2).multiply(a.base);
        if (a.y <= a.floorY + 0.001 && a.t > 0.25) {
          k.anim = null;
          k.x = a.x; k.y = a.floorY; k.z = a.z;
          this.landKnock(k, k.mat === 'glass' ? 17 : 14, true);
        }
      }
    }
  }
  knockOver(k, dx, dz) {
    const l = Math.hypot(dx, dz) || 1;
    const nx = dx / l, nz = dz / l;
    const fy = groundAt(k.x + nx * 0.35, k.z + nz * 0.35, k.y + 0.05);
    k.state = 'falling';
    k.anim = {
      t: 0, x: k.x, y: k.y, z: k.z, vy: 0.5, dx: nx, dz: nz,
      floorY: fy === -Infinity ? k.y : fy,
      axis: new THREE.Vector3(nz, 0, -nx).normalize(),
      base: k.group.quaternion.clone(),
    };
    this.save.knocks++;
    if (!this.first.knock) { this.first.knock = true; setTimeout(() => this.ui.msg('Осторожно! Шум привлекает Учителя. Пригнись (C), чтобы не задевать вещи.', 'bad', 5), 400); }
  }
  landKnock(k, radius, fell = false) {
    const s = this.sfx.spatial(k.x, k.y, k.z, 1.3);
    if (k.mat === 'glass') {
      this.sfx.glass(Math.min(1, s.g), s.pan, s.muffle);
      k.state = 'broken';
      k.group.visible = false;
      const g = new THREE.Group();
      for (let i = 0; i < 6; i++) {
        const sh = new THREE.Mesh(boxGeo(rand(0.02, 0.06), 0.005, rand(0.02, 0.05)), M.shard);
        sh.position.set(k.x + rand(-0.2, 0.2), k.y + 0.003, k.z + rand(-0.2, 0.2));
        sh.rotation.y = rand(0, 6);
        g.add(sh);
      }
      this.scene.add(g);
      k.shards = g;
    } else {
      this.sfx.clank(Math.min(1, s.g), s.pan, s.muffle);
      k.state = 'lying';
      if (!fell) {
        k.group.position.set(k.x, k.y + 0.05, k.z);
        k.group.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
      }
    }
    k.inter.pos.set(k.x, k.y + 0.08, k.z);
    this.dirty = true;
    this.noise(k.x, k.y, k.z, radius);
  }

  // ---------------- машина ----------------
  useFuel() {
    const S = this.save;
    if (S.fuel) { this.ui.msg('Бак уже полон.'); return; }
    if (!S.inv.includes('gascan')) { this.ui.msg('Бак пуст. Нужна канистра с бензином.'); return; }
    S.fuel = true;
    S.inv = S.inv.filter((i) => i !== 'gascan');
    this.player.heavy = false;
    this.refreshInv();
    this.sfx.pour();
    this.noise(this.world.car.fuelPos.x, FY.B, this.world.car.fuelPos.z, 7);
    this.ui.msg('Бензин залит. Бак полный.', 'good');
    this.dirty = true; this.persist();
  }
  enterCar() {
    const P = this.player, car = this.world.car;
    if (this.held) this.dropHeld();
    P.seat = { eye: car.seat, yaw: -Math.PI / 2 };
    P.yaw = -Math.PI / 2; P.pitch = -0.05;
    P.hidden = null;
    this.sfx.thud(0.3);
    this.state = 'car';
    this.input.exitLock();
    this.showCar();
  }
  showCar() {
    const S = this.save;
    const st = { hasKey: S.inv.includes('car'), keyIn: S.keyIn, fuel: S.fuel, ignition: S.locks.includes('ignition'), gate: S.gate };
    const acts = [];
    if (!st.keyIn && st.hasKey) acts.push({ label: 'Вставить ключ', main: true, fn: () => { S.keyIn = true; S.inv = S.inv.filter((i) => i !== 'car'); this.refreshInv(); this.sfx.click(0.5); this.dirty = true; this.showCar(); } });
    if (!st.ignition) acts.push({ label: 'Ввести код зажигания', fn: () => { if (!S.keyIn) { this.ui.msg('Сначала вставь ключ.'); return; } this.openLock('ignition'); } });
    acts.push({ label: 'Завести мотор', main: st.keyIn && st.ignition && st.fuel && st.gate, fn: () => this.tryStart() });
    acts.push({ label: 'Выйти из машины', fn: () => this.exitCar() });
    this.ui.car(st, acts);
  }
  exitCar() {
    const P = this.player, car = this.world.car;
    this.ui.hide('ov-car');
    P.seat = null;
    P.x = car.doorPos.x; P.z = car.doorPos.z - 0.35; P.y = FY.B;
    this.state = 'play';
    this.ensureLock();
  }
  tryStart() {
    const S = this.save;
    if (!S.keyIn) { this.ui.msg('Нет ключа в замке зажигания.'); return; }
    if (!S.locks.includes('ignition')) { this.ui.msg('Зажигание заблокировано кодом.'); return; }
    if (!S.gate) { this.ui.msg('Ворота закрыты! Сначала открой их пультом на стене.', 'bad'); return; }
    if (!S.fuel) {
      this.sfx.engine(false);
      this.noise(16.4, FY.B, 7, 28);
      this.ui.msg('Мотор чихнул и заглох — бак пуст! А шум был на весь дом…', 'bad', 4);
      return;
    }
    this.sfx.engine(true);
    this.ui.hide('ov-car');
    this.state = 'ending';
    this.ending = { how: 'car', t: 0 };
  }

  // ======================= ПОИМКА =======================
  onCaught(fromHide) {
    if (!this.worldRuns() || this.state === 'catch') return;
    const P = this.player, T = this.teacher;
    for (const id of ['ov-lock', 'ov-car', 'ov-notebook', 'ov-paper']) this.ui.hide(id);
    this.ui.lock = null;
    this.input.keyHandler = null;
    this.returnTo = null;
    if (P.hidden) { const h = P.hidden; P.hidden = null; P.x = h.exit.x; P.z = h.exit.z; P.y = groundAt(h.exit.x, h.exit.z, h.exit.y + 0.3); }
    if (P.seat) { const car = this.world.car; P.seat = null; P.x = car.doorPos.x; P.z = car.doorPos.z - 0.35; P.y = FY.B; }
    if (this.held) this.dropHeld();
    P.crouch = false; this.ui.crouchState(false);
    this.state = 'catch';
    this.input.exitLock();
    this.ui.setPrompt(null);
    T.state = 'catch'; T.frozen = true; T.speed = 0; T.sawHide = null;
    // Учитель вплотную перед игроком
    const ang = Math.atan2(T.x - P.x, T.z - P.z);
    T.x = P.x + Math.sin(ang) * 0.95; T.z = P.z + Math.cos(ang) * 0.95; T.y = P.y;
    T.heading = Math.atan2(P.x - T.x, P.z - T.z);
    T.syncModel(0.016);
    this.sfx.gasp();
    this.sfx.setChase(false);
    this.sfx.voice(0.9, 0.7);
    this.ui.subtitle('<b>Учитель:</b> К ДОСКЕ!', 2.5);
    P.shake = 1;
    const nz = () => (Math.random() < 0.5 ? -1 : 1) * randi(1, 9);
    const m = [[nz(), nz()], [nz(), nz()]];
    this.catchData = { m, det: m[0][0] * m[1][1] - m[0][1] * m[1][0], t: CATCH_SECONDS, shown: false, delay: 1.0, lastSec: CATCH_SECONDS, answered: false };
    this.persist();
  }
  updateCatch(dt) {
    const P = this.player, T = this.teacher, c = this.catchData;
    this.input.takeLook();
    P.lookAtPoint(T.x, T.y + 1.95, T.z, Math.min(1, dt * 8));
    P.applyCamera();
    T.anim.t += dt;
    T.anim.reach = 1;
    T.syncModel(dt);
    if (!c || c.answered) return;
    if (!c.shown) {
      c.delay -= dt;
      if (c.delay <= 0) {
        c.shown = true;
        this.sfx.chalk();
        this.ui.openCatch(c.m, CATCH_SECONDS, (v) => this.catchAnswer(v));
        this.input.keyHandler = (e) => this.ui.catchKeyEvent(e);
      }
      return;
    }
    c.t -= dt;
    this.ui.catchTime(c.t, CATCH_SECONDS);
    const sec = Math.ceil(c.t);
    if (sec < c.lastSec) { c.lastSec = sec; this.sfx.tick(sec <= 5); if (sec <= 5) this.sfx.heartbeat(0.5); }
    if (c.t <= 0) this.catchFail(null);
  }
  catchAnswer(v) {
    const c = this.catchData;
    if (!c || c.answered) return;
    if (v === c.det) {
      c.answered = true;
      this.ui.hide('ov-catch');
      this.input.keyHandler = null;
      this.sfx.ok2();
      this.sfx.stunHit();
      const T = this.teacher, P = this.player;
      T.frozen = false;
      T.stun(10);
      this.save.escapes++;
      this.dirty = true;
      // отталкиваемся
      const ang = Math.atan2(P.x - T.x, P.z - T.z);
      const st = { x: P.x, y: P.y, z: P.z };
      moveAgent(st, Math.sin(ang) * 0.7, Math.cos(ang) * 0.7, P.r, 1.75);
      P.x = st.x; P.z = st.z; P.y = st.y;
      this.ui.msg(`Верно: det = ${c.det}. Учитель оглушён — беги!`, 'good', 4);
      this.ui.subtitle('<b>Учитель:</b> Ааргх… Невозможно!', 2.5);
      this.state = 'play';
      this.ensureLock();
      this.catchData = null;
      this.persist();
    } else this.catchFail(v);
  }
  catchFail(v) {
    const c = this.catchData;
    if (!c || c.answered) return;
    c.answered = true;
    this.ui.hide('ov-catch');
    this.input.keyHandler = null;
    this.state = 'scare';
    const ov = document.getElementById('ov-scare');
    ov.classList.remove('hidden', 'go');
    void ov.offsetWidth;
    ov.classList.add('go');
    this.sfx.scream();
    this.player.shake = 2;
    const S = this.save;
    S.lives = Math.max(0, S.lives - 1);
    S.deaths += 1;
    S.pos = null;
    const over = S.lives <= 0;
    const [[a, b], [cc, d]] = c.m;
    const f = (x) => (x < 0 ? `(−${-x})` : x);
    const text = `Правильный ответ: ${f(a)}·${f(d)} − ${f(b)}·${f(cc)} = <b>${String(c.det).replace('-', '−')}</b>` + (v === null ? '' : `<br>Твой ответ: ${String(v).replace('-', '−')}`);
    if (over) {
      // пять поимок — игра окончена, сохранение стирается
      S.finished = true;
      clearSave();
    } else {
      this.dirty = true;
      this.persist();
    }
    setTimeout(() => {
      ov.classList.add('hidden');
      ov.classList.remove('go');
      this.ui.hud(false);
      this.ui.setLives(S.lives);
      if (over) this.gameOver(text, v === null);
      else {
        this.state = 'dead';
        this.ui.dead({ timeout: v === null, text, lives: S.lives, note: S.lives === 1 ? 'Осталась последняя жизнь. Ещё одна ошибка — и урок окончен.' : '' });
      }
    }, 1500);
  }

  gameOver(text, timeout) {
    const S = this.save;
    this.state = 'gameover';
    this.sfx.setChase(false);
    this.sfx.stopAmbience();
    this.overDiff = S.diff;
    const ciphers = (S.hints.includes('door') ? 1 : 0) + ['N1', 'N2', 'N3', 'N4', 'N5'].filter((n) => S.papers.includes(n)).length;
    this.ui.gameOver(text, timeout, [
      ['Сложность', this.diff.label],
      ['Время в доме', fmtTime(S.time)],
      ['Найдено шифров', `${ciphers} из 6`],
      ['Открыто замков', `${S.locks.length} из 6`],
      ['Вырвался у доски', `${S.escapes} ${plural(S.escapes, ['раз', 'раза', 'раз'])}`],
    ]);
  }
  restartAfterOver() {
    this.ui.hide('ov-over');
    this.newGame(this.overDiff || 'normal');
  }
  wakeUp() {
    this.ui.hide('ov-dead');
    this.spawnAtBed();
    this.placeTeacherFar(7);
    this.catchData = null;
    this.beginPlay(true);
    this.ui.wakeEffect();
    setTimeout(() => this.ui.subtitle('Опять эта комната… Всё, что нашёл, — при мне.', 3.5), 1300);
  }

  // ======================= ОПАСНОСТЬ, ЗВУКИ =======================
  updateDanger(dt) {
    const P = this.player, T = this.teacher;
    const same = Math.abs(T.y - P.y) < 1.6;
    const d = Math.hypot(T.x - P.x, T.z - P.z);
    let danger = 0;
    if (T.state === 'chase') danger = 1;
    else if (same) danger = clamp(1 - (d - 2) / 9, 0, 0.8);
    this.ui.red(danger > 0.15 ? danger * (0.25 + 0.1 * Math.sin(performance.now() / 180)) : 0);
    this.ui.eye(T.canSee && T.state === 'chase');
    this.ui.stamina(P.stamina, P.sprinting || P.stamina < 0.98);
    if (danger > 0.2) {
      this.hbT -= dt;
      if (this.hbT <= 0) { this.hbT = 1.15 - danger * 0.7; this.sfx.heartbeat(0.25 + danger * 0.35); }
    }
    if (T.state === 'chase') { this.chaseOffT = 0; this.sfx.setChase(true); }
    else { this.chaseOffT += dt; if (this.chaseOffT > 2.5) this.sfx.setChase(false); }
    this.distantT -= dt;
    if (this.distantT <= 0) { this.distantT = rand(9, 22); this.sfx.distant(); }
  }
  onChaseStart() {
    this.say('Учитель', pick(['Попался!', 'Не бегать в коридоре!', 'Вот ты где…', 'Урок ещё не окончен!', 'К доске!']));
    this.player.shake = Math.max(this.player.shake, 0.4);
  }
  onChaseLost() { this.say('Учитель', pick(['Где ты прячешься?..', 'Я всё равно тебя найду.', 'Выходи. Будет только хуже.'])); }
  teacherStep(T) {
    const s = this.sfx.spatial(T.x, T.y + 0.1, T.z, 1.5);
    const blocked = !segClear(T.x, T.z, this.player.x, this.player.z, Math.min(T.y, this.player.y) + 1.0, Math.max(T.y, this.player.y) + 1.5, 0, { sightOnly: true });
    this.sfx.step(Math.min(0.9, s.g * (T.state === 'chase' ? 1.3 : 1)), s.pan, true, s.muffle || blocked);
  }
  teacherHum() {
    const T = this.teacher;
    const s = this.sfx.spatial(T.x, T.y + 1.8, T.z, 1.2);
    if (s.g > 0.02) this.sfx.hum(Math.min(0.45, s.g), s.pan, s.muffle);
  }

  // ======================= АНИМАЦИИ =======================
  animate(dt) {
    const W = this.world;
    for (const d of Object.values(W.doors)) {
      const target = d.open ? 1 : 0;
      if (d.t !== target) {
        d.t += Math.sign(target - d.t) * dt * 2.6;
        d.t = clamp(d.t, 0, 1);
        this.animDoor(d, d.t);
      }
    }
    for (const c of Object.values(W.containers)) {
      const target = c.open ? 1 : 0;
      if (c.t !== target) {
        c.t = clamp(c.t + Math.sign(target - c.t) * dt * 3.2, 0, 1);
        this.animContainer(c);
      }
    }
    for (const h of W.hides) {
      if (!h.anim) continue;
      h.anim.t += dt;
      const a = Math.sin(Math.min(1, h.anim.t / 0.55) * Math.PI) * 1.2;
      for (const dr of h.doors) dr.g.rotation.y = dr.side * a;
      if (h.anim.t > 0.55) { for (const dr of h.doors) dr.g.rotation.y = 0; h.anim = null; }
    }
    const g = W.gate;
    if (g.open && g.t < 1) {
      g.t = Math.min(1, g.t + dt / 4.2);
      g.group.position.y = FY.B + g.t * 2.45;
      if (g.t > 0.75) g.col.off = true;
    }
  }
  animDoor(d, t) {
    const e = t * t * (3 - 2 * t);
    d.pivot.rotation.y = d.closedYaw + d.delta * e;
    const b = t > 0.5 ? d.openBox : d.closedBox;
    d.col.minX = b.minX; d.col.maxX = b.maxX; d.col.minZ = b.minZ; d.col.maxZ = b.maxZ;
    d.col.sight = t < 0.5;
  }
  animContainer(c) {
    const e = c.t * c.t * (3 - 2 * c.t);
    if (c.kind === 'drawer') c.group.position.z = c.base + c.dist * e;
    else if (c.kind === 'hinge') c.group.rotation.y = c.angle * e;
    else if (c.kind === 'lid') c.group.rotation.x = c.angle * e;
    for (const it of this.items) if (it.spot.container === c) it.mesh.visible = c.t > 0.15;
  }

  // ======================= ПОБЕГ =======================
  escapeDoor() {
    const d = this.world.doors.front;
    d.locked = false;
    this.openDoor(d, true);
    this.state = 'ending';
    this.ending = { how: 'door', t: 0 };
    this.input.exitLock();
    this.sfx.setChase(false);
  }
  updateEnding(dt) {
    const E = this.ending, P = this.player;
    E.t += dt;
    this.input.takeLook();
    if (E.how === 'door') {
      if (E.t > 0.6) { P.z -= dt * 2.2; P.x += (10 - P.x) * Math.min(1, dt * 3); P.y = Math.max(P.y, 0); }
      P.lookAtPoint(10, 1.5, -6, dt * 2);
      P.applyCamera();
      if (E.t > 1.6 && !E.faded) { E.faded = true; this.ui.fade(true); }
    } else {
      const car = this.world.car;
      if (E.t > 1.6) {
        if (!E.rev) { E.rev = true; this.sfx.engineRev(); }
        E.v = (E.v || 0) + dt * 4.5;
        car.group.position.x += E.v * dt;
        if (car.group.position.x > 20) car.group.position.y = FY.B + Math.min(3.2, (car.group.position.x - 20) * 0.35);
      }
      const s = car.group.position;
      this.camera.position.set(s.x - 0.2, s.y + 1.25, s.z - 0.38);
      this.camera.rotation.set(-0.03, -Math.PI / 2, 0);
      if (E.t > 3.4 && !E.faded) { E.faded = true; this.ui.fade(true); }
    }
    if (E.t > (E.how === 'door' ? 3.4 : 5.4) && !E.done) {
      E.done = true;
      this.sfx.stopEngine();
      this.finish(E.how);
    }
  }
  finish(how) {
    const S = this.save;
    S.finished = true;
    clearSave();
    this.ui.hud(false);
    this.sfx.stopAmbience();
    this.ui.end(how, [
      ['Путь', how === 'car' ? 'На машине Учителя' : 'Через парадную дверь'],
      ['Сложность', this.diff.label],
      ['Время в доме', fmtTime(S.time)],
      ['Проиграл у доски', `${S.deaths} ${plural(S.deaths, ['раз', 'раза', 'раз'])}`],
      ['Вырвался у доски', `${S.escapes} ${plural(S.escapes, ['раз', 'раза', 'раз'])}`],
      ['Шумных падений', `${S.knocks}`],
      ['Жизней осталось', `${S.lives} из ${LIVES}`],
    ]);
    setTimeout(() => this.ui.fade(false), 400);
  }

  refreshInv() {
    this.ui.setInv(this.save ? this.save.inv : [], this.held);
  }
}

const game = new Game();
game.boot().catch((e) => {
  console.error(e);
  const t = document.getElementById('load-text');
  if (t) t.textContent = 'Ошибка запуска: ' + e.message;
});
