// Все головоломки, тексты записок и надписей.
// Схема шифра (проверено по исходным картинкам):
//   буквы слова (A=1 … Z=26) записываются в матрицу ПО СТРОКАМ,
//   ШИФР = СЛОВО · K   =>   СЛОВО = ШИФР · K⁻¹

export const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export const K2 = [[2, 1], [1, 1]];
export const K3 = [[1, 0, 2], [0, 1, 1], [1, 1, 0]];
export const K2INV = [[1, -1], [-1, 2]];
// K3⁻¹ = ⅓ · K3INV_ADJ   (det K3 = −3)
export const K3INV_ADJ = [[1, -2, 2], [-1, 2, 1], [1, 1, -1]];

export const LOCKS = {
  wake: {
    word: 'TRAP', name: 'Кодовый замок на двери', short: 'Дверь комнаты',
    cipher: [[58, 38], [18, 17]], key: 'K2',
  },
  front1: {
    word: 'NIGHTMARE', name: 'Парадная дверь · замок I', short: 'Замок I',
    cipher: [[21, 16, 37], [21, 33, 36], [6, 23, 20]], key: 'K3',
  },
  front2: {
    word: 'DONTBLINK', name: 'Парадная дверь · замок II', short: 'Замок II',
    cipher: [[18, 29, 23], [32, 14, 42], [20, 25, 32]], key: 'K3',
  },
  front3: {
    word: 'OPENDOORS', name: 'Парадная дверь · замок III', short: 'Замок III',
    cipher: [[20, 21, 46], [29, 19, 32], [34, 37, 48]], key: 'K3',
  },
  gate: {
    word: 'KIDNAP', name: 'Пульт ворот гаража', short: 'Ворота гаража',
    cipher: [[15, 13, 31], [30, 17, 29]], key: 'K3',
  },
  ignition: {
    word: 'HITTHEGAS', name: 'Кодовое зажигание машины', short: 'Зажигание',
    cipher: [[28, 29, 25], [25, 13, 48], [26, 20, 15]], key: 'K3',
  },
};

// Листки Учителя с шифрами (раскладываются по дому случайно)
export const CIPHER_NOTES = {
  N1: { lock: 'front1', text: 'Парадная дверь, замок I. Зашифровал — ни один двоечник не прочтёт.' },
  N2: { lock: 'front2', text: 'Замок II. Как учил: слово по строкам, ключ справа.' },
  N3: { lock: 'front3', text: 'Замок III. Найдёшь этот листок — тебе всё равно не хватит знаний.' },
  N4: { lock: 'gate', text: 'Ворота гаража. Шесть букв — значит матрица 2×3. Ключ тот же, 3×3.' },
  N5: { lock: 'ignition', text: 'Зажигание. Без ключа от машины и без бензина код бесполезен.' },
};

// Записки прошлых жертв в комнате пробуждения
export const PAPERS = {
  K2: {
    title: 'Записка из-под кровати',
    text: 'Стащила у него со стола. Это ОБРАТНАЯ матрица — для маленького замка на двери (2×2).',
    matrix: K2INV, factor: null, label: 'K₂⁻¹', sign: '— Аня, день 23',
  },
  K3: {
    title: 'Записка из тумбочки',
    text: 'А это для больших замков — там по 3 числа в строке. Дроби не пугайся: в конце выйдут целые.',
    matrix: K3INV_ADJ, factor: '⅓', label: 'K₃⁻¹', sign: '— М.',
  },
};

// Надписи на стенах (читаются через «Осмотреть»)
export const HINTS = {
  rule: {
    title: 'Нацарапано у окна',
    text: 'ОН ВСЁ ШИФРУЕТ МАТРИЦАМИ.\nШИФР = СЛОВО · K\nбуквы → числа (A=1 … Z=26), записаны ПО СТРОКАМ.\nЗначит: СЛОВО = ШИФР · K⁻¹\nУмножай СПРАВА. Читай ПО СТРОКАМ.',
  },
  alpha: { title: 'Алфавит на стене', text: 'A=1 … Z=26', alpha: true },
  door: { title: 'Шифр у двери', text: 'Код от этой двери. Четыре буквы.', lock: 'wake' },
  hear: {
    title: 'Надпись над кроватью',
    text: 'ОН СЛЫШИТ ВСЁ.\nНе роняй ничего. Бег — громко, пригнись — тихо.\nКинь бутылку подальше — он пойдёт на звук.',
  },
  det: {
    title: 'Надпись у кровати',
    text: 'Поймает — вызовет «К ДОСКЕ».\nОпределитель 2×2:  ad − bc.\nУ тебя 20 секунд. Ответишь — он оглушён. Ошибёшься…',
  },
  exits: {
    title: 'Надпись у двери',
    text: 'Парадная дверь — три замка: I, II, III.\nВ подвале его машина. Подвал заперт на ключ.\nОн прячет ключи и листки с кодами по всему дому.',
  },
};

export const LORE = {
  journal: {
    title: 'Классный журнал',
    text: 'Ученик №6 — «2». Не смог найти обратную матрицу.\nУченик №7 — «2». Перепутал порядок умножения.\nУченик №8 — сбежал.\nНет. Никто не сбегает. Исправить на «2».',
  },
};

export function encode(word, K) {
  const n = K.length;
  const nums = [...word].map((ch) => ALPHA.indexOf(ch) + 1);
  const rows = [];
  for (let i = 0; i < nums.length; i += n) rows.push(nums.slice(i, i + n));
  return rows.map((r) => K[0].map((_, j) => r.reduce((s, v, k) => s + v * K[k][j], 0)));
}

// Самопроверка: все шифры совпадают с картинками из ТЗ.
export function selfCheck() {
  const keys = { K2, K3 };
  let ok = true;
  for (const [id, L] of Object.entries(LOCKS)) {
    const enc = encode(L.word, keys[L.key]);
    if (JSON.stringify(enc) !== JSON.stringify(L.cipher)) {
      console.error('Шифр не сходится:', id, enc, L.cipher);
      ok = false;
    }
  }
  return ok;
}

// HTML матрицы в скобках
export function matrixHTML(m, factor = null, cls = '') {
  const cols = m[0].length;
  const cells = m.flat().map((v) => `<span>${String(v).replace('-', '−')}</span>`).join('');
  const f = factor ? `<span class="mx-factor">${factor}&nbsp;·</span>` : '';
  return `<span class="mx ${cls}">${f}<span class="mx-body" style="--cols:${cols}">${cells}</span></span>`;
}
