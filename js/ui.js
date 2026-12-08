// DOM-интерфейс: HUD, блокнот, записки, кодовые замки, «к доске», машина, экраны.
import { LOCKS, PAPERS, HINTS, LORE, CIPHER_NOTES, ALPHA, K2INV, K3INV_ADJ, matrixHTML } from './data.js';
import { fmtTime, plural } from './util.js';

const $ = (id) => document.getElementById(id);

const keySvg = (c) => `<svg viewBox="0 0 32 32"><circle cx="9" cy="16" r="6" fill="none" stroke="${c}" stroke-width="3"/><path d="M15 16h14M24 16v5M28 16v4" stroke="${c}" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`;
export const ICON = {
  life: '<svg viewBox="0 0 24 24"><path d="M12 21s-8-5.2-8-11.1C4 6.6 6.4 4.5 9 4.5c1.6 0 2.5.8 3 1.6.5-.8 1.4-1.6 3-1.6 2.6 0 5 2.1 5 5.4C20 15.8 12 21 12 21z" fill="#c8261c" stroke="#2a0503" stroke-width="1"/></svg>',
  basement: keySvg('#d9c27a'),
  car: keySvg('#9fc6e8'),
  desk: keySvg('#d0d0c4'),
  gascan: '<svg viewBox="0 0 32 32"><rect x="6" y="9" width="17" height="19" rx="2" fill="#b01e14"/><path d="M9 9V5h9" stroke="#333" stroke-width="3" fill="none"/><path d="M23 12l5-5" stroke="#333" stroke-width="3"/></svg>',
  bottle: '<svg viewBox="0 0 32 32"><path d="M13 3h6v6l3 4v16H10V13l3-4z" fill="#5b7d6a" stroke="#2a3a30"/></svg>',
  can: '<svg viewBox="0 0 32 32"><rect x="9" y="6" width="14" height="21" rx="3" fill="#8a8f93" stroke="#444"/></svg>',
};
export const ITEM_INFO = {
  basement: { name: 'Ключ от подвала', short: 'подвал', icon: ICON.basement, desc: 'Тяжёлый ключ с биркой «ПОДВАЛ».' },
  car: { name: 'Ключ от машины', short: 'машина', icon: ICON.car, desc: 'Ключ зажигания с брелоком.' },
  desk: { name: 'Маленький ключик', short: 'ящик', icon: ICON.desk, desc: 'Подходит к ящику письменного стола.' },
  gascan: { name: 'Канистра бензина', short: 'бензин', icon: ICON.gascan, desc: 'Полная. Тяжёлая — с ней не побегаешь.' },
};

export class UI {
  constructor(game) {
    this.G = game;
    this.msgEl = $('msg');
    this.nbTab = 'mx';
    this.subT = null;
    this.bind();
  }

  bind() {
    const G = this.G;
    document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => {
      const ov = b.closest('.ov');
      if (ov.id === 'ov-notebook') G.closeNotebook();
      else { this.hide(ov.id); G.onOverlayClosed(ov.id); }
    }));
    $('btn-continue').onclick = () => G.continueGame();
    $('btn-new').onclick = () => { $('diff-warn').classList.toggle('hidden', !G.hasSave()); this.show('ov-diff'); };
    document.querySelectorAll('.diff-card').forEach((c) => c.addEventListener('click', () => { this.hide('ov-diff'); G.newGame(c.dataset.diff); }));
    $('btn-help').onclick = () => this.show('ov-help');
    $('btn-settings').onclick = () => this.openSettings();
    $('btn-resume').onclick = () => G.resume();
    $('btn-pause-book').onclick = () => { this.hide('ov-pause'); G.openNotebook(true); };
    $('btn-pause-help').onclick = () => this.show('ov-help');
    $('btn-pause-settings').onclick = () => this.openSettings();
    $('btn-tomenu').onclick = () => G.toMenu();
    $('btn-skip').onclick = () => G.skipIntro();
    $('btn-wake').onclick = () => G.wakeUp();
    $('btn-end-menu').onclick = () => G.toMenu();
    $('btn-over-again').onclick = () => G.restartAfterOver();
    $('btn-over-menu').onclick = () => G.toMenu();
    $('btn-click-resume').onclick = () => G.resume();
    document.querySelectorAll('.nb-tabs [data-tab]').forEach((b) => b.addEventListener('click', () => { this.nbTab = b.dataset.tab; this.renderNotebook(); }));
    $('lock-cancel').onclick = () => G.closeLock();
    $('lock-book').onclick = () => G.openNotebook(false, true);
    const vol = $('set-volume'), sens = $('set-sens'), q = $('set-quality');
    vol.oninput = () => G.applySettings({ volume: +vol.value });
    sens.oninput = () => G.applySettings({ sens: +sens.value });
    q.onchange = () => G.applySettings({ quality: q.value });
  }

  show(id) {
    if (id !== 'ov-resume') $('ov-resume').classList.add('hidden');
    $(id).classList.remove('hidden');
  }
  hide(id) { $(id).classList.add('hidden'); }
  isOpen(id) { return !$(id).classList.contains('hidden'); }

  openSettings() {
    const s = this.G.settings;
    $('set-volume').value = s.volume;
    $('set-sens').value = s.sens;
    $('set-quality').value = s.quality;
    this.show('ov-settings');
  }

  loading(p, text) {
    $('load-bar').style.width = Math.round(p * 100) + '%';
    if (text) $('load-text').textContent = text;
  }

  menu(save) {
    $('btn-continue').classList.toggle('hidden', !save);
    $('save-info').textContent = save
      ? `Сохранение: ${save.diff === 'nightmare' ? 'Кошмар' : 'Нормально'} · в игре ${fmtTime(save.time)} · жизней ${save.lives}`
      : '';
    this.show('ov-menu');
  }

  // ---------------- HUD ----------------
  hud(on) {
    $('hud').classList.toggle('hidden', !on);
    $('touch').classList.toggle('hidden', !on || !this.G.input.touchMode);
    document.body.classList.toggle('touch', this.G.input.touchMode);
  }
  setLives(n) {
    $('lives').innerHTML = Array.from({ length: 5 }, (_, i) => `<span class="life ${i < n ? '' : 'lost'}">${ICON.life}</span>`).join('');
  }
  setInv(inv, held) {
    let h = inv.map((k) => `<div class="inv-item" title="${ITEM_INFO[k].name}">${ITEM_INFO[k].icon}<small>${ITEM_INFO[k].short}</small></div>`).join('');
    if (held) h += `<div class="inv-item held">${held.mat === 'metal' ? ICON.can : ICON.bottle}<small>в руке</small></div>`;
    $('inv').innerHTML = h;
    $('tb-throw').classList.toggle('hidden', !held);
  }
  setPrompt(text) {
    const el = $('prompt');
    const touch = this.G.input.touchMode;
    if (!text) { el.textContent = ''; $('cross').classList.remove('on'); $('tb-act').classList.remove('ready'); $('tb-act').innerHTML = '<span>Действие</span>'; return; }
    el.innerHTML = touch ? text : `<kbd>E</kbd>${text}`;
    $('cross').classList.add('on');
    $('tb-act').classList.add('ready');
    $('tb-act').innerHTML = `<span>${text.length > 22 ? text.slice(0, 20) + '…' : text}</span>`;
  }
  msg(text, kind = '', dur = 3.2) {
    const d = document.createElement('div');
    d.className = 'msg ' + kind;
    d.innerHTML = text;
    this.msgEl.appendChild(d);
    while (this.msgEl.children.length > 3) this.msgEl.firstChild.remove();
    setTimeout(() => d.classList.add('out'), dur * 1000);
    setTimeout(() => d.remove(), dur * 1000 + 700);
  }
  subtitle(html, dur = 3) {
    $('subtitle').innerHTML = html;
    clearTimeout(this.subT);
    this.subT = setTimeout(() => { $('subtitle').innerHTML = ''; }, dur * 1000);
  }
  stamina(v, show) {
    const el = $('stamina');
    el.classList.toggle('show', show);
    el.classList.toggle('low', v < 0.25);
    el.firstElementChild.style.width = Math.round(v * 100) + '%';
  }
  eye(on) { $('eye').classList.toggle('on', on); }
  red(v) { $('redpulse').style.opacity = v.toFixed(2); }
  fade(on) { $('fade').classList.toggle('on', on); }
  flashState(on) { $('tb-flash').classList.toggle('lit', on); }
  crouchState(on) { $('tb-crouch').classList.toggle('on', on); }
  wakeEffect() {
    const lids = $('lids');
    lids.className = 'closed';
    void lids.offsetWidth;
    lids.className = 'opening';
    const v = $('view');
    v.classList.remove('blur-wake'); void v.offsetWidth; v.classList.add('blur-wake');
    setTimeout(() => { lids.className = ''; }, 2700);
  }

  // ---------------- блокнот ----------------
  openNotebook() { this.renderNotebook(); this.show('ov-notebook'); }
  renderNotebook() {
    const S = this.G.save;
    document.querySelectorAll('.nb-tabs [data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === this.nbTab));
    const page = $('nb-page');
    const t = this.nbTab;
    let h = '';
    if (t === 'mx') {
      h += '<div class="nb-section"><h4>Ключи для расшифровки</h4>';
      const keys = [];
      if (S.papers.includes('K2')) keys.push(`<div class="nb-entry"><div class="lbl">K₂⁻¹<small>для замка 2×2</small></div>${matrixHTML(K2INV)}</div>`);
      if (S.papers.includes('K3')) keys.push(`<div class="nb-entry"><div class="lbl">K₃⁻¹<small>для шифров в 3 столбца</small></div>${matrixHTML(K3INV_ADJ, '⅓')}</div>`);
      h += keys.length ? keys.join('') : '<p class="nb-empty">Пока пусто. Прошлые пленники что-то прятали в комнате, где ты очнулся…</p>';
      h += '</div><div class="nb-section"><h4>Шифры</h4>';
      const rows = [];
      const status = (lockId) => S.locks.includes(lockId) ? `<span class="solved">✓ ${LOCKS[lockId].word}</span>` : '';
      if (S.hints.includes('door')) rows.push(`<div class="nb-entry"><div class="lbl">${LOCKS.wake.short}<small>нацарапано на стене</small></div>${matrixHTML(LOCKS.wake.cipher)}${status('wake')}</div>`);
      for (const n of ['N1', 'N2', 'N3', 'N4', 'N5']) {
        if (!S.papers.includes(n)) continue;
        const lk = CIPHER_NOTES[n].lock;
        rows.push(`<div class="nb-entry"><div class="lbl">${LOCKS[lk].short}<small>листок Учителя</small></div>${matrixHTML(LOCKS[lk].cipher)}${status(lk)}</div>`);
      }
      h += rows.length ? rows.join('') : '<p class="nb-empty">Шифров пока нет.</p>';
      h += '</div>';
      if (S.hints.includes('rule')) h += `<div class="nb-section"><h4>Как расшифровать</h4><div class="nb-hint">${esc(HINTS.rule.text)}</div></div>`;
    } else if (t === 'notes') {
      const list = S.hints.filter((id) => id !== 'alpha' && id !== 'door').map((id) => `<div class="nb-hint"><b>${HINTS[id].title}</b>${esc(HINTS[id].text)}</div>`);
      for (const p of ['K2', 'K3']) if (S.papers.includes(p)) list.push(`<div class="nb-hint"><b>${PAPERS[p].title}</b>${esc(PAPERS[p].text)} ${PAPERS[p].sign}</div>`);
      for (const n of ['N1', 'N2', 'N3', 'N4', 'N5']) if (S.papers.includes(n)) list.push(`<div class="nb-hint"><b>Листок Учителя · ${LOCKS[CIPHER_NOTES[n].lock].short}</b>${esc(CIPHER_NOTES[n].text)}</div>`);
      for (const l of S.lore) list.push(`<div class="nb-hint"><b>${LORE[l].title}</b>${esc(LORE[l].text)}</div>`);
      h = list.length ? list.join('') : '<p class="nb-empty">Записей нет. Осмотри надписи на стенах (наведи и нажми «действие»).</p>';
    } else if (t === 'abc') {
      h = S.hints.includes('alpha') ? abcHTML() : '<p class="nb-empty">Алфавит где-то нацарапан на стене комнаты пробуждения.</p>';
    } else if (t === 'draft') {
      h = `<textarea id="draft" placeholder="Черновик для вычислений… Например: строка шифра × столбец K⁻¹">${esc(S.scratch || '')}</textarea>`;
    } else if (t === 'items') {
      const it = S.inv.map((k) => `<div>${ITEM_INFO[k].icon}<span><b>${ITEM_INFO[k].name}</b> — ${ITEM_INFO[k].desc}</span></div>`);
      if (S.fuel) it.push('<div>⛽<span>Бак машины заправлен.</span></div>');
      if (S.unlocked.includes('basement')) it.push('<div>🔓<span>Подвал отперт.</span></div>');
      if (S.unlocked.includes('desk')) it.push('<div>🔓<span>Ящик стола в кабинете отперт.</span></div>');
      h = `<div class="items-list">${it.length ? it.join('') : '<p class="nb-empty">Карманы пусты.</p>'}</div>`;
    }
    page.innerHTML = h;
    const dr = $('draft');
    if (dr) {
      dr.addEventListener('input', () => { S.scratch = dr.value; this.G.dirty = true; });
      dr.addEventListener('keydown', (e) => e.stopPropagation());
      dr.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    }
    const ciphers = (S.hints.includes('door') ? 1 : 0) + ['N1', 'N2', 'N3', 'N4', 'N5'].filter((n) => S.papers.includes(n)).length;
    $('nb-foot').textContent = `Шифров найдено: ${ciphers} из 6 · Замков открыто: ${S.locks.length} из 6` + (this.G.diff.notebookPause ? ' · игра на паузе' : ' · время идёт!');
  }

  // ---------------- записка ----------------
  showPaper(kind, id, onClose) {
    let h = '';
    let teacher = false;
    if (kind === 'paper') {
      const p = PAPERS[id];
      h = `<h3>${p.title}</h3><div class="ptext">${esc(p.text)}</div><div class="pmx"><span class="lbl">${p.label} =</span>${matrixHTML(p.matrix, p.factor)}</div><div class="psign">${p.sign}</div>`;
    } else if (kind === 'cipher') {
      teacher = true;
      const n = CIPHER_NOTES[id];
      const L = LOCKS[n.lock];
      h = `<h3>Листок Учителя · ${L.short}</h3><div class="ptext">${esc(n.text)}</div><div class="pmx">${matrixHTML(L.cipher)}</div>`;
    } else if (kind === 'hint') {
      const p = HINTS[id];
      h = `<h3>${p.title}</h3>`;
      if (p.alpha) h += abcHTML();
      else {
        h += `<div class="ptext">${esc(p.text)}</div>`;
        if (p.lock) h += `<div class="pmx">${matrixHTML(LOCKS[p.lock].cipher)}</div>`;
      }
    } else if (kind === 'lore') {
      const p = LORE[id];
      h = `<h3>${p.title}</h3><div class="ptext">${esc(p.text)}</div>`;
    }
    h += `<button class="btn pclose" id="paper-close">${kind === 'hint' || kind === 'lore' ? 'Записать в блокнот' : 'Убрать в блокнот'}</button>`;
    const el = $('paper');
    el.className = 'paper' + (teacher ? ' teacher' : '');
    el.innerHTML = h;
    this.show('ov-paper');
    const close = () => { this.hide('ov-paper'); onClose && onClose(); };
    $('paper-close').onclick = close;
    this.paperClose = close;
  }

  // ---------------- кодовый замок ----------------
  openLock(lockId, onSubmit) {
    const L = LOCKS[lockId];
    const len = L.word.length;
    this.lock = { id: lockId, len, val: '', onSubmit };
    $('lock-title').textContent = `${L.name} · ${len} ${plural(len, ['буква', 'буквы', 'букв'])}`;
    $('lock-hint').textContent = 'Введи слово латиницей';
    const box = document.querySelector('.lockbox');
    box.classList.remove('shake', 'ok');
    const rows = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
    $('lock-kbd').innerHTML = rows.map((r, i) => `<div class="row">${[...r].map((c) => `<button class="key" data-k="${c}">${c}</button>`).join('')}${i === 2 ? '<button class="key wide" data-k="DEL">⌫</button><button class="key wide ok" data-k="OK">ОК</button>' : ''}</div>`).join('');
    $('lock-kbd').querySelectorAll('.key').forEach((b) => b.addEventListener('click', () => this.lockKey(b.dataset.k)));
    this.renderLock();
    this.show('ov-lock');
  }
  lockKey(k) {
    const lk = this.lock; if (!lk || lk.busy) return;
    this.G.sfx.click(0.25);
    if (k === 'DEL') lk.val = lk.val.slice(0, -1);
    else if (k === 'OK') { if (lk.val.length === lk.len) lk.onSubmit(lk.val); else $('lock-hint').textContent = `Нужно ${lk.len} букв`; }
    else if (lk.val.length < lk.len) lk.val += k;
    this.renderLock();
  }
  renderLock() {
    const lk = this.lock;
    $('lock-slots').innerHTML = Array.from({ length: lk.len }, (_, i) => `<div class="slot ${i === lk.val.length ? 'cur' : ''}">${lk.val[i] || ''}</div>`).join('');
  }
  lockResult(ok) {
    const box = document.querySelector('.lockbox');
    box.classList.remove('shake');
    void box.offsetWidth;
    if (ok) { box.classList.add('ok'); this.lock.busy = true; $('lock-hint').textContent = 'Щёлк!'; }
    else { box.classList.add('shake'); $('lock-hint').textContent = 'Неверно… и очень громко.'; this.lock.val = ''; this.renderLock(); }
  }
  lockKeyEvent(e) {
    if (!this.lock) return false;
    if (e.code === 'Escape') { this.G.closeLock(); return true; }
    if (e.code === 'Tab') { this.G.openNotebook(false, true); return true; }
    if (e.code === 'Backspace') { this.lockKey('DEL'); return true; }
    if (e.code === 'Enter' || e.code === 'NumpadEnter') { this.lockKey('OK'); return true; }
    const m = /^Key([A-Z])$/.exec(e.code);
    if (m) { this.lockKey(m[1]); return true; }
    return true;
  }

  // ---------------- к доске ----------------
  openCatch(m, seconds, onAnswer) {
    this.catch = { val: '', onAnswer, done: false };
    $('catch-mx').innerHTML = matrixHTML(m, null, 'det');
    const pad = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '−', '0', 'DEL', 'OK'];
    $('catch-pad').innerHTML = pad.map((k) => `<button class="key ${k === 'OK' ? 'ok' : ''}" data-k="${k}">${k === 'DEL' ? '⌫' : k === 'OK' ? 'Ответ' : k}</button>`).join('');
    $('catch-pad').querySelectorAll('.key').forEach((b) => b.addEventListener('click', () => this.catchKey(b.dataset.k)));
    this.renderCatch();
    this.catchTime(seconds, seconds);
    this.show('ov-catch');
  }
  catchKey(k) {
    const c = this.catch; if (!c || c.done) return;
    this.G.sfx.click(0.2);
    if (k === 'DEL') c.val = c.val.slice(0, -1);
    else if (k === '−') c.val = c.val.startsWith('−') ? c.val.slice(1) : '−' + c.val;
    else if (k === 'OK') { if (c.val && c.val !== '−') { c.done = true; c.onAnswer(parseInt(c.val.replace('−', '-'), 10)); } }
    else if (c.val.replace('−', '').length < 4) c.val += k;
    this.renderCatch();
  }
  renderCatch() { $('catch-ans').textContent = this.catch.val || '?'; }
  catchTime(left, total) {
    $('catch-bar').style.width = Math.max(0, (left / total) * 100) + '%';
    $('catch-sec').textContent = Math.ceil(left);
  }
  catchKeyEvent(e) {
    if (!this.catch || this.catch.done) return true;
    const c = e.code;
    const dm = /^(Digit|Numpad)([0-9])$/.exec(c);
    if (dm) { this.catchKey(dm[2]); return true; }
    if (c === 'Minus' || c === 'NumpadSubtract') { this.catchKey('−'); return true; }
    if (c === 'Backspace') { this.catchKey('DEL'); return true; }
    if (c === 'Enter' || c === 'NumpadEnter') { this.catchKey('OK'); return true; }
    return true;
  }

  // ---------------- смерть ----------------
  dead(info) {
    $('dead-title').textContent = info.timeout ? 'Время вышло.' : 'Неверно.';
    $('dead-info').innerHTML = info.text;
    $('dead-lives').innerHTML = Array.from({ length: 5 }, (_, i) => `<span class="life ${i < info.lives ? '' : 'lost'}">${ICON.life}</span>`).join('');
    $('dead-note').textContent = info.note || '';
    this.show('ov-dead');
  }

  // ---------------- конец игры ----------------
  gameOver(detText, timeout, stats) {
    $('over-det').innerHTML = (timeout ? 'Время вышло. ' : '') + detText;
    $('over-stats').innerHTML = stats.map(([k, v]) => `<li><span>${k}</span><b>${v}</b></li>`).join('');
    this.show('ov-over');
  }

  // ---------------- машина ----------------
  car(state, actions) {
    const li = (ok, t, sub) => `<li class="${ok ? 'ok' : ''}"><i></i><div>${t}${sub ? `<small>${sub}</small>` : ''}</div></li>`;
    $('car-list').innerHTML = [
      li(state.keyIn, 'Ключ в замке зажигания', state.keyIn ? '' : state.hasKey ? 'Ключ у тебя — вставь' : 'Ключа нет'),
      li(state.fuel, 'Бензин в баке', state.fuel ? '' : 'Бак пуст — залей из канистры у лючка бака'),
      li(state.ignition, 'Код зажигания', state.ignition ? 'HITTHEGAS ✓' : 'Кодовая панель на приборке, 9 букв'),
      li(state.gate, 'Ворота гаража', state.gate ? 'Открыты' : 'Закрыты — пульт на стене у ворот'),
    ].join('');
    $('car-btns').innerHTML = actions.map((a, i) => `<button class="btn ${a.main ? 'btn-main' : 'btn-ghost'}" data-i="${i}">${a.label}</button>`).join('');
    $('car-btns').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => actions[+b.dataset.i].fn()));
    this.show('ov-car');
  }

  // ---------------- концовка ----------------
  end(how, stats) {
    $('end-text').textContent = how === 'car'
      ? 'Мотор взревел, ворота остались позади. Ты гонишь его машину по ночной дороге, пока в зеркале не гаснет последний огонёк дома.'
      : 'Третий замок щёлкнул. Дверь со скрипом открылась — холодный ночной воздух. Ты бежишь в темноту, не оглядываясь.';
    $('end-stats').innerHTML = stats.map(([k, v]) => `<li><span>${k}</span><b>${v}</b></li>`).join('');
    this.show('ov-end');
  }
}

function abcHTML() {
  return `<div class="abc">${[...ALPHA].map((c, i) => `<span>${c} <small>= ${i + 1}</small></span>`).join('')}</div>`;
}
function esc(s) {
  return String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
}
