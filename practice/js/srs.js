const KEY = "shinbun-practice-srs-v1";
const META = "shinbun-practice-meta-v1";

function todayLocal() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addDays(iso, n) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d + n);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function loadMap() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}");
  } catch {
    return {};
  }
}

function saveMap(map) {
  localStorage.setItem(KEY, JSON.stringify(map));
}

export const srs = {
  today: todayLocal,

  loadMeta() {
    try {
      return JSON.parse(localStorage.getItem(META) || "{}");
    } catch {
      return {};
    }
  },

  saveMeta(meta) {
    localStorage.setItem(META, JSON.stringify(meta));
  },

  all() {
    return loadMap();
  },

  has(ch) {
    return Boolean(loadMap()[ch]);
  },

  isDue(ch, date = todayLocal()) {
    const card = loadMap()[ch];
    if (!card) return false;
    return card.d <= date;
  },

  dueCount(chars, date = todayLocal()) {
    const map = loadMap();
    let n = 0;
    for (const c of chars) {
      const card = map[c.c];
      if (card && card.d <= date) n++;
    }
    return n;
  },

  grade(ch, rating, date = todayLocal()) {
    // rating: 0 again, 1 hard, 2 good, 3 easy
    const map = loadMap();
    const card = map[ch] || { e: 2.5, i: 0, d: date, r: 0, l: 0 };
    if (rating === 0) {
      card.l += 1;
      card.i = 0;
      card.d = date;
      card.e = Math.max(1.3, card.e - 0.2);
    } else if (card.r === 0) {
      card.i = rating === 1 ? 1 : rating === 2 ? 1 : 3;
      if (rating === 3) card.e = 2.6;
    } else if (rating === 1) {
      card.i = Math.max(1, Math.round(card.i * 1.2));
      card.e = Math.max(1.3, card.e - 0.15);
    } else if (rating === 2) {
      card.i = Math.max(1, Math.round(card.i * card.e));
    } else {
      card.e += 0.15;
      card.i = Math.max(1, Math.round(card.i * card.e * 1.3));
    }
    card.r += 1;
    if (rating !== 0) card.d = addDays(date, card.i);
    card.last = Date.now();
    map[ch] = card;
    saveMap(map);
    return card;
  },

  markDailyComplete(date = todayLocal()) {
    const meta = this.loadMeta();
    if (meta.lastCompleted === date) return meta;
    const yesterday = addDays(date, -1);
    meta.streak = meta.lastCompleted === yesterday ? (meta.streak || 0) + 1 : 1;
    meta.lastCompleted = date;
    this.saveMeta(meta);
    return meta;
  },
};

export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const RATINGS = [
  { id: 0, key: "again", label: "Again", ja: "もう一度" },
  { id: 1, key: "hard", label: "Hard", ja: "難しい" },
  { id: 2, key: "good", label: "Good", ja: "できた" },
  { id: 3, key: "easy", label: "Easy", ja: "易しい" },
];
