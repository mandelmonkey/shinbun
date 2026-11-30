/* Shared behaviour for daily 毎日新聞 pages: JP/EN flip, vocab sheet, tap-to-define. */
(function () {
  const data = window.SHINBUN || { vocabs: [], labels: [] };
  let isJP = true;
  let currentArticle = 0;

  function $(id) { return document.getElementById(id); }

  function isWide() {
    return window.matchMedia("(min-width: 600px)").matches;
  }

  window.flipAll = function (e) {
    if (e) e.stopPropagation();
    isJP = !isJP;
    document.querySelectorAll(".lang-jp").forEach((el) => { el.style.display = isJP ? "" : "none"; });
    document.querySelectorAll(".lang-en").forEach((el) => { el.style.display = isJP ? "none" : ""; });
    const lbl = $("flip-label");
    if (lbl) lbl.textContent = isJP ? "🇯🇵 日本語 — tap article to flip" : "🇬🇧 English — tap to flip back";
    const btn = document.querySelector(".flip-btn");
    if (btn) btn.textContent = isJP ? "🇬🇧 All → English" : "🇯🇵 All → 日本語";
  };

  window.flipArticle = function (article) {
    const jp = article.querySelector(".lang-jp");
    const en = article.querySelector(".lang-en");
    if (!en) return;
    const jpVisible = jp.style.display !== "none";
    jp.style.display = jpVisible ? "none" : "";
    en.style.display = jpVisible ? "" : "none";
  };

  function vocabMeaning(v) {
    if (!v) return "";
    return v.meaning_en || v.english || "";
  }

  function lookupVocab(word, articleIdx) {
    if (!word) return null;
    const lists = data.vocabs || [];
    const order = [];
    if (articleIdx >= 0 && lists[articleIdx]) order.push(lists[articleIdx]);
    lists.forEach((list, i) => { if (i !== articleIdx) order.push(list); });
    for (const list of order) {
      for (const v of list || []) {
        if (v && v.word === word) return v;
      }
    }
    return null;
  }

  function renderTable(idx) {
    const vocab = (data.vocabs && data.vocabs[idx]) || [];
    const tbody = $("vocab-tbody");
    if (!tbody) return;
    tbody.innerHTML = vocab.map((v) =>
      `<tr>
        <td class="vocab-word"><ruby>${escapeHtml(v.word)}<rt>${escapeHtml(v.reading || "")}</rt></ruby></td>
        <td class="vocab-reading">${escapeHtml(v.reading || "")}</td>
        <td class="vocab-english">${escapeHtml(vocabMeaning(v))}</td>
      </tr>`
    ).join("");
  }

  function ensureExampleBox() {
    if ($("dict-example")) return;
    const meaningEl = $("dict-meaning");
    if (!meaningEl) return;
    const box = document.createElement("div");
    box.id = "dict-example";
    box.className = "dict-example";
    box.hidden = true;
    box.innerHTML =
      '<div class="dict-subhead">例文</div>' +
      '<p id="dict-example-ja" class="dict-example-ja"></p>' +
      '<p id="dict-example-reading" class="dict-example-reading"></p>' +
      '<p id="dict-example-en" class="dict-example-en"></p>';
    meaningEl.insertAdjacentElement("afterend", box);
  }

  function setExample(exampleJa, exampleReading, exampleEn) {
    ensureExampleBox();
    const box = $("dict-example");
    const jaEl = $("dict-example-ja");
    const rdEl = $("dict-example-reading");
    const enEl = $("dict-example-en");
    const has = !!(exampleJa || exampleEn);
    if (box) box.hidden = !has;
    if (jaEl) {
      jaEl.textContent = exampleJa || "";
      jaEl.hidden = !exampleJa;
    }
    if (rdEl) {
      rdEl.textContent = exampleReading || "";
      rdEl.hidden = !exampleReading;
    }
    if (enEl) {
      enEl.textContent = exampleEn || "";
      enEl.hidden = !exampleEn;
    }
  }

  function showPlaceholder(title) {
    const wordEl = $("dict-word");
    const readingEl = $("dict-reading");
    const meaningEl = $("dict-meaning");
    const ph = $("dict-placeholder");
    if (wordEl) wordEl.textContent = "";
    if (readingEl) readingEl.textContent = "";
    if (meaningEl) meaningEl.textContent = "";
    setExample("", "", "");
    if (ph) {
      ph.hidden = false;
      ph.textContent = title || "単語をタップすると、読みと意味が表示されます。";
    }
  }

  function showWord(word, reading, meaning) {
    const wordEl = $("dict-word");
    const readingEl = $("dict-reading");
    const meaningEl = $("dict-meaning");
    const ph = $("dict-placeholder");
    if (ph) ph.hidden = true;
    if (wordEl) wordEl.textContent = word || "";
    if (readingEl) readingEl.textContent = reading || "";
    if (meaningEl) {
      // Only use the fallback when no meaning exists anywhere we can see.
      meaningEl.textContent = meaning || "この号の単語リストに意味はありません。読みだけ表示しています。";
    }
  }

  window.openVocab = function (e, idx) {
    if (e) e.stopPropagation();
    currentArticle = idx;
    const label = (data.labels && data.labels[idx]) || {};
    const title = $("vocab-title");
    if (title) title.textContent = (label.section || "") + " — " + (label.headline || "");
    showPlaceholder("この記事の単語チートシート");
    renderTable(idx);
    const panel = $("vocab-panel");
    if (panel) panel.classList.add("open");
  };

  window.closeVocab = function () {
    const panel = $("vocab-panel");
    if (panel) panel.classList.remove("open");
    document.querySelectorAll(".w.active").forEach((el) => el.classList.remove("active"));
  };

  window.onWordTap = function (e, el) {
    if (e) e.stopPropagation();
    document.querySelectorAll(".w.active").forEach((n) => n.classList.remove("active"));
    el.classList.add("active");
    const article = el.closest("article");
    const idx = article ? Number(article.getAttribute("data-idx") || 0) : 0;
    currentArticle = idx;
    const label = (data.labels && data.labels[idx]) || {};
    const title = $("vocab-title");
    if (title) title.textContent = (label.section || "") + " — " + (label.headline || "");
    const word = el.getAttribute("data-word") || "";
    const found = lookupVocab(word, idx);
    const reading = el.getAttribute("data-reading") || (found && found.reading) || "";
    const meaning = el.getAttribute("data-meaning") || vocabMeaning(found);
    const exampleJa = el.getAttribute("data-example-ja") || (found && found.example_ja) || "";
    const exampleReading = el.getAttribute("data-example-reading") || (found && found.example_reading) || "";
    const exampleEn = el.getAttribute("data-example-en") || (found && found.example_en) || "";
    showWord(word, reading, meaning);
    setExample(exampleJa, exampleReading, exampleEn);
    renderTable(idx);
    const panel = $("vocab-panel");
    if (panel) panel.classList.add("open");
  };

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  document.addEventListener("click", function (e) {
    if (isWide()) return;
    const panel = $("vocab-panel");
    if (!panel || !panel.classList.contains("open")) return;
    if (panel.contains(e.target)) return;
    if (e.target.closest(".w") || e.target.closest(".vocab-btn")) return;
    panel.classList.remove("open");
  });

  function ensureSiteNav() {
    const mast = document.querySelector("header.masthead");
    if (!mast || mast.querySelector(".site-nav")) return;
    const nav = document.createElement("nav");
    nav.className = "site-nav";
    nav.setAttribute("aria-label", "サイト");
    nav.innerHTML =
      '<a href="index.html">ホーム</a>' +
      '<a href="archive.html">バックナンバー</a>' +
      '<a href="practice/">手書き練習</a>';
    mast.appendChild(nav);
  }

  document.addEventListener("DOMContentLoaded", function () {
    ensureSiteNav();
    ensureExampleBox();
    renderTable(0);
    showPlaceholder();
    const params = new URLSearchParams(location.search);
    const previewWord = params.get("word");
    if (previewWord) {
      const sel = '.w[data-word="' + previewWord.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"]';
      const el = document.querySelector(sel);
      if (el) {
        window.onWordTap(null, el);
        if (params.get("shot") !== "1") {
          el.scrollIntoView({ block: "center", inline: "nearest" });
        }
      }
    } else if (params.get("preview") === "1") {
      const first = document.querySelector(".w.has-meaning") || document.querySelector(".w");
      if (first) window.onWordTap(null, first);
    }
  });
})();
