import { srs, hashStr, mulberry32, shuffled, RATINGS } from "./srs.js";
import { loadKanjiSvg, strokePaths, playStrokeOrder } from "./strokes.js";
import { WritingPad } from "./draw.js";

const app = document.getElementById("app");
const SESSION_KEY = "shinbun-practice-session-v1";

const state = {
  data: null,
  view: "today",
  session: null,
  pad: null,
  player: null,
};

const KANA_ORDER = (
  "あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん" +
  "がぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽぁぃぅぇぉっゃゅょゎゐゑ" +
  "アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン" +
  "ガギグゲゴザジズゼゾダヂヅデドバビブベボパピプペポァィゥェォッャュョヮヰヱヴヵヶー"
);

function kanaIndex(ch) {
  const i = KANA_ORDER.indexOf(ch.c);
  return i === -1 ? 9999 : i;
}

function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function formatKun(k) {
  return k.replace(/^\-/, "…").replace(/\-$/, "…").replaceAll(".", "");
}

function readingsFor(item) {
  if (item.script !== "kanji") return item.readings || [];
  const on = (item.on || []).slice(0, 3);
  const kun = (item.kun || []).slice(0, 4).map(formatKun);
  const parts = [];
  if (kun.length) parts.push(kun.join(" · "));
  if (on.length) parts.push(on.join(" · "));
  return parts;
}

function meaningFor(item) {
  return (item.meanings || []).slice(0, 3).join(", ");
}

function jlptLabel(n) {
  return n ? `N${n}` : "";
}

function gradeLabel(g) {
  if (!g) return "";
  if (g >= 1 && g <= 6) return `Grade ${g}`;
  if (g === 8) return "中学";
  return `Grade ${g}`;
}

function parseHash() {
  const h = (location.hash || "#/today").replace(/^#/, "");
  const parts = h.split("/").filter(Boolean);
  const view = parts[0] || "today";
  const rest = parts.slice(1);
  return { view, rest };
}

function setActiveNav(view) {
  document.querySelectorAll(".tabs a").forEach((a) => {
    const on = a.dataset.nav === view || (view === "session" && a.dataset.nav === (state.session?.from || "today"));
    a.classList.toggle("is-active", on);
    if (on) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
}

function persistSession() {
  if (!state.session) {
    localStorage.removeItem(SESSION_KEY);
    return;
  }
  const s = state.session;
  localStorage.setItem(
    SESSION_KEY,
    JSON.stringify({
      from: s.from,
      mode: s.mode,
      date: s.date,
      ids: s.queue.map((c) => c.c),
      index: s.index,
      phase: s.phase,
      filter: s.filter || null,
      grades: s.grades,
    })
  );
}

function restoreSession(chars) {
  try {
    const raw = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
    if (!raw) return null;
    if (raw.from === "today" && raw.date !== srs.today()) return null;
    const byC = new Map(chars.map((c) => [c.c, c]));
    const queue = raw.ids.map((id) => byC.get(id)).filter(Boolean);
    if (!queue.length) return null;
    return {
      from: raw.from,
      mode: raw.mode,
      date: raw.date,
      queue,
      index: Math.min(raw.index || 0, queue.length - 1),
      phase: raw.phase || (raw.mode === "recall" ? "write" : "trace"),
      filter: raw.filter,
      grades: raw.grades || {},
    };
  } catch {
    return null;
  }
}

function buildDailySet(chars, date) {
  const rng = mulberry32(hashStr(`daily-v1-${date}`));
  const kana = chars.filter((c) => c.script !== "kanji" && c.core);
  const kanji = chars.filter((c) => c.script === "kanji");

  const take = (out, used, arr, n) => {
    for (const c of arr) {
      if (out.length >= n) break;
      if (used.has(c.c)) continue;
      used.add(c.c);
      out.push(c);
    }
  };

  const pickKana = (n) => {
    const used = new Set();
    const out = [];
    take(out, used, shuffled(kana.filter((c) => srs.isDue(c.c, date)), rng), n);
    const unseen = kana.filter((c) => !srs.has(c.c)).sort((a, b) => kanaIndex(a) - kanaIndex(b));
    const start = unseen.length ? hashStr(date) % Math.min(unseen.length, Math.max(1, unseen.length)) : 0;
    const rotated = unseen.slice(start).concat(unseen.slice(0, start));
    const need = n - out.length;
    const wantNew = Math.ceil(need * 0.6);
    take(out, used, rotated, out.length + wantNew);
    take(out, used, shuffled(kana.filter((c) => srs.has(c.c) && !srs.isDue(c.c, date)), rng), n);
    take(out, used, rotated, n);
    return out;
  };

  const pickKanji = (n) => {
    const used = new Set();
    const out = [];
    take(out, used, shuffled(kanji.filter((c) => srs.isDue(c.c, date)), rng), n);
    const need = n - out.length;
    const unseen = kanji.filter((c) => !srs.has(c.c) && !used.has(c.c));
    const bands = [
      unseen.filter((c) => c.jlpt === 5 || c.jlpt === 4),
      unseen.filter((c) => c.jlpt === 3 || c.jlpt === 2),
      unseen.filter((c) => c.jlpt === 1 || !c.jlpt),
    ].map((list) => list.slice().sort((a, b) => (a.freq || 9999) - (b.freq || 9999)));
    const quotas = need >= 5 ? [2, 2, 1] : need === 4 ? [1, 2, 1] : need === 3 ? [1, 1, 1] : [need, 0, 0];
    const dayNum = hashStr(date);
    for (let i = 0; i < 3; i++) {
      const list = bands[i];
      if (!list.length || !quotas[i]) continue;
      const start = (dayNum + i * 17) % Math.max(1, Math.min(list.length, 80));
      const rotated = list.slice(start).concat(list.slice(0, start));
      take(out, used, rotated, out.length + quotas[i]);
    }
    take(out, used, unseen.sort((a, b) => (a.freq || 9999) - (b.freq || 9999)), n);
    take(out, used, shuffled(kanji.filter((c) => srs.has(c.c) && !srs.isDue(c.c, date)), rng), n);
    return out;
  };

  return [...pickKana(5), ...pickKanji(5)];
}

function matchesFilter(c, filter) {
  if (!filter) return true;
  if (filter.script && c.script !== filter.script) return false;
  if (filter.script === "kanji") {
    if (filter.jlpt && c.jlpt !== filter.jlpt) return false;
    if (filter.grade === 8 && c.grade !== 8) return false;
    if (filter.grade && filter.grade !== 8 && c.grade !== filter.grade) return false;
    if (filter.joyo && ![1, 2, 3, 4, 5, 6, 8].includes(c.grade)) return false;
  }
  return true;
}

function buildPracticeQueue(chars, filter, date) {
  const pool = chars.filter((c) => matchesFilter(c, filter));
  const due = pool.filter((c) => srs.isDue(c.c, date));
  const unseen = pool.filter((c) => !srs.has(c.c));
  const rest = pool.filter((c) => srs.has(c.c) && !srs.isDue(c.c, date));
  unseen.sort((a, b) => {
    if (a.script !== "kanji" || b.script !== "kanji") return kanaIndex(a) - kanaIndex(b);
    const ja = a.jlpt || 0;
    const jb = b.jlpt || 0;
    if (ja !== jb) return jb - ja;
    return (a.freq || 9999) - (b.freq || 9999);
  });
  const rng = mulberry32(hashStr(`practice-${date}-${JSON.stringify(filter)}`));
  return [...due, ...unseen, ...shuffled(rest, rng)];
}

function prettyDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

/* ---------- views ---------- */

function renderToday() {
  const date = srs.today();
  const chars = state.data.chars;
  const set = buildDailySet(chars, date);
  const due = srs.dueCount(chars, date);
  const meta = srs.loadMeta();
  const saved = restoreSession(chars);
  const inProgress = saved && saved.from === "today" && saved.date === date && saved.index < saved.queue.length;
  const completed = meta.lastCompleted === date;

  app.innerHTML = `
    <section class="hero">
      <div class="eyebrow">${escapeHtml(prettyDate(date))}</div>
      <h1>Today’s writing set</h1>
      <p>Five kana and five kanji, mixing anything due for review with a few new characters. After this, practise as many as you like.</p>
    </section>
    <div class="stats">
      <div class="stat"><b>${set.length}</b><span>in today’s set</span></div>
      <div class="stat"><b>${due}</b><span>due for review</span></div>
      <div class="stat"><b>${meta.streak || 0}</b><span>day streak</span></div>
    </div>
    <div class="preview-strip" aria-label="Today’s characters">
      ${set
        .map((c) => `<span class="glyph${completed ? " done" : ""}" title="${escapeHtml(c.c)}">${escapeHtml(c.c)}</span>`)
        .join("")}
    </div>
    <div class="actions">
      <button class="btn primary" data-act="${inProgress ? "resume" : "start"}">
        ${inProgress ? "Resume today’s set" : completed ? "Practise today’s set again" : "Start today’s set"}
      </button>
      <a class="btn" href="#/practice">Unlimited practice</a>
      <a class="btn ghost" href="#/recall">Write from memory</a>
    </div>
  `;
  app.querySelector("[data-act]")?.addEventListener("click", () => {
    if (inProgress) {
      startSession(saved);
    } else {
      startSession({
        from: "today",
        mode: "guided",
        date,
        queue: set,
        index: 0,
        phase: "trace",
        grades: {},
      });
    }
  });
}

function filterFromParts(rest) {
  const filter = { script: rest[0] || "hiragana", jlpt: null, grade: null, joyo: false };
  if (filter.script === "kanji") {
    const tag = rest[1];
    if (tag && /^n[1-5]$/i.test(tag)) filter.jlpt = Number(tag[1]);
    else if (tag && /^g[1-6]$/i.test(tag)) filter.grade = Number(tag[1]);
    else if (tag === "chugaku" || tag === "g8") filter.grade = 8;
    else if (tag === "joyo") filter.joyo = true;
  }
  return filter;
}

function renderPicker(kind) {
  const { rest } = parseHash();
  const filter = filterFromParts(rest.length ? rest : [kind === "recall" ? "hiragana" : "hiragana"]);
  const base = kind === "recall" ? "#/recall" : "#/practice";
  const counts = state.data.counts;
  const poolN = state.data.chars.filter((c) => matchesFilter(c, filter)).length;

  const scriptBtn = (script, title, sub) => `
    <button class="choice" type="button" aria-pressed="${filter.script === script}" data-script="${script}">
      <b>${title}</b><span>${sub}</span>
    </button>`;

  const chip = (href, label, on) =>
    `<a class="chip" href="${href}" aria-pressed="${on ? "true" : "false"}">${label}</a>`;

  app.innerHTML = `
    <section class="picker">
      <div class="hero">
        <div class="eyebrow">${kind === "recall" ? "From memory" : "Free practice"}</div>
        <h1>${kind === "recall" ? "Recall mode" : "Practise as long as you like"}</h1>
        <p>${
          kind === "recall"
            ? "You’ll see the meaning and reading first, write the character from memory, then reveal and compare."
            : "Pick a script and a level. Trace, then write on a blank grid, and keep going until you stop."
        }</p>
      </div>
      <div>
        <div class="field-label">Script</div>
        <div class="choice-row">
          ${scriptBtn("hiragana", "ひらがな", `${counts.hiragana} characters`)}
          ${scriptBtn("katakana", "カタカナ", `${counts.katakana} characters`)}
          ${scriptBtn("kanji", "漢字", `${counts.kanji} characters`)}
        </div>
      </div>
      ${
        filter.script === "kanji"
          ? `<div>
              <div class="field-label">JLPT level</div>
              <div class="chip-row">
                ${chip(`${base}/kanji`, "All", !filter.jlpt && !filter.grade && !filter.joyo)}
                ${[5, 4, 3, 2, 1].map((n) => chip(`${base}/kanji/n${n}`, `N${n}`, filter.jlpt === n)).join("")}
                ${chip(`${base}/kanji/joyo`, "Jōyō", filter.joyo)}
              </div>
              <div class="field-label" style="margin-top:14px">School grade</div>
              <div class="chip-row">
                ${[1, 2, 3, 4, 5, 6].map((n) => chip(`${base}/kanji/g${n}`, `Grade ${n}`, filter.grade === n)).join("")}
                ${chip(`${base}/kanji/chugaku`, "中学", filter.grade === 8)}
              </div>
            </div>`
          : ""
      }
      <p class="hint">${poolN} characters in this set.</p>
      <div class="actions">
        <button class="btn primary" data-act="start">${kind === "recall" ? "Start recall" : "Start writing"}</button>
      </div>
    </section>
  `;

  app.querySelectorAll("[data-script]").forEach((btn) => {
    btn.addEventListener("click", () => {
      location.hash = `${base}/${btn.dataset.script}`;
    });
  });
  app.querySelector("[data-act=start]")?.addEventListener("click", () => {
    const date = srs.today();
    const queue = buildPracticeQueue(state.data.chars, filter, date);
    if (!queue.length) return;
    startSession({
      from: kind === "recall" ? "recall" : "practice",
      mode: kind === "recall" ? "recall" : "guided",
      date,
      queue,
      index: 0,
      phase: kind === "recall" ? "write" : "trace",
      filter,
      grades: {},
    });
  });
}

function currentItem() {
  return state.session?.queue[state.session.index] || null;
}

function phaseLabel(phase, mode) {
  if (mode === "recall" && phase === "write") return "Write from memory";
  if (phase === "trace") return "Trace";
  if (phase === "write") return "Freehand";
  if (phase === "compare") return "Compare";
  return phase;
}

function renderSessionShell() {
  const s = state.session;
  const item = currentItem();
  if (!item) return renderDone();
  const n = s.queue.length;
  const i = s.index + 1;
  app.innerHTML = `
    <div class="session-bar">
      <button class="btn ghost" data-act="exit">Back</button>
      <div class="progress">${i} / ${n}</div>
      <div class="phase-tag">${phaseLabel(s.phase, s.mode)}</div>
    </div>
    <section class="studio">
      <div class="info-pane" id="info-pane"></div>
      <div class="write-pane">
        <p class="hint" id="write-hint"></p>
        <div class="pad-wrap"><canvas id="pad" width="400" height="400" aria-label="Writing grid"></canvas></div>
        <div class="pad-tools" id="pad-tools"></div>
        <div class="grades" id="grades" hidden></div>
      </div>
    </section>
  `;
  app.querySelector("[data-act=exit]").addEventListener("click", exitSession);
  if (state.pad) {
    state.pad.destroy();
    state.pad = null;
  }
  const canvas = app.querySelector("#pad");
  state.pad = new WritingPad(canvas, {
    onChange() {
      /* stroke count available if we want it later */
    },
  });
  paintSession();
}

function scriptTag(item) {
  if (item.script === "hiragana") return "ひらがな";
  if (item.script === "katakana") return "カタカナ";
  return "漢字";
}

function renderInfo(item, { hidden }) {
  const pane = app.querySelector("#info-pane");
  const badges = [
    scriptTag(item),
    item.strokes ? `${item.strokes} strokes` : "",
    jlptLabel(item.jlpt),
    gradeLabel(item.grade),
  ].filter(Boolean);
  const read = readingsFor(item);
  const ex = item.example;
  pane.innerHTML = `
    <div class="char-face">${hidden ? "？" : escapeHtml(item.c)}</div>
    <div class="meta">
      ${
        hidden
          ? `<div class="meaning">${escapeHtml(item.script === "kanji" ? meaningFor(item) : "Write this kana")}</div>
             <div class="readings">${read.map(escapeHtml).join("<br>")}</div>`
          : `<div class="readings">${read.map(escapeHtml).join("<br>")}</div>
             ${item.script === "kanji" ? `<div class="meaning">${escapeHtml(meaningFor(item))}</div>` : ""}`
      }
      ${
        ex && !hidden
          ? `<div class="example"><span class="word">${escapeHtml(ex.w)}</span><span class="reading">${escapeHtml(ex.r)}</span> ${escapeHtml(ex.m)}</div>`
          : ""
      }
      <div class="badges">${badges.map((b) => `<span class="badge">${escapeHtml(b)}</span>`).join("")}</div>
    </div>
    <div class="stroke-box" id="stroke-box" ${hidden ? "hidden" : ""}></div>
    <div class="stroke-tools" ${hidden ? "hidden" : ""}>
      <span id="stroke-step" class="hint"></span>
      <button class="btn" type="button" data-act="replay">Replay strokes</button>
    </div>
  `;
  pane.querySelector("[data-act=replay]")?.addEventListener("click", () => playCurrentStrokes());
}

async function playCurrentStrokes() {
  const item = currentItem();
  const box = app.querySelector("#stroke-box");
  const step = app.querySelector("#stroke-step");
  if (!item || !box) return;
  state.player?.stop();
  box.innerHTML = "";
  try {
    const svg = await loadKanjiSvg(item.svg);
    box.appendChild(svg);
    state.player = playStrokeOrder(svg, {
      onStep(i, n) {
        if (step) step.textContent = `Stroke ${i} of ${n}`;
      },
    });
    const paths = strokePaths(svg);
    if (state.pad) {
      state.pad.setGuide(paths);
      state.pad.setOverlay(paths);
    }
  } catch (err) {
    box.innerHTML = `<p class="hint">${escapeHtml(err.message)}</p>`;
  }
}

function paintSession() {
  const s = state.session;
  const item = currentItem();
  if (!item || !state.pad) return;
  const hidden = s.mode === "recall" && s.phase !== "compare";
  renderInfo(item, { hidden });
  const hint = app.querySelector("#write-hint");
  const tools = app.querySelector("#pad-tools");
  const grades = app.querySelector("#grades");

  const tag = app.querySelector(".phase-tag");
  if (tag) tag.textContent = phaseLabel(s.phase, s.mode);

  const keepInk = s.phase === "compare";
  if (!keepInk) {
    state.pad.clear();
    state.pad.setShowOverlay(false);
  }

  const twoPane = window.matchMedia("(min-width: 600px)").matches;
  if (s.phase === "trace") {
    hint.textContent = twoPane
      ? "Trace the faint guide, following the stroke order on the left."
      : "Trace the faint guide, following the stroke order above.";
    state.pad.setShowGuide(true);
    tools.innerHTML = `
      <button class="btn" data-act="undo">Undo</button>
      <button class="btn" data-act="clear">Clear</button>
      <button class="btn primary" data-act="to-write">Write freehand</button>
    `;
    grades.hidden = true;
  } else if (s.phase === "write") {
    hint.textContent =
      s.mode === "recall"
        ? "Write the character from memory on the blank grid."
        : "Now write it from memory on the blank 田 grid.";
    state.pad.setShowGuide(false);
    tools.innerHTML = `
      <button class="btn" data-act="undo">Undo</button>
      <button class="btn" data-act="clear">Clear</button>
      <button class="btn primary" data-act="to-compare">Compare</button>
    `;
    grades.hidden = true;
  } else {
    hint.textContent = "Official stroke order is overlaid in vermillion. How did it feel?";
    state.pad.setShowGuide(false);
    state.pad.setShowOverlay(true);
    tools.innerHTML = `
      <button class="btn" data-act="undo">Undo</button>
      <button class="btn" data-act="clear">Clear</button>
    `;
    grades.hidden = false;
    grades.innerHTML = RATINGS.map(
      (r) =>
        `<button class="btn ${r.key}" data-grade="${r.id}" title="${r.label}"><span>${r.ja}</span><small>${r.label}</small></button>`
    ).join("");
  }

  tools.querySelector("[data-act=undo]")?.addEventListener("click", () => state.pad.undo());
  tools.querySelector("[data-act=clear]")?.addEventListener("click", () => state.pad.clear());
  tools.querySelector("[data-act=to-write]")?.addEventListener("click", () => {
    s.phase = "write";
    persistSession();
    paintSession();
  });
  tools.querySelector("[data-act=to-compare]")?.addEventListener("click", () => {
    s.phase = "compare";
    persistSession();
    paintSession();
  });
  grades.querySelectorAll("[data-grade]").forEach((btn) => {
    btn.addEventListener("click", () => applyGrade(Number(btn.dataset.grade)));
  });

  if (!hidden) playCurrentStrokes();
  else {
    // still load paths so compare works, without showing the glyph
    loadKanjiSvg(item.svg)
      .then((svg) => {
        const paths = strokePaths(svg);
        state.pad.setGuide(paths);
        state.pad.setOverlay(paths);
      })
      .catch(() => {});
  }
}

function applyGrade(rating) {
  const s = state.session;
  const item = currentItem();
  if (!item) return;
  srs.grade(item.c, rating, s.date);
  s.grades[item.c] = rating;
  if (rating === 0) {
    const later = Math.min(s.queue.length, s.index + 3);
    s.queue.splice(later, 0, item);
  }
  s.index += 1;
  if (s.index >= s.queue.length) {
    if (s.from === "today") srs.markDailyComplete(s.date);
    persistSession();
    renderDone();
    return;
  }
  s.phase = s.mode === "recall" ? "write" : "trace";
  persistSession();
  // Re-render shell so the progress number updates; cheaper than a full reload of layout? 
  // Progress is in the shell, so re-render shell.
  renderSessionShell();
}

function renderDone() {
  const s = state.session;
  const n = Object.keys(s?.grades || {}).length;
  const again = Object.values(s?.grades || {}).filter((g) => g === 0).length;
  app.innerHTML = `
    <section class="done-card">
      <div class="eyebrow">Nice work</div>
      <h2>${s?.from === "today" ? "Today’s set is done" : "Set complete"}</h2>
      <p>You wrote ${n} character${n === 1 ? "" : "s"}${again ? `, and asked to see ${again} again.` : "."} Keep going if you like — there’s no daily cap.</p>
      <div class="actions" style="justify-content:center;margin-top:18px">
        <a class="btn primary" href="#/practice">Keep practising</a>
        <a class="btn" href="#/recall">Recall practice</a>
        <a class="btn ghost" href="#/today">Back to today</a>
      </div>
    </section>
  `;
  state.session = null;
  persistSession();
  if (state.pad) {
    state.pad.destroy();
    state.pad = null;
  }
}

function startSession(session) {
  state.session = session;
  persistSession();
  location.hash = `#/session`;
  renderSessionShell();
  setActiveNav("session");
}

function exitSession() {
  if (state.player) state.player.stop();
  if (state.pad) {
    state.pad.destroy();
    state.pad = null;
  }
  const from = state.session?.from || "today";
  persistSession();
  location.hash = from === "recall" ? "#/recall" : from === "practice" ? "#/practice" : "#/today";
}

function render() {
  const { view } = parseHash();
  if (state.player) {
    state.player.stop();
    state.player = null;
  }
  if (view !== "session" && state.pad) {
    state.pad.destroy();
    state.pad = null;
  }
  if (view === "today") {
    setActiveNav("today");
    renderToday();
  } else if (view === "practice") {
    setActiveNav("practice");
    renderPicker("practice");
  } else if (view === "recall") {
    setActiveNav("recall");
    renderPicker("recall");
  } else if (view === "session") {
    if (!state.session) {
      const saved = restoreSession(state.data.chars);
      if (saved) {
        state.session = saved;
        setActiveNav("session");
        renderSessionShell();
        return;
      }
      location.hash = "#/today";
      return;
    }
    setActiveNav("session");
    renderSessionShell();
  } else {
    location.hash = "#/today";
  }
}

async function init() {
  app.innerHTML = `<p class="loading">Loading characters…</p>`;
  try {
    const res = await fetch("data/characters.json");
    if (!res.ok) throw new Error("Could not load character data");
    state.data = await res.json();
  } catch (err) {
    app.innerHTML = `<p class="error">${escapeHtml(err.message)}. Serve this folder over HTTP (not as a file:// page).</p>`;
    return;
  }
  window.addEventListener("hashchange", render);
  if (!location.hash) location.hash = "#/today";
  else render();
}

init();
