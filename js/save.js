// Сохранение прогресса в localStorage (автосейв после каждого события).
const KEY = 'matrixGranny.save.v1';
const SKEY = 'matrixGranny.settings.v1';

export function newSave(diff = 'normal') {
  return {
    v: 1,
    diff,
    seed: (Math.random() * 2 ** 31) | 0,
    placements: null, // spotId -> itemId
    picked: [],       // подобранные предметы
    inv: [],          // ключи/канистра
    papers: [],       // найденные записки: K2, K3, N1..N5
    hints: [],        // прочитанные надписи
    lore: [],
    locks: [],        // открытые замки
    unlocked: [],     // отпертые ключом: basement, desk
    fuel: false,
    keyIn: false,
    gate: false,
    lives: 5,
    deaths: 0,
    escapes: 0,
    knocks: 0,
    time: 0,
    pos: null,
    scratch: '',
    flash: false,
    finished: false,
    started: Date.now(),
  };
}

export function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.v === 1 && !s.finished) return s;
  } catch (e) { /* пусто */ }
  return null;
}

export function writeSave(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* приватный режим и т.п. */ }
}

export function clearSave() {
  try { localStorage.removeItem(KEY); } catch (e) { /* пусто */ }
}

export function loadSettings() {
  const def = { volume: 0.8, sens: 1, quality: 'auto' };
  try {
    const s = JSON.parse(localStorage.getItem(SKEY));
    return { ...def, ...(s || {}) };
  } catch (e) { return def; }
}

export function writeSettings(s) {
  try { localStorage.setItem(SKEY, JSON.stringify(s)); } catch (e) { /* пусто */ }
}
