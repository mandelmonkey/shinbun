const svgCache = new Map();

export async function loadKanjiSvg(filename) {
  if (svgCache.has(filename)) {
    return svgCache.get(filename).cloneNode(true);
  }
  const res = await fetch(`data/kanjivg/${filename}`);
  if (!res.ok) throw new Error(`Missing stroke data: ${filename}`);
  const text = await res.text();
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  const svg = doc.documentElement;
  if (!svg || svg.querySelector("parsererror")) {
    throw new Error(`Could not parse ${filename}`);
  }
  svg.removeAttribute("width");
  svg.removeAttribute("height");
  svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
  if (!svg.getAttribute("xmlns")) {
    svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  }
  svgCache.set(filename, svg);
  return svg.cloneNode(true);
}

export function strokePaths(svg) {
  const group = svg.querySelector('[id^="kvg:StrokePaths"], [id*="StrokePaths"]');
  const paths = [...(group || svg).querySelectorAll("path")];
  return paths.map((p) => p.getAttribute("d")).filter(Boolean);
}

export function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function playStrokeOrder(svg, { onStep } = {}) {
  const group = svg.querySelector('[id^="kvg:StrokePaths"], [id*="StrokePaths"]');
  const paths = [...(group || svg).querySelectorAll("path")];
  const numbers = svg.querySelector('[id*="StrokeNumbers"]');
  if (numbers) numbers.style.fill = "#8a7f70";

  const reduced = prefersReducedMotion();
  let cancelled = false;
  let current = 0;

  for (const p of paths) {
    p.style.fill = "none";
    p.style.strokeLinecap = "round";
    p.style.strokeLinejoin = "round";
    p.style.strokeWidth = "3.2";
  }

  const paintFaint = () => {
    for (const p of paths) {
      p.style.stroke = "rgba(28,25,22,0.14)";
      p.style.strokeDasharray = "none";
      p.style.strokeDashoffset = "0";
    }
  };

  const resetInk = () => {
    for (const p of paths) {
      const len = p.getTotalLength();
      p.dataset.len = String(len);
      p.style.stroke = "currentColor";
      p.style.strokeDasharray = String(len);
      p.style.strokeDashoffset = String(len);
    }
  };

  // Two visual layers: we first show the faint whole character via the
  // original paths, then animate by temporarily overwriting stroke styles.
  // To get both at once, clone paths for the ink layer.
  paintFaint();
  const ink = paths.map((p) => {
    const c = p.cloneNode();
    const len = p.getTotalLength();
    c.style.fill = "none";
    c.style.stroke = "#1c1916";
    c.style.strokeWidth = "3.4";
    c.style.strokeLinecap = "round";
    c.style.strokeLinejoin = "round";
    c.style.strokeDasharray = String(len);
    c.style.strokeDashoffset = String(len);
    c.dataset.len = String(len);
    p.parentNode.appendChild(c);
    return c;
  });

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function run() {
    for (let i = 0; i < ink.length; i++) {
      if (cancelled) return;
      current = i + 1;
      onStep?.(current, ink.length);
      const p = ink[i];
      const len = Number(p.dataset.len);
      p.style.stroke = "#c23a2b";
      const dur = reduced ? 70 : Math.min(850, Math.max(280, len * 3.2));
      await new Promise((resolve) => {
        const start = performance.now();
        const frame = (t) => {
          if (cancelled) return resolve();
          const k = Math.min(1, (t - start) / dur);
          p.style.strokeDashoffset = String(len * (1 - k));
          if (k < 1) requestAnimationFrame(frame);
          else resolve();
        };
        requestAnimationFrame(frame);
      });
      p.style.stroke = "#1c1916";
      if (!cancelled && i < ink.length - 1) await sleep(reduced ? 10 : 110);
    }
    onStep?.(ink.length, ink.length);
  }

  const promise = run();
  return {
    count: ink.length,
    stop() {
      cancelled = true;
    },
    promise,
  };
}
