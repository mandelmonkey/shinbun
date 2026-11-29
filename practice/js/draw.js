/**
 * Writing pad: 田 grid, faint KanjiVG guide, freehand ink, compare overlay.
 * Pointer Events with S Pen pressure and palm rejection.
 */
export class WritingPad {
  constructor(canvas, { onChange } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.onChange = onChange;
    this.strokes = [];
    this.current = null;
    this.guide = [];
    this.overlay = [];
    this.showGuide = false;
    this.showOverlay = false;
    this.penDown = false;
    this.lastPen = 0;
    this.ro = null;
    this._bound = {
      down: (e) => this.#down(e),
      move: (e) => this.#move(e),
      up: (e) => this.#up(e),
      cancel: (e) => this.#up(e),
    };
    const b = this._bound;
    canvas.addEventListener("pointerdown", b.down);
    canvas.addEventListener("pointermove", b.move);
    canvas.addEventListener("pointerup", b.up);
    canvas.addEventListener("pointercancel", b.cancel);
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas.parentElement || canvas);
    this.resize();
  }

  setGuide(paths) {
    this.guide = paths || [];
    this.redraw();
  }

  setOverlay(paths) {
    this.overlay = paths || [];
    this.redraw();
  }

  setShowGuide(on) {
    this.showGuide = on;
    this.redraw();
  }

  setShowOverlay(on) {
    this.showOverlay = on;
    this.redraw();
  }

  clear() {
    this.strokes = [];
    this.current = null;
    this.redraw();
    this.onChange?.(0);
  }

  undo() {
    this.strokes.pop();
    this.current = null;
    this.redraw();
    this.onChange?.(this.strokes.length);
  }

  getStrokeCount() {
    return this.strokes.length;
  }

  destroy() {
    const b = this._bound;
    const c = this.canvas;
    c.removeEventListener("pointerdown", b.down);
    c.removeEventListener("pointermove", b.move);
    c.removeEventListener("pointerup", b.up);
    c.removeEventListener("pointercancel", b.cancel);
    this.ro?.disconnect();
  }

  resize() {
    const parent = this.canvas.parentElement || this.canvas;
    const rect = parent.getBoundingClientRect();
    const css = Math.max(1, Math.floor(Math.min(rect.width, rect.height) || rect.width || 300));
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    if (this.canvas.width === Math.round(css * dpr) && this.css === css) {
      this.redraw();
      return;
    }
    this.css = css;
    this.dpr = dpr;
    this.canvas.width = Math.round(css * dpr);
    this.canvas.height = Math.round(css * dpr);
    this.redraw();
  }

  #point(e) {
    const r = this.canvas.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * this.css;
    const y = ((e.clientY - r.top) / r.height) * this.css;
    const pressure = e.pointerType === "pen" && e.pressure ? e.pressure : 0.55;
    return { x, y, p: pressure };
  }

  #ignorePalm(e) {
    if (e.pointerType !== "touch") return false;
    if (this.penDown) return true;
    if (Date.now() - this.lastPen < 1800) return true;
    return false;
  }

  #down(e) {
    if (this.#ignorePalm(e)) {
      e.preventDefault();
      return;
    }
    if (e.pointerType === "pen") this.penDown = true;
    e.preventDefault();
    this.canvas.setPointerCapture(e.pointerId);
    this.current = [this.#point(e)];
    this.redraw();
  }

  #move(e) {
    if (!this.current) return;
    if (this.#ignorePalm(e)) return;
    e.preventDefault();
    const pt = this.#point(e);
    const last = this.current[this.current.length - 1];
    const dx = pt.x - last.x;
    const dy = pt.y - last.y;
    if (dx * dx + dy * dy < 0.36) return;
    this.current.push(pt);
    this.redraw();
  }

  #up(e) {
    if (e.pointerType === "pen") {
      this.penDown = false;
      this.lastPen = Date.now();
    }
    if (!this.current) return;
    if (this.current.length === 1) this.current.push({ ...this.current[0], x: this.current[0].x + 0.2 });
    this.strokes.push(this.current);
    this.current = null;
    this.redraw();
    this.onChange?.(this.strokes.length);
  }

  redraw() {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const css = this.css || 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(this.dpr || 1, 0, 0, this.dpr || 1, 0, 0);

    this.#drawGrid(ctx, css);
    if (this.showGuide && this.guide.length) {
      this.#drawPaths(ctx, css, this.guide, "rgba(28,25,22,0.22)", 3.2);
    }
    for (const s of this.strokes) this.#drawStroke(ctx, s);
    if (this.current) this.#drawStroke(ctx, this.current);
    if (this.showOverlay && this.overlay.length) {
      this.#drawPaths(ctx, css, this.overlay, "rgba(194,58,43,0.72)", 3.4);
    }
  }

  #drawGrid(ctx, css) {
    const m = css * 0.06;
    const x0 = m, y0 = m, x1 = css - m, y1 = css - m;
    const midX = (x0 + x1) / 2;
    const midY = (y0 + y1) / 2;
    ctx.save();
    ctx.strokeStyle = "#d3c4a8";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
    ctx.beginPath();
    ctx.moveTo(midX, y0);
    ctx.lineTo(midX, y1);
    ctx.moveTo(x0, midY);
    ctx.lineTo(x1, midY);
    ctx.stroke();
    ctx.restore();
  }

  #inner(css) {
    const m = css * 0.06;
    return { x: m, y: m, s: css - m * 2 };
  }

  #drawPaths(ctx, css, paths, color, lineWidth) {
    const { x, y, s } = this.#inner(css);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s / 109, s / 109);
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.fillStyle = "none";
    for (const d of paths) {
      try {
        ctx.stroke(new Path2D(d));
      } catch {
        /* skip a bad path */
      }
    }
    ctx.restore();
  }

  #drawStroke(ctx, pts) {
    if (!pts.length) return;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#1c1916";
    const avgP = pts.reduce((s, p) => s + (p.p || 0.55), 0) / pts.length;
    ctx.lineWidth = 2.4 + avgP * 3.6;
    ctx.beginPath();
    if (pts.length < 3) {
      ctx.arc(pts[0].x, pts[0].y, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fillStyle = ctx.strokeStyle;
      ctx.fill();
      ctx.restore();
      return;
    }
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) / 2;
      const my = (pts[i].y + pts[i + 1].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
    ctx.restore();
  }
}
