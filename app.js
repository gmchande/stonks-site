// Stonks' landing page: the panels, the day, the pill, the themes, the keys.
// Every price drawn here is made up (market.js).
(() => {
  "use strict";

  const { COL, rgba } = Cells;
  const { money } = Market;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  // Safari on a phone draws :active only once a page listens for touches.
  document.addEventListener("touchstart", () => {}, { passive: true });
  const HERO_CLOCK = 14 * 60 + 45;

  const tone = (n) => (n > 0.004 ? "up" : n < -0.004 ? "down" : "");
  function signed(n, retro, suffix) {
    if (Math.abs(n) < 0.005) return money(0) + suffix;
    const a = money(Math.abs(n)) + suffix;
    if (retro) return (n > 0 ? "▲" : "▼") + a;
    return (n > 0 ? "+" : "\u2212") + a;
  }
  // Figures.arrowAngle: level only when flat, at least 25° otherwise, 45° at 3%+.
  function arrowAngle(pct) {
    if (!tone(pct)) return 0;
    return Math.sign(pct) * Math.min(45, 25 + Math.abs(pct) * 20 / 3);
  }

  // ---- The look, page-wide: every panel, the pill, and the theme picture.

  const Look = {
    value: "retro",
    listeners: [],
    get retro() { return this.value === "retro"; },
    set(look) {
      if (this.value === look) return;
      const change = () => {
        this.value = look;
        this.listeners.forEach((fn) => fn());
      };
      if (document.startViewTransition && !reducedMotion.matches) document.startViewTransition(change);
      else change();
    },
    toggle() { this.set(this.retro ? "smooth" : "retro"); },
    on(fn) { this.listeners.push(fn); },
  };

  // ---- Bar style, shared by the hero bar, Stage 1 bar, and More menu.
  // Ordered from least shown to most, matching Stonks' BarWidget.

  const formButtons = document.querySelectorAll(".forms [data-form]");
  const FORMS = Array.from(formButtons, b => b.dataset.form);
  const Bar = {
    form: "sparkline",
    listeners: [],
    set(next) {
      if (!FORMS.includes(next)) return;
      this.form = next;
      this.listeners.forEach((fn) => fn());
    },
    cycle() {
      this.set(FORMS[(FORMS.indexOf(this.form) + 1) % FORMS.length]);
    },
    on(fn) { this.listeners.push(fn); },
  };

  // ---- A chart's scrub and replay, the same on every chart here. A scrub
  // lands on the print nearest the pointer and strikes the chart's chime
  // there. A replay drives itself over 2 s on InOutSine, as Stonks' does,
  // its sound made from the chart as drawn when it starts. Under reduced
  // motion, a user-triggered replay plays its full sound without sweeping
  // the chart; auto attract-mode never plays sound on its own.

  const REPLAY_MS = 2000;
  const inOutSine = (u) => -(Math.cos(Math.PI * u) - 1) / 2;

  function nearest(pts, chart, canvas, clientX) {
    const { left, width } = canvas.getBoundingClientRect();
    const grid = chart?.grid;
    const x = clientX - left;
    const f = grid ? (x - grid.gridX) / (grid.columns * grid.pitch) : x / width;
    let best = 0;
    for (let i = 0; i < pts.length; i++) if (Math.abs(pts[i].x - f) < Math.abs(pts[best].x - f)) best = i;
    return f > pts[pts.length - 1].x ? pts.length - 1 : best;
  }

  // Track active sweeps so muting stops sound immediately, and an explicit
  // sound activation (Hear button or speaker) can join a sweeping replay.
  // Auto-started silent attract sweeps never join on unrelated clicks.
  const replays = new Set();
  Sound.onChange(() => {
    replays.forEach((r) => {
      if (!Sound.on) r.hush();
      else if (Sound.heard && !r.auto) r.join();
    });
  });

  function sweep(pts, chart, step, { auto = false } = {}) {
    const from = pts[0].x, to = pts[pts.length - 1].x;
    let frame = 0, heard = null, t0 = 0, f = 0, dropJoin = () => {};
    const r = {
      auto,
      join() {
        if (heard) return;
        this.auto = false;
        dropJoin();
        dropJoin = Sound.whenHeard(() => {
          if (frame && !heard) heard = Sound.replay(chart, from, to, REPLAY_MS / 1000, f * REPLAY_MS / 1000);
        });
      },
      hush() {
        heard = null;
        t0 = performance.now() - f * REPLAY_MS;
      },
    };
    const tick = (t) => {
      const ms = heard ? Math.max(heard() * 1000, t - t0 - 1000) : t - t0;
      f = Math.max(f, Math.min(1, ms / REPLAY_MS));
      const x = from + inOutSine(f) * (to - from);
      let i = 0;
      while (i + 1 < pts.length && pts[i + 1].x <= x) i++;
      frame = f < 1 ? requestAnimationFrame(tick) : 0;
      if (!frame) replays.delete(r);
      step(f < 1 ? i : -1, f < 1 ? x + 0.0001 : 1);
    };
    const begin = () => {
      heard = auto ? null : Sound.replay(chart, from, to, REPLAY_MS / 1000);
      t0 = performance.now();
      replays.add(r);
      frame = requestAnimationFrame(tick);
    };
    const drop = auto ? (begin(), () => {}) : Sound.whenHeard(begin);
    const stop = () => {
      drop();
      dropJoin();
      replays.delete(r);
      if (!frame) return;
      cancelAnimationFrame(frame);
      frame = 0;
      if (heard) Sound.stopReplay();
    };
    stop.join = () => r.join();
    return stop;
  }

  // Audio-only replay for reduced motion: plays the chart's melody without
  // sweeping or animating the chart.
  function audioReplay(pts, chart, onDone) {
    const from = pts[0].x, to = pts[pts.length - 1].x;
    let active = true;
    const finish = () => {
      if (!active) return;
      active = false;
      onDone && onDone();
    };
    const drop = Sound.whenHeard(() => {
      if (!active) return;
      const clock = Sound.replay(chart, from, to, REPLAY_MS / 1000, 0, finish);
      if (!clock) finish();
    });
    return () => {
      if (!active) return;
      active = false;
      drop();
      Sound.stopReplay();
    };
  }

  // Whether a replay is actively drawing so turning sound on joins it cleanly.
  const joining = () => replays.size > 0;

  // ---- History for the ranges: every range is a slice of one made-up
  // history, so a range's high is never above the 52 weeks' it sits in.

  const HISTORY_DAYS = 5040;
  const TODAY = new Date();
  const RANGES = [
    ["1D", 0], ["1W", 5], ["1M", 21], ["3M", 63], ["6M", 126],
    ["YTD", Math.max(5, Math.round(((TODAY - new Date(TODAY.getFullYear(), 0, 1)) / 864e5) * 5 / 7))],
    ["1Y", 252], ["5Y", 1260], ["ALL", HISTORY_DAYS],
  ];
  const SESSIONS = [];
  for (let d = new Date(TODAY); SESSIONS.length <= HISTORY_DAYS; d = new Date(d - 864e5)) {
    if (d.getDay() !== 0 && d.getDay() !== 6) SESSIONS.push(d);
  }
  const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  function history(s) {
    if (s.hist) return s.hist;
    const r = Market.rng(s.seed * 131);
    const closes = new Array(HISTORY_DAYS);
    let lv = Math.log(s.prev);
    for (let i = HISTORY_DAYS - 1; i >= 0; i--) {
      closes[i] = Market.round2(Math.exp(lv));
      lv -= 0.0004 + (r() - 0.5) * 0.035;
    }
    s.hist = closes;
    return closes;
  }

  function rangeSeries(s, key, q) {
    s.ranges = s.ranges || {};
    if (s.ranges[key]) return s.ranges[key];
    const back = RANGES.find((r) => r[0] === key)[1];
    const closes = history(s);
    const today = q.prints.filter((p) => !p.ext);
    let pts;
    if (key === "1W" || key === "1M") {
      const minutes = key === "1W" ? 15 : 60;
      const bars = Math.ceil((Market.CLOSE - Market.OPEN) / minutes);
      pts = [];
      const r = Market.rng(s.seed * 7 + 1);
      for (let k = back - 1; k >= 1; k--) {
        const from = closes[HISTORY_DAYS - k - 1];
        const to = closes[HISTORY_DAYS - k];
        for (let h = 0; h < bars; h++) {
          const v = from + (to - from) * (h / bars) + (h ? (r() - 0.5) * to * 0.006 : 0);
          pts.push({ v: Market.round2(v), d: SESSIONS[k], m: Market.OPEN + h * minutes });
        }
      }
      for (const p of today) {
        const m = p.m - (p.m - Market.OPEN) % minutes;
        if (pts.at(-1).d !== SESSIONS[0] || pts.at(-1).m !== m) {
          pts.push({ v: p.v, d: SESSIONS[0], m, volume: 0 });
        }
        pts.at(-1).v = p.v;
        pts.at(-1).volume += p.volume;
      }
    } else {
      const n = Math.min(back, HISTORY_DAYS - 1);
      const step = key === "ALL" ? 21 : key === "5Y" ? 5 : 1;
      const span = closes.slice(HISTORY_DAYS - n);
      const days = new Set([n - span.indexOf(Math.max(...span)), n - span.indexOf(Math.min(...span))]);
      for (let j = n; j >= 1; j -= step) days.add(j);
      pts = [...days].sort((a, b) => b - a).map((j) => ({ v: closes[HISTORY_DAYS - j], d: SESSIONS[j] }));
      pts.push({ v: q.price, d: SESSIONS[0] });
    }
    pts.forEach((p, i) => { p.x = i / (pts.length - 1); });
    const random = Market.rng(s.seed * back);
    const sessions = key === "1W" ? 1 / 26 : key === "1M" ? 1 / 7 : key === "5Y" ? 5 : key === "ALL" ? 21 : 1;
    for (const p of pts) p.volume ??= Math.round(s.avgVol * sessions * (0.4 + random() ** 2 * 1.8));
    const values = pts.map((p) => p.v);
    pts.lo = Math.min(...values);
    pts.hi = Math.max(...values);
    s.ranges[key] = pts;
    return pts;
  }

  function rangeLabel(key, p) {
    const d = p.d;
    if (key === "1W" || key === "1M") return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${Market.hhmm(p.m)}`;
    if (["5Y", "ALL"].includes(key)) return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
    return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  }

  // ---- Shared bar face renderer (used by the page's bar pills & More menu)

  function moveFor(to, from, mode) {
    if (mode === "abs") return { n: to - from, pct: false };
    return { n: ((to - from) / from) * 100, pct: true };
  }

  function pillFaceHTML(form, s, q, retro, mode, { inMenu = false, small = false } = {}) {
    const move = moveFor(q.price, q.base, mode);
    const t = tone(move.n);
    const dayTone = tone(q.pct);
    const color = dayTone === "up" ? COL.up : dayTone === "down" ? COL.down : COL.muted;
    const change = `<span class="${t || "flat"}">${signed(move.n, retro, move.pct ? "%" : "")}</span>`;
    const sym = `<b>${s.sym}</b>`;
    const price = `<span>${money(q.price)}</span>`;
    const w = inMenu ? 40 : (small ? 39 : 51);
    const h = inMenu ? 12 : (small ? 16 : 22);
    if (form === "icon") {
      const sprite = Cells.spriteSVG(Cells.sprite(dayTone !== "down", false), inMenu ? 1 : 2, color);
      return inMenu ? `${sprite}<span class="face-label">Bull or bear</span>` : sprite;
    }
    if (form === "arrow") {
      const angle = arrowAngle(q.pct);
      return `<span class="arrow ${dayTone || "flat"}" aria-hidden="true" style="transform:rotate(${-angle}deg)">➜</span>${sym}${change}`;
    }
    if (form === "sparkline") return `<canvas aria-hidden="true" style="width:${w}px;height:${h}px"></canvas>${sym}${change}`;
    if (form === "text") return `${sym}${price}${change}`;
    return `<canvas aria-hidden="true" style="width:${w}px;height:${h}px"></canvas>${sym}${price}${change}`;
  }

  function paintPillCanvas(canvas, s, q, clock, retro, small) {
    if (!canvas) return;
    const day = Market.dayAt(s, clock);
    const dayTone = tone(q.pct);
    const color = dayTone === "up" ? COL.up : dayTone === "down" ? COL.down : COL.muted;
    const { ctx, w, h } = Cells.fit(canvas);
    if (retro) {
      Cells.drawRetro(ctx, w, h, day.pts, day.base, {
        pixel: small ? 2 : 3, gap: 1, scrub: -1, aside: day.aside,
        solid: true, toneColor: color, greyAside: true,
      });
    } else {
      Cells.drawSmooth(ctx, w, h, day.pts, day.base, {
        pad: 2, scrub: -1, lineWidth: 1.5, aside: day.aside,
        singleColor: color, noWash: true, greyAside: true,
      });
    }
  }

  // ---- Stonks sort options (Layout.js SORTS)

  const SORTS = [
    { order: "manual", reversed: false, label: "Manual", button: "↑↓ Manual", detail: "drag rows" },
    { order: "pct", reversed: false, label: "% change: high to low", button: "↓ % change", detail: "" },
    { order: "pct", reversed: true, label: "% change: low to high", button: "↑ % change", detail: "" },
    { order: "symbol", reversed: false, label: "Symbol: A to Z", button: "↓ A to Z", detail: "" },
    { order: "symbol", reversed: true, label: "Symbol: Z to A", button: "↑ Z to A", detail: "" },
  ];
  const sortOf = (order, reversed) => SORTS.find((s) => s.order === order && s.reversed === reversed) || SORTS[0];

  // ---- A panel: the hero's whole one, or the day's compact one.

  class Popup {
    constructor(root, { symbols, lists = [], clock, full, holdScale }) {
      this.root = root;
      this.all = symbols;
      this.bySym = Object.fromEntries(symbols.map((s) => [s.sym, s]));
      this.lists = [
        { name: "", label: "All", symbols: symbols.map((s) => s.sym), order: "manual", reversed: false },
        ...lists.map((l) => ({ name: l.name, label: l.name, symbols: l.symbols.slice(), order: "manual", reversed: false })),
      ];
      this.listName = "";
      this.clock = clock;
      this.full = full;
      this.holdScale = holdScale;
      this.featuredSym = symbols[0].sym;
      this.selectedSym = symbols[0].sym;
      this.pinnedSym = "";
      this.range = "1D";
      this.changeMode = "pct"; // "pct" | "abs"
      this.scrub = -1;
      this.reveal = 1;
      this.stopSweep = null;
      this.stopAudio = null;
      this.chart = null;
      this.chimed = -1;
      this.scrubMinute = null;
      this.undoable = null;
      this.menu = ""; // "" | "list" | "manage" | "order" | "more" | "row"
      this.menuTarget = null;
      this.rowMenuSym = "";
      this.sheetOpen = false;
      this.timers = {};
      this.build();
      Look.on(() => this.render());
      Bar.on(() => { if (this.menu === "more") this.renderMenu(); });
      Sound.onChange(() => { if (this.menu === "more") this.renderMenu(); });
    }

    build() {
      const r = this.root;
      const tool = (cls, label, inner = "", extra = "") =>
        `<button type="button" class="tool ${cls}" aria-label="${label}" data-tip="${label}"${extra}>${inner}</button>`;
      r.innerHTML = `
        <div class="pop-head">
          <button type="button" class="animal"></button>
          <span class="zz" aria-hidden="true"></span>
          <span class="head-words"><span class="title"></span><span class="status"></span></span>
          <span class="head-tools">
            ${this.full ? tool("camera", "Take a screenshot") : ""}
            ${tool("look", "")}
            ${this.full ? tool("more", "More", "", ` aria-haspopup="menu" aria-expanded="false"`) : ""}
          </span>
          ${this.full ? `<p class="toast" hidden></p>` : ""}
        </div>
        <div class="overline"><span class="listing-meta"></span><span class="readout"></span></div>
        <div class="hero-row">
          <div class="price"></div>
          <button type="button" class="change"></button>
        </div>
        <div class="strip"><span class="ext"></span><span class="change-cap"></span></div>
        <canvas class="chart" tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="100"></canvas>
        ${this.full ? `
        <div class="ranges" role="group" aria-label="Chart range">${RANGES.map(([k]) => `<button type="button" data-range="${k}">${k}</button>`).join("")}</div>
        <div class="info">${Array.from({ length: 6 }, () => '<div><span></span><b></b></div>').join("")}</div>
        <div class="quote-rule" aria-hidden="true"></div>
        <div class="list-head">
          <button type="button" class="list-btn" aria-haspopup="menu" aria-expanded="false"><span class="list-label">All</span><span class="list-count"></span><span class="chev" aria-hidden="true">${Cells.CHEVRON_SVG}</span></button>
          <button type="button" class="order-btn" aria-haspopup="menu" aria-expanded="false"><span class="order-label">↑↓ Manual</span><span class="order-sep" aria-hidden="true"></span><span class="unit-label">%</span><span class="chev" aria-hidden="true">${Cells.CHEVRON_SVG}</span></button>
        </div>
        <div class="rows" role="group" aria-label="Made-up watchlist"></div>
        <div class="pop-foot">
          <button type="button" class="add">+ Find or add a symbol</button>
          <div class="finder" hidden>
            <input type="search" aria-label="Find a demo symbol" placeholder="Find a demo symbol" autocomplete="off">
            <div class="matches"></div>
            <button type="button" class="finish" hidden>Done</button>
          </div>
          <p class="foot-note" hidden aria-live="polite"></p>
          <button type="button" class="undo" hidden></button>
        </div>
        <div class="menu-backdrop" hidden></div>
        <div class="pop-menu" role="menu" hidden></div>
        <div class="sheet" role="dialog" aria-label="Keyboard shortcuts" hidden>
          <div class="sheet-head">
            <span class="sheet-title">Keyboard shortcuts</span>
            <button type="button" class="sheet-close">Close</button>
          </div>
          <div class="sheet-cols">
            <div class="sheet-group">
              <p class="sheet-sec">WATCHLIST</p>
              <dl>
                <dt><kbd>↑ ↓ j k</kbd></dt><dd>Move the selection</dd>
                <dt><kbd>Home</kbd> <kbd>End</kbd></dt><dd>First or last row</dd>
                <dt><kbd>Enter</kbd></dt><dd>Show the row's chart</dd>
                <dt><kbd>Ctrl+↑</kbd> <kbd>↓</kbd></dt><dd>Move a row</dd>
                <dt><kbd>p</kbd></dt><dd>Pin to bar or unpin</dd>
                <dt><kbd>a</kbd> <kbd>/</kbd></dt><dd>Find or add a symbol</dd>
                <dt><kbd>x</kbd> <kbd>Del</kbd> <kbd>⌫</kbd></dt><dd>Remove the row</dd>
                <dt><kbd>Ctrl+Z</kbd></dt><dd>Undo a removal</dd>
              </dl>
            </div>
            <div class="sheet-side">
              <div class="sheet-group">
                <p class="sheet-sec">CHART</p>
                <dl>
                  <dt><kbd>← → h l</kbd></dt><dd>Move along the chart</dd>
                  <dt><kbd>[</kbd> <kbd>]</kbd></dt><dd>Change the range</dd>
                  <dt><kbd>s</kbd></dt><dd>Switch smooth and retro</dd>
                </dl>
              </div>
              <div class="sheet-group">
                <p class="sheet-sec">MENUS</p>
                <dl>
                  <dt><kbd>w</kbd></dt><dd>Open watchlists</dd>
                  <dt><kbd>o</kbd></dt><dd>Open Sort</dd>
                  <dt><kbd>u</kbd></dt><dd>Switch % and ±</dd>
                  <dt><kbd>m</kbd></dt><dd>Open More</dd>
                  <dt><kbd>Esc</kbd></dt><dd>Close</dd>
                </dl>
              </div>
            </div>
          </div>
          <p class="sheet-credit">Stonks demo · Made-up prices</p>
        </div>` : ""}`;
      const $ = (sel) => r.querySelector(sel);
      this.el = {
        animal: $(".animal"), zz: $(".zz"), title: $(".title"), status: $(".status"),
        look: $(".look"), camera: $(".camera"), more: $(".more"), toast: $(".toast"),
        meta: $(".listing-meta"), readout: $(".readout"),
        price: $(".price"), change: $(".change"), ext: $(".ext"), cap: $(".change-cap"),
        chart: $(".chart"), ranges: $(".ranges"), info: $(".info"),
        listCount: $(".list-count"),
        listBtn: $(".list-btn"), listLabel: $(".list-label"),
        orderBtn: $(".order-btn"), orderLabel: $(".order-label"), unitLabel: $(".unit-label"),
        rows: $(".rows"), add: $(".add"), footNote: $(".foot-note"), undo: $(".undo"),
        backdrop: $(".menu-backdrop"), menu: $(".pop-menu"),
        sheet: $(".sheet"), sheetClose: $(".sheet-close"),
      };
      const el = this.el;
      el.animal.addEventListener("click", () => this.replay());
      el.look.addEventListener("click", () => Look.toggle());
      el.change.addEventListener("click", () => { if (this.range === "1D") this.cycleChange(); });

      // Scrubbing on the chart (wait on touch to avoid hijacking vertical scroll).
      let touch;
      const scrub = (e) => { if (!this.stopSweep) this.scrubAt(e.clientX, e.clientY); };
      el.chart.addEventListener("pointerdown", (e) => {
        if (e.pointerType === "touch") { touch = e; el.chart.focus({ preventScroll: true }); }
        else scrub(e);
      });
      el.chart.addEventListener("pointermove", (e) => {
        if (touch) {
          if (Math.abs(e.clientX - touch.clientX) < Math.max(6, Math.abs(e.clientY - touch.clientY))) return;
          touch = null;
        }
        scrub(e);
      });
      el.chart.addEventListener("pointerup", (e) => { if (touch) scrub(e); touch = null; });
      el.chart.addEventListener("pointercancel", () => { touch = null; });
      // Phones send pointerleave on finger-up. Keep the reading until
      // the next tap outside the chart, just as for a keyboard user.
      const clear = () => { if (this.scrub >= 0 && !this.stopSweep) this.endScrub(); };
      el.chart.addEventListener("pointerleave", e => { if (e.pointerType !== "touch") clear(); });
      el.chart.addEventListener("blur", clear);
      r.addEventListener("keydown", (e) => this.key(e));

      if (this.full) {
        r.addEventListener("scroll", ({ target }) => {
          target.classList.add("scrolling");
          clearTimeout(target.fadeTimer);
          target.fadeTimer = setTimeout(() => target.classList.remove("scrolling"), 700);
        }, true);
        el.camera.addEventListener("click", () => this.screenshot());
        el.more.addEventListener("click", () => this.toggleMenu("more", el.more));
        el.listBtn.addEventListener("click", () => this.toggleMenu("list", el.listBtn));
        el.orderBtn.addEventListener("click", () => this.toggleMenu("order", el.orderBtn));
        el.backdrop.addEventListener("click", () => this.closeMenu());
        el.sheetClose.addEventListener("click", () => this.toggleSheet(false, true));
        el.ranges.addEventListener("click", (e) => { const b = e.target.closest("[data-range]"); if (b) this.setRange(b.dataset.range); });
        el.add.addEventListener("click", () => this.find());
        el.undo.addEventListener("click", () => this.undo());
        el.menu.addEventListener("click", (e) => this.handleMenuClick(e));
        el.menu.addEventListener("keydown", (e) => this.handleMenuKey(e));

        el.rows.addEventListener("pointermove", () => el.rows.classList.remove("calm"));
        el.rows.addEventListener("click", (e) => {
          if (this.justDragged) { this.justDragged = false; return; }
          const slot = e.target.closest(".row-slot");
          if (!slot) return;
          const sym = slot.dataset.sym;
          if (e.target.closest(".pin")) this.togglePin(sym);
          else if (e.target.closest(".x")) this.remove(sym, this.listName === "");
          else { this.selectedSym = sym; this.setSymbol(sym); el.rows.classList.remove("calm"); }
        });
        el.rows.addEventListener("contextmenu", (e) => {
          const slot = e.target.closest(".row-slot");
          if (!slot) return;
          e.preventDefault();
          const sym = slot.dataset.sym;
          this.selectedSym = sym;
          this.rowMenuSym = sym;
          this.openMenu("row", slot.querySelector(".row"), { x: e.clientX, y: e.clientY });
        });
        el.rows.addEventListener("focusin", (e) => {
          const slot = e.target.closest(".row-slot");
          if (slot && e.target.classList.contains("row") && this.selectedSym !== slot.dataset.sym) {
            this.selectedSym = slot.dataset.sym;
            this.renderRows();
          }
        });

        // Mouse/pen drag-to-reorder rows in Manual order (never intercepts touch scroll).
        this.bindDrag();
        this.buildRows();
      }
    }

    bindDrag() {
      const rowsEl = this.el.rows;
      let drag = null;
      rowsEl.addEventListener("pointerdown", (e) => {
        if (e.pointerType === "touch" || e.button !== 0) return;
        if (e.target.closest(".pin, .x")) return;
        const slot = e.target.closest(".row-slot");
        if (!slot) return;
        drag = { sym: slot.dataset.sym, startY: e.clientY, active: false, pointerId: e.pointerId, slot };
      });
      const onMove = (e) => {
        if (!drag) return;
        if (!drag.active) {
          if (Math.abs(e.clientY - drag.startY) < 6) return;
          if (this.activeList().order !== "manual") {
            this.say("Switch to manual order to move rows");
            drag = null;
            return;
          }
          drag.active = true;
          this.selectedSym = drag.sym;
          drag.slot.classList.add("dragging");
        }
        const slots = [...rowsEl.querySelectorAll(".row-slot")];
        const list = this.activeList();
        const cur = list.symbols.indexOf(drag.sym);
        if (cur < 0) return;
        let target = cur;
        for (let i = 0; i < slots.length; i++) {
          const rect = slots[i].getBoundingClientRect();
          if (e.clientY >= rect.top && e.clientY <= rect.bottom) { target = i; break; }
          if (i === 0 && e.clientY < rect.top) { target = 0; break; }
          if (i === slots.length - 1 && e.clientY > rect.bottom) { target = i; break; }
        }
        if (target !== cur) {
          list.symbols.splice(cur, 1);
          list.symbols.splice(target, 0, drag.sym);
          this.buildRows();
          this.renderRows();
          const movedSlot = rowsEl.querySelector(`.row-slot[data-sym="${drag.sym}"]`);
          if (movedSlot) { drag.slot = movedSlot; movedSlot.classList.add("dragging"); }
        }
      };
      const onUp = () => {
        if (!drag) return;
        if (drag.active) {
          drag.slot.classList.remove("dragging");
          this.justDragged = true;
          setTimeout(() => { this.justDragged = false; }, 0);
        }
        drag = null;
      };
      addEventListener("pointermove", onMove);
      addEventListener("pointerup", onUp);
      addEventListener("pointercancel", onUp);
    }

    activeList() {
      return this.lists.find((l) => l.name === this.listName) || this.lists[0];
    }

    displayedSymbols() {
      const list = this.activeList();
      const syms = list.symbols.slice();
      if (list.order === "manual") return syms;
      const keyed = syms.map((sym, index) => {
        const s = this.bySym[sym];
        const key = list.order === "symbol" ? sym : Market.quoteAt(s, this.clock).pct;
        return { sym, index, key };
      });
      const first = (list.order === "pct") !== !!list.reversed ? 1 : -1;
      keyed.sort((a, b) => (a.key < b.key ? first : a.key > b.key ? -first : a.index - b.index));
      return keyed.map((k) => k.sym);
    }

    feat() { return this.bySym[this.featuredSym] || this.all[0]; }
    barSymbol() { return (this.pinnedSym && this.bySym[this.pinnedSym]) ? this.bySym[this.pinnedSym] : this.feat(); }
    quote() { return Market.quoteAt(this.feat(), this.clock); }

    series(q = this.quote()) {
      const s = this.feat();
      const key = this.range;
      if (key === "1D") {
        const day = Market.dayAt(s, this.clock, this.holdScale);
        return { s, q, key, pts: day.pts, base: day.base, day };
      }
      const pts = rangeSeries(s, key, q);
      return { s, q, key, pts, base: pts[0].v, day: null };
    }

    buildRows() {
      if (!this.full) return;
      const syms = this.displayedSymbols();
      const list = this.activeList();
      const oneAll = this.listName === "" && this.lists[0].symbols.length === 1;
      if (!syms.length) {
        this.el.rows.innerHTML = '<p class="rows-empty"></p>';
        this.el.rows.firstChild.textContent = "Use + to add your first symbol.";
        return;
      }
      this.el.rows.innerHTML = syms.map((sym) => {
        const s = this.bySym[sym];
        const pinned = sym === this.pinnedSym;
        return `<div class="row-slot" data-sym="${sym}">`
          + `<button type="button" class="row"><span class="who"><span class="sym">${sym}</span><span class="name">${s.name}</span></span><canvas aria-hidden="true"></canvas><span class="nums"><span></span><b></b></span></button>`
          + `<button type="button" class="row-act pin" data-pinned="${pinned}" aria-pressed="${pinned}" aria-label="${pinned ? `Unpin ${sym} from bar` : `Pin ${sym} to bar`}" data-tip="${pinned ? "Unpin from bar" : "Pin to bar"}"></button>`
          + (oneAll ? "" : `<button type="button" class="row-act x" aria-label="Remove ${sym}" data-tip="Remove"></button>`)
          + `</div>`;
      }).join("");
    }

    setClock(m) {
      this.stopReplay();
      this.clock = m;
      const q = this.quote();
      if (this.scrub < 0 && this.drawn?.phase === q.phase && this.drawn.prints.length === q.prints.length) {
        this.renderStatus(q, money(q.price), q.pct, false);
        this.onRender && this.onRender();
        return;
      }
      this.scrub = -1;
      const pts = this.render(q);
      return Sound.barAt(this.chart, pts[pts.length - 1].x);
    }

    priceCell() {
      const widest = Math.max(...this.all.map((s) => Cells.blockCells(money(s.prev * 1.03)).columns));
      const room = this.root.clientWidth - 44 - (innerWidth <= 640 ? 100 : 140);
      return Math.max(4, Math.min(11, Math.floor(room / widest)));
    }

    renderStatus(q, priceText, pct, scrubbed, scrubText = "") {
      const narrow = innerWidth <= 640 || this.root.clientWidth < 380;
      this.el.status.textContent = narrow ? q.statusShort : q.status;
      this.el.status.classList.toggle("live", !!q.live);
      this.el.readout.textContent = scrubbed ? scrubText.toUpperCase() : "";
      this.el.chart.setAttribute("aria-valuetext", `${scrubbed ? scrubText : q.status}, ${priceText}, ${signed(pct, false, "%")}`);
    }

    render(quote) {
      const { s, q, key, pts, base, day } = this.series(quote);
      const retro = Look.retro;
      const el = this.el;
      this.root.dataset.look = Look.value;
      const scrubbed = this.scrub >= 0 && pts[this.scrub];
      this.scrubMinute = scrubbed && day ? pts[this.scrub].m : null;
      const from = scrubbed && day ? day.closeAt(pts[this.scrub].m) : null;
      const close = from ? from.v : day ? q.base : base;
      let shown, scrubText = "";
      if (scrubbed) {
        const read = day ? Market.readingAt(pts, this.scrub, this.clock) : { v: pts[this.scrub].v, status: `At ${rangeLabel(key, pts[this.scrub])}` };
        shown = read.v;
        scrubText = read.status;
      } else {
        shown = q.price;
      }

      // Header animal: bull up, bear down, plain bull when flat (Figures.headerAnimal).
      const dir = tone(((shown - close) / close) * 100);
      const asleep = !scrubbed && day && q.asleep;
      const animalColor = dir === "up" ? COL.up : dir === "down" ? COL.down : COL.muted;
      el.animal.disabled = !pts.length;
      el.animal.hidden = false;
      el.animal.innerHTML = Cells.spriteSVG(Cells.sprite(dir !== "down", asleep), 2, animalColor);
      el.animal.setAttribute("aria-label", "Replay the chart");
      el.zz.innerHTML = asleep ? Cells.spriteSVG(Cells.SLEEP_Z, 2, rgba(COL.fg, 0.5)) : "";
      el.title.innerHTML = `<b class="sym-head">${s.sym}</b><span class="name-head">${s.name}</span>`;

      el.look.innerHTML = retro ? Cells.curveSVG(14, 11, "currentColor") : Cells.markSVG(2, 4, "currentColor");
      el.look.setAttribute("aria-label", retro ? "Switch to smooth" : "Switch to retro");
      el.look.dataset.tip = el.look.getAttribute("aria-label");
      if (el.camera && !this.timers.toast) el.camera.innerHTML = Cells.iconSVG("camera", 3, "currentColor");
      if (el.more) {
        el.more.innerHTML = Cells.iconSVG("more", 3, "currentColor");
        el.more.setAttribute("aria-expanded", String(this.menu === "more"));
        el.more.classList.toggle("active", this.menu === "more");
      }

      // Hero overline: exchange & currency on left, scrub readout on right.
      el.meta.textContent = `${s.exchange} · ${s.currency}`;

      const priceText = money(shown);
      el.price.innerHTML = retro
        ? Cells.blocksSVG(priceText, this.priceCell(), COL.fg, 6)
        : `<span class="smooth-price">${priceText}</span>`;

      const mode = day ? this.changeMode : "pct";
      const move = moveFor(shown, close, mode);
      const inUnit = (m) => signed(m.n, retro, m.pct ? "%" : ` ${s.currency}`);
      el.change.textContent = inUnit(move);
      el.change.className = `change ${tone(move.n) || "flat"}`;
      el.change.disabled = !day;
      el.change.setAttribute("aria-label", `${el.change.textContent}.${day ? " Show the day's change as a percent or an amount." : ""}`);

      this.renderLines({ q, key, day, from, shown, close, scrubbed, mode, move, inUnit });
      this.drawChart({ pts, base, day });

      if (this.full) {
        for (const b of el.ranges.children) b.setAttribute("aria-pressed", String(b.dataset.range === key));
        this.renderInfo(s, q, scrubbed);
        this.renderListHeader();
        this.renderRows();
        if (this.menu === "more" || this.menu === "order") this.renderMenu();
      }

      const i = scrubbed ? this.scrub : pts.length - 1;
      el.chart.setAttribute("aria-label", `${day ? "The day's chart" : `The ${key} chart`}, made-up prices. Use the left and right arrows to check earlier prices.`);
      el.chart.setAttribute("aria-valuenow", String(Math.round((Math.max(0, i) / Math.max(1, pts.length - 1)) * 100)));
      this.renderStatus(q, priceText, ((shown - close) / close) * 100, scrubbed, scrubText);
      this.drawn = q;
      this.onRender && this.onRender();
      return pts;
    }

    // Hero strip lines (Hero.qml + Figures.heroLines): sentence case, no
    // duplicate close move beside After hours, baseline legend on ranges/scrub.
    renderLines({ q, key, day, from, shown, close, scrubbed, mode, move, inUnit }) {
      const el = this.el;
      const retro = Look.retro;
      const moveOf = (to, at) => {
        const m = moveFor(to, at, mode);
        return `<span class="${tone(m.n) || "flat"}">${signed(m.n, retro, m.pct ? "%" : "")}</span>`;
      };
      if (scrubbed && day) {
        el.ext.textContent = `┄ ${from.label} ${money(from.v)}`;
      } else if (!day) {
        el.ext.textContent = `┄ ${key} start ${money(close)}`;
      } else {
        const c = q.close;
        const showSince = c.since && money(q.price) !== money(c.v);
        el.ext.innerHTML = `${c.label} <b>${money(c.v)}</b>`
          + (!showSince && c.from !== null ? ` ${moveOf(c.v, c.from)}` : "")
          + (showSince ? `<span class="ext-since"> · After hours ${moveOf(q.price, c.v)}</span>` : "");
      }
      const otherMode = mode === "abs" ? "pct" : "abs";
      const other = moveFor(shown, close, otherMode);
      const name = scrubbed ? (day ? "" : key) : (!day ? key : q.name);
      el.cap.innerHTML = `${name ? `${name} ` : ""}<span class="${tone(other.n) || "flat"}">${inUnit(other)}</span>`;
      while (el.ext.lastElementChild?.classList.contains("ext-since") && el.ext.scrollWidth > el.ext.clientWidth) {
        el.ext.lastElementChild.remove();
      }
    }

    drawChart({ pts, base, day }) {
      const { ctx, w, h } = Cells.fit(this.el.chart);
      const volumeHeight = h >= 150 && innerHeight >= 680 ? 21 : 0;
      const plotHeight = h - volumeHeight;
      let high = 0, low = 0;
      pts.forEach((p, i) => {
        if (p.v > pts[high].v) high = i;
        if (p.v < pts[low].v) low = i;
      });
      this.marks = high === low ? [] : [high, low].map(i => ({
        i, low: i === low, v: pts[i].v, value: money(pts[i].v),
      }));
      const o = {
        scrub: this.scrub,
        reveal: this.reveal,
        lastCap: day && this.scrub < 0 ? day.lastCap : -1,
        ticks: day ? day.ticks : [],
        aside: day ? day.aside : 0,
        scale: day && this.holdScale ? day.scale : null,
        marks: this.marks,
        fade: !!day && !day.aside,
        hoursInk: day && day.aside ? 0.45 : 0.6,
        hoursAlpha: day && day.aside ? 0.45 : 0.6,
      };
      this.chart = Look.retro
        ? Cells.drawRetro(ctx, w, plotHeight, pts, base, { ...o, pixel: 5, gap: 1, ghost: 0.035 })
        : Cells.drawSmooth(ctx, w, plotHeight, pts, base, o);
      if (volumeHeight) {
        ctx.save();
        ctx.translate(0, h);
        Cells.drawVolume(ctx, w, volumeHeight - 3, pts, this.reveal, this.scrub);
        ctx.restore();
      }
    }

    renderInfo(s, q, point) {
      const week = rangeSeries(s, "1W", q), month = rangeSeries(s, "1M", q), year = rangeSeries(s, "1Y", q);
      const yearLo = Math.min(year.lo, month.lo, week.lo, q.low ?? Infinity);
      const yearHi = Math.max(year.hi, month.hi, week.hi, q.high ?? -Infinity);
      const pe = s.eps > 0;
      const rows = [
        [this.range === "1D" ? "Volume" : "1D vol", Market.big(q.volume)],
        ["Avg vol", Market.big(s.avgVol)],
        ["Mkt cap", Market.big(s.shares * q.price)],
        [pe ? "P/E" : "P/S", (q.price / (pe ? s.eps : s.rps)).toFixed(1)],
        ["52W high", money(yearHi), q.high >= yearHi ? "up" : ""],
        ["52W low", money(yearLo), q.low !== null && q.low <= yearLo ? "down" : ""],
      ];
      if (point) {
        const change = (q.price / point.v - 1) * 100;
        const unit = { "1D": "5 min", "1W": "15 min", "1M": "Hour", "5Y": "Week", ALL: "Month" }[this.range] || "Day";
        rows[0] = ["Since then", signed(change, Look.retro, "%"), tone(change)];
        rows[1] = point.volume ? [unit + " vol", Market.big(point.volume)] : ["", ""];
      }
      rows.forEach(([label, value, color], i) => {
        const row = this.el.info.children[i];
        row.firstChild.textContent = label;
        row.lastChild.textContent = value;
        row.lastChild.className = color || "";
      });
    }

    renderListHeader() {
      const el = this.el;
      const list = this.activeList();
      const sort = sortOf(list.order, list.reversed);
      el.listLabel.textContent = list.label;
      el.listCount.textContent = list.symbols.length;
      const listsOpen = this.menu === "list" || this.menu === "manage";
      el.listBtn.setAttribute("aria-expanded", String(listsOpen));
      el.listBtn.classList.toggle("open", listsOpen);
      el.orderLabel.textContent = sort.button;
      el.unitLabel.textContent = this.changeMode === "abs" ? "±" : "%";
      el.orderBtn.setAttribute("aria-expanded", String(this.menu === "order"));
      el.orderBtn.classList.toggle("open", this.menu === "order");
      el.orderBtn.setAttribute("aria-label", `Sort: ${sort.label}, change as ${this.changeMode === "abs" ? "amount" : "percent"}`);
    }

    rowReading(s) {
      const q = Market.quoteAt(s, this.clock);
      if (this.scrubMinute === null) return q;
      const v = Market.priceAt(q.prints, s.prev, this.scrubMinute);
      return { price: v, base: s.prev, pct: ((v - s.prev) / s.prev) * 100 };
    }

    renderRows() {
      const retro = Look.retro;
      const slots = [...this.el.rows.querySelectorAll(".row-slot")];
      slots.forEach((slot) => {
        const sym = slot.dataset.sym;
        const s = this.bySym[sym];
        const q = this.rowReading(s);
        const row = slot.querySelector(".row");
        const isFeat = sym === this.featuredSym;
        const isSel = sym === this.selectedSym && !isFeat;
        row.setAttribute("aria-current", String(isFeat));
        row.classList.toggle("selected", isSel);
        const nums = row.querySelector(".nums");
        const move = moveFor(q.price, q.base, this.changeMode);
        nums.firstElementChild.textContent = money(q.price);
        nums.lastElementChild.textContent = signed(move.n, retro, move.pct ? "%" : "");
        nums.lastElementChild.className = tone(move.n) || "flat";
        const { ctx, w, h } = Cells.fit(row.querySelector("canvas"));
        const day = Market.dayAt(s, this.clock);
        const o = { scrub: -1, scale: day.scale, aside: day.aside };
        if (retro) Cells.drawRetro(ctx, w, h, day.pts, day.base, { ...o, pixel: 2, gap: 1 });
        else Cells.drawSmooth(ctx, w, h, day.pts, day.base, { ...o, pad: 2, lineWidth: 1.2 });

        const symEl = row.querySelector(".sym");
        const pin = slot.querySelector(".pin");
        const x = slot.querySelector(".x");
        const pinned = sym === this.pinnedSym;
        const startLeft = symEl.offsetLeft + symEl.offsetWidth + 6;
        if (pin) {
          pin.dataset.pinned = String(pinned);
          pin.setAttribute("aria-pressed", String(pinned));
          pin.setAttribute("aria-label", pinned ? `Unpin ${sym} from bar` : `Pin ${sym} to bar`);
          pin.dataset.tip = pinned ? "Unpin from bar" : "Pin to bar";
          pin.style.left = `${startLeft}px`;
          pin.innerHTML = retro ? Cells.spriteSVG(Cells.PIN, 2, "currentColor") : Cells.PIN_SMOOTH_SVG;
        }
        if (x) {
          x.style.left = `${startLeft + 22}px`;
          x.innerHTML = retro ? Cells.spriteSVG(Cells.REMOVE, 2, "currentColor") : "×";
        }
      });
    }

    // ---- Menus (List menu, Sort/Unit menu, More menu, Row context menu)

    toggleMenu(kind, trigger) {
      if (this.menu === kind) this.closeMenu(true);
      else this.openMenu(kind, trigger);
    }

    openMenu(kind, trigger, point = null) {
      this.toggleSheet(false);
      this.menu = kind;
      this.menuTarget = trigger || null;
      this.menuPoint = point;
      this.el.backdrop.hidden = false;
      this.el.menu.hidden = false;
      this.el.menu.dataset.kind = kind;
      this.el.menu.setAttribute("role", kind === "manage" ? "dialog" : "menu");
      this.renderListHeader();
      if (this.el.more) {
        this.el.more.setAttribute("aria-expanded", String(kind === "more"));
        this.el.more.classList.toggle("active", kind === "more");
      }
      this.renderMenu();
      this.positionMenu();
      const first = this.el.menu.querySelector('[aria-checked="true"]') || this.el.menu.querySelector("button");
      first?.focus({ preventScroll: true });
    }

    closeMenu(restoreFocus = false) {
      if (!this.menu) return;
      const target = this.menuTarget;
      this.menu = "";
      this.menuTarget = null;
      this.menuPoint = null;
      this.el.backdrop.hidden = true;
      this.el.menu.hidden = true;
      this.el.menu.innerHTML = "";
      this.renderListHeader();
      if (this.el.more) {
        this.el.more.setAttribute("aria-expanded", "false");
        this.el.more.classList.remove("active");
      }
      if (restoreFocus && target && this.root.contains(target)) target.focus({ preventScroll: true });
    }

    renderMenu() {
      const m = this.el.menu;
      const retro = Look.retro;
      const focused = document.activeElement && m.contains(document.activeElement)
        ? [...m.querySelectorAll('[role^="menuitem"]')].indexOf(document.activeElement) : -1;

      if (this.menu === "list" || this.menu === "membership") {
        const choosing = this.menu === "membership";
        m.setAttribute("aria-label", choosing ? `Choose watchlists for ${this.rowMenuSym}` : "Watchlists");
        m.innerHTML = `<div class="choices"></div>
          <div class="menu-sep" role="separator"></div>
          <div class="list-actions">
            <button type="button" role="menuitem" data-act="new"><span aria-hidden="true">+</span> New watchlist</button>
            ${choosing ? "" : '<button type="button" role="menuitem" data-act="manage">Manage</button>'}
          </div>`;
        const choices = m.querySelector(".choices");
        for (const list of this.lists) {
          const on = choosing ? list.symbols.includes(this.rowMenuSym) : list.name === this.listName;
          const b = document.createElement("button");
          b.type = "button";
          b.className = "menu-item";
          b.setAttribute("role", choosing ? "menuitemcheckbox" : "menuitemradio");
          b.setAttribute("aria-checked", String(on));
          b.dataset.act = choosing ? "toggle-list" : "list";
          b.dataset.val = list.name;
          b.innerHTML = `<span class="menu-mark" aria-hidden="true">${on ? Cells.CHECK_SVG : ""}</span>
            <span class="menu-label"></span><span class="menu-detail">${list.symbols.length}</span>`;
          b.querySelector(".menu-label").textContent = list.label;
          choices.append(b);
        }
        const current = choices.querySelector('[aria-checked="true"]');
        choices.scrollTop = Math.max(0, current.offsetTop + current.offsetHeight - choices.clientHeight);
      } else if (this.menu === "manage") {
        m.setAttribute("aria-label", "Manage watchlists");
        m.innerHTML = `<div class="list-actions"><strong>Manage watchlists</strong><button data-act="back">Done</button></div>
          <div class="choices"></div><div class="list-actions"><button data-act="new">+ New watchlist</button></div>`;
        const choices = m.querySelector(".choices");
        for (const [i, list] of this.lists.entries()) {
          if (!i) continue;
          const row = document.createElement("div");
          row.className = "manage-row";
          row.dataset.index = i;
          row.innerHTML = `<span class="menu-label"></span>
            <button data-act="up" aria-label="Move up" ${i === 1 ? "disabled" : ""}>↑</button>
            <button data-act="down" aria-label="Move down" ${i === this.lists.length - 1 ? "disabled" : ""}>↓</button>
            <button data-act="rename">Rename</button><button data-act="delete">Delete…</button>`;
          row.firstChild.textContent = list.name;
          choices.append(row);
        }
      } else if (this.menu === "order") {
        const list = this.activeList();
        const s = this.feat();
        const q = Market.quoteAt(s, this.clock);
        const pctM = moveFor(q.price, q.base, "pct");
        const absM = moveFor(q.price, q.base, "abs");
        m.setAttribute("aria-label", "Sort and change unit");
        m.innerHTML = `<div class="menu-sec">SORT</div>`
          + SORTS.map((st, idx) => {
            const on = list.order === st.order && list.reversed === st.reversed;
            return `<button type="button" class="menu-item" role="menuitemradio" aria-checked="${on}" data-act="sort" data-val="${idx}">`
              + `<span class="menu-mark" aria-hidden="true">${on ? Cells.CHECK_SVG : ""}</span>`
              + `<span class="menu-label">${st.label}</span>`
              + (st.detail ? `<span class="menu-detail">${st.detail}</span>` : "")
              + `</button>`;
          }).join("")
          + `<div class="menu-sep" role="separator"></div>`
          + `<div class="menu-sec">SHOW CHANGE AS</div>`
          + [["pct", "Percent", pctM, "%"], ["abs", "Amount", absM, ""]].map(([unit, label, mv, suf]) => {
            const on = this.changeMode === unit;
            return `<button type="button" class="menu-item" role="menuitemradio" aria-checked="${on}" data-act="unit" data-val="${unit}">`
              + `<span class="menu-mark" aria-hidden="true">${on ? Cells.CHECK_SVG : ""}</span>`
              + `<span class="menu-label">${label}</span>`
              + `<span class="menu-detail ${tone(mv.n) || "flat"}">${signed(mv.n, retro, suf)}</span></button>`;
          }).join("");
      } else if (this.menu === "more") {
        const bs = this.barSymbol();
        const bq = Market.quoteAt(bs, this.clock);
        const soundOn = Sound.on;
        m.setAttribute("aria-label", "More options");
        m.innerHTML = `<div class="menu-sec">IN THE BAR</div>`
          + FORMS.map((f) => {
            const on = Bar.form === f;
            return `<button type="button" class="menu-item menu-face" role="menuitemradio" aria-checked="${on}" data-act="bar" data-val="${f}">`
              + `<span class="menu-mark" aria-hidden="true">${on ? Cells.CHECK_SVG : ""}</span>`
              + `<span class="face-preview">${pillFaceHTML(f, bs, bq, retro, this.changeMode, { inMenu: true })}</span></button>`;
          }).join("")
          + `<div class="menu-sep" role="separator"></div>`
          + `<button type="button" class="menu-item" role="menuitemcheckbox" aria-checked="${soundOn}" data-act="sounds">`
          + `<span class="menu-label">Sounds</span>`
          + `<span class="switch${soundOn ? " on" : ""}" aria-hidden="true"><i></i></span></button>`
          + `<button type="button" class="menu-item" role="menuitem" data-act="help">`
          + `<span class="menu-label">Keyboard shortcuts</span>`
          + `<span class="menu-detail">?</span></button>`;
        m.querySelectorAll(".face-preview canvas").forEach((cv) => paintPillCanvas(cv, bs, bq, this.clock, retro, true));
      } else if (this.menu === "row") {
        const sym = this.rowMenuSym;
        const pinned = sym === this.pinnedSym;
        const list = this.activeList();
        const inNamed = this.listName !== "";
        const canRemoveAll = this.lists[0].symbols.length > 1;
        m.setAttribute("aria-label", `Actions for ${sym}`);
        const items = [
          `<button type="button" class="menu-item" role="menuitem" data-act="pin" data-val="${sym}"><span class="menu-label">${pinned ? "Unpin from bar" : "Pin to bar"}</span></button>`,
          `<button type="button" class="menu-item" role="menuitem" data-act="choose"><span class="menu-label">Choose watchlists…</span></button>`,
          `<div class="menu-sep" role="separator"></div>`,
        ];
        if (inNamed) {
          items.push(`<button type="button" class="menu-item" role="menuitem" data-act="remove-list" data-val="${sym}"><span class="menu-label">Remove from </span></button>`);
        }
        if (canRemoveAll) {
          items.push(`<button type="button" class="menu-item" role="menuitem" data-act="remove-all" data-val="${sym}"><span class="menu-label">${inNamed ? "Remove from All" : "Remove"}</span></button>`);
        }
        m.innerHTML = items.join("");
        if (inNamed) m.querySelector('[data-act="remove-list"] .menu-label').append(list.label);
      }

      if (focused >= 0) {
        const btns = [...m.querySelectorAll('[role^="menuitem"]')];
        if (btns[focused]) btns[focused].focus({ preventScroll: true });
      }
    }

    positionMenu() {
      const m = this.el.menu;
      const pr = this.root.getBoundingClientRect();
      m.style.top = "";
      m.style.bottom = "";
      m.style.left = "";
      m.style.right = "";
      if (this.menu === "more") {
        const br = this.el.more.getBoundingClientRect();
        m.style.top = `${Math.round(br.bottom - pr.top + 6)}px`;
        m.style.right = "14px";
      } else if (this.menu === "list" || this.menu === "manage") {
        const br = this.el.listBtn.getBoundingClientRect();
        const below = br.bottom - pr.top + 4;
        m.style.top = `${Math.round(below + m.offsetHeight < pr.height - 8 ? below : br.top - pr.top - m.offsetHeight - 8)}px`;
        m.style.left = "14px";
      } else if (this.menu === "order") {
        const br = this.el.orderBtn.getBoundingClientRect();
        const below = Math.round(br.bottom - pr.top + 4);
        m.style.right = "14px";
        m.style.top = `${below}px`;
        if (below + m.offsetHeight > pr.height - 10) {
          m.style.top = `${Math.max(12, Math.round(br.top - pr.top - m.offsetHeight - 4))}px`;
        }
      } else if (this.menu === "row" || this.menu === "membership") {
        const pt = this.menuPoint;
        const left = Math.max(12, Math.min(pr.width - m.offsetWidth - 12, Math.round((pt ? pt.x : pr.left + 40) - pr.left)));
        let top = Math.round((pt ? pt.y : pr.top + pr.height / 2) - pr.top);
        if (top + m.offsetHeight > pr.height - 10) top = Math.max(12, top - m.offsetHeight);
        m.style.left = `${left}px`;
        m.style.top = `${top}px`;
      }
    }

    handleMenuClick(e) {
      const btn = e.target.closest("[data-act]");
      if (!btn) return;
      const { act, val } = btn.dataset;
      if (act === "choose") {
        this.openMenu("membership", this.menuTarget, this.menuPoint);
      } else if (act === "toggle-list") {
        const list = this.lists.find(l => l.name === val);
        const sym = this.rowMenuSym;
        if (!val || (val === this.listName && list.symbols.includes(sym))) {
          this.closeMenu();
          this.remove(sym, !val);
          return;
        }
        const i = list.symbols.indexOf(sym);
        if (i < 0) list.symbols.unshift(sym);
        else list.symbols.splice(i, 1);
        this.renderMenu();
      } else if (act === "manage" || act === "back") {
        this.openMenu(act === "manage" ? "manage" : "list", this.el.listBtn);
      } else if (act === "new" || act === "rename") {
        this.editList(btn);
      } else if (this.menu === "manage") {
        const row = btn.closest(".manage-row");
        const index = Number(row.dataset.index);
        if (act === "delete") {
          row.innerHTML = '<span class="menu-label"></span><button data-act="cancel">Cancel</button><button data-act="confirm">Delete</button>';
          row.firstChild.textContent = `Delete ${this.lists[index].name}?`;
          row.querySelector("button").focus({ preventScroll: true });
          return;
        }
        if (act === "confirm") {
          const [removed] = this.lists.splice(index, 1);
          if (this.listName === removed.name) this.chooseList("");
        } else if (act === "up" || act === "down") {
          const to = index + (act === "up" ? -1 : 1);
          this.lists.splice(to, 0, ...this.lists.splice(index, 1));
        }
        this.openMenu("manage", this.el.listBtn);
      } else if (act === "list") {
        this.chooseList(val);
        this.closeMenu(true);
      } else if (act === "sort") {
        const st = SORTS[Number(val)];
        if (st) {
          const list = this.activeList();
          list.order = st.order;
          list.reversed = st.reversed;
          this.buildRows();
          this.render();
          if (!reducedMotion.matches) this.el.rows.animate([
            { opacity: 0.35, translate: "0 8px" }, { opacity: 1, translate: "0 0" },
          ], { duration: 170, easing: "ease-out" });
        }
        this.closeMenu(true);
      } else if (act === "unit") {
        this.changeMode = val === "abs" ? "abs" : "pct";
        this.render();
        this.closeMenu(true);
      } else if (act === "bar") {
        Bar.set(val);
        this.renderMenu();
      } else if (act === "sounds") {
        Sound.press(Look.retro, joining());
        this.renderMenu();
      } else if (act === "help") {
        this.closeMenu(false);
        this.toggleSheet(true, true);
      } else if (act === "pin") {
        this.togglePin(val);
        this.closeMenu(true);
      } else if (act === "remove-list") {
        this.closeMenu(false);
        this.remove(val, false);
      } else if (act === "remove-all") {
        this.closeMenu(false);
        this.remove(val, true);
      }
    }

    editList(btn) {
      const row = btn.parentElement;
      const list = this.lists[row.dataset.index];
      const editor = document.createElement("form");
      editor.className = "list-editor";
      editor.innerHTML = `<input aria-label="Watchlist name" placeholder="Watchlist name" autocomplete="off" maxlength="120">
        <button type="submit" aria-label="Save">✓</button><button type="button" aria-label="Cancel">×</button>
        <span role="alert"></span>`;
      row.replaceChildren(editor);
      const input = editor.querySelector("input");
      input.value = list?.name || "";
      const error = editor.querySelector('[role="alert"]');
      input.oninput = () => { error.textContent = ""; };
      input.focus();
      input.select();
      const cancel = () => this.openMenu(this.menu, this.menuTarget, this.menuPoint);
      editor.querySelector('[type="button"]').onclick = cancel;
      editor.onkeydown = e => {
        e.stopPropagation();
        if (e.key === "Escape") { e.preventDefault(); cancel(); }
      };
      editor.onsubmit = e => {
        e.preventDefault();
        const name = input.value.replace(/[\p{Cc}\p{Bidi_Control}]/gu, "").replace(/\s+/g, " ").trim();
        const conflict = this.lists.some(l => l !== list && l.label.toUpperCase() === name.toUpperCase());
        if (!name || conflict || (!list && this.lists.length > 100)) {
          error.textContent = !name ? "Name the watchlist" : conflict ? "That name is taken" : "At most 100 watchlists";
          input.focus();
          this.positionMenu();
          return;
        }
        if (list) {
          if (this.listName === list.name) this.listName = name;
          list.name = list.label = name;
          this.renderListHeader();
          cancel();
        } else {
          const choosing = this.menu === "membership";
          this.lists.push({ name, label: name, symbols: choosing ? [this.rowMenuSym] : [], order: "manual", reversed: false });
          if (choosing) { cancel(); return; }
          this.closeMenu();
          this.chooseList(name);
          this.find(true);
        }
      };
    }

    handleMenuKey(e) {
      if (this.menu === "manage") {
        if (e.key === "Escape") this.closeMenu(true);
        e.stopPropagation();
        return;
      }
      const items = [...this.el.menu.querySelectorAll('[role^="menuitem"]')];
      const idx = items.indexOf(document.activeElement);
      const k = e.key;
      if (k === "ArrowDown" || k === "j") {
        e.preventDefault();
        e.stopPropagation();
        items[Math.min(items.length - 1, idx + 1)]?.focus({ preventScroll: true });
      } else if (k === "ArrowUp" || k === "k") {
        e.preventDefault();
        e.stopPropagation();
        items[Math.max(0, idx < 0 ? 0 : idx - 1)]?.focus({ preventScroll: true });
      } else if (k === "Home") {
        e.preventDefault();
        e.stopPropagation();
        items[0]?.focus({ preventScroll: true });
      } else if (k === "End") {
        e.preventDefault();
        e.stopPropagation();
        items[items.length - 1]?.focus({ preventScroll: true });
      } else if (k === "Escape"
        || (this.menu === "list" && k === "w")
        || (this.menu === "order" && k === "o")
        || (this.menu === "more" && k === "m")) {
        e.preventDefault();
        e.stopPropagation();
        this.closeMenu(true);
      }
    }

    chooseList(name) {
      if (this.listName === name) return;
      this.listName = name;
      const syms = this.displayedSymbols();
      if (syms.length && !syms.includes(this.featuredSym)) {
        this.featuredSym = syms[0];
        this.scrub = -1;
      }
      if (syms.length && !syms.includes(this.selectedSym)) this.selectedSym = syms[0];
      this.buildRows();
      this.render();
    }

    // ---- Notes, toast, screenshot

    say(text, ms = 2600) {
      if (!this.full) return;
      clearTimeout(this.timers.note);
      this.el.footNote.textContent = text;
      this.el.footNote.hidden = false;
      this.el.add.hidden = true;
      this.timers.note = setTimeout(() => {
        this.el.footNote.hidden = true;
        this.el.add.hidden = false;
        this.timers.note = 0;
      }, ms);
    }

    toast(html, ms) {
      clearTimeout(this.timers.toast);
      this.el.toast.innerHTML = html;
      this.el.toast.hidden = false;
      this.timers.toast = setTimeout(() => {
        this.el.toast.hidden = true;
        this.timers.toast = 0;
        this.render();
      }, ms);
    }

    screenshot() {
      Sound.wake();
      Sound.play(Look.retro, "shutter");
      this.el.camera.innerHTML = Cells.iconSVG("cameraLit", 3, "currentColor");
      this.root.classList.remove("flash");
      void this.root.offsetWidth;
      this.root.classList.add("flash");
      this.toast(`Stonks saves just the chart. <a href="#screenshot">See a screenshot</a>`, 5000);
    }

    // ---- Pin, remove, restore, reorder

    togglePin(sym) {
      if (!sym || !this.lists[0].symbols.includes(sym)) return;
      this.pinnedSym = this.pinnedSym === sym ? "" : sym;
      this.render();
    }

    remove(sym, everywhere = true) {
      if (!sym) return;
      const allList = this.lists[0];
      if (everywhere && allList.symbols.length <= 1) {
        this.say("Keep at least one symbol");
        return;
      }
      const prevDisplayed = this.displayedSymbols();
      const prevIdx = prevDisplayed.indexOf(sym);
      const places = [];
      const targets = everywhere ? this.lists : [this.activeList()];
      for (const l of targets) {
        const at = l.symbols.indexOf(sym);
        if (at >= 0) {
          places.push({ list: l, at });
          l.symbols.splice(at, 1);
        }
      }
      if (!places.length) return;
      const wasFeatured = this.featuredSym === sym;
      const wasPinned = everywhere && this.pinnedSym === sym;
      if (wasPinned) this.pinnedSym = "";
      const nextDisplayed = this.displayedSymbols();
      const neighbor = nextDisplayed[Math.min(prevIdx, nextDisplayed.length - 1)] || allList.symbols[0];
      if (wasFeatured && neighbor) this.featuredSym = neighbor;
      if (nextDisplayed.length) this.selectedSym = neighbor;
      const removal = { sym, places, wasFeatured, left: this.featuredSym, wasPinned };
      this.undoable = removal;
      Sound.wake();
      Sound.play(Look.retro, "remove");
      clearTimeout(this.timers.undo);
      this.el.undo.textContent = `Undo ${sym}`;
      this.el.undo.hidden = false;
      this.timers.undo = setTimeout(() => { this.el.undo.hidden = true; }, 5000);
      this.listChanged();
      this.el.rows.classList.add("calm");
    }

    restore(rec) {
      const inside = this.root.contains(document.activeElement);
      for (const { list, at } of rec.places) {
        if (this.lists.includes(list) && !list.symbols.includes(rec.sym)) {
          list.symbols.splice(Math.min(at, list.symbols.length), 0, rec.sym);
        }
      }
      if (rec.wasFeatured && this.featuredSym === rec.left) this.featuredSym = rec.sym;
      if (rec.wasPinned && !this.pinnedSym) this.pinnedSym = rec.sym;
      this.selectedSym = rec.sym;
      this.undoable = null;
      clearTimeout(this.timers.undo);
      this.el.undo.hidden = true;
      this.listChanged(inside);
    }

    undo() {
      if (!this.undoable) { this.say("Nothing to undo"); return; }
      Sound.wake();
      Sound.play(Look.retro, "undo");
      this.restore(this.undoable);
    }

    find(filling = false) {
      const box = this.root.querySelector(".finder");
      const input = box.querySelector("input");
      const results = box.querySelector(".matches");
      const list = this.activeList();
      const done = box.querySelector(".finish");
      done.hidden = !filling;
      const close = () => { box.hidden = true; this.el.add.focus({ preventScroll: true }); };
      done.onclick = close;
      let current;
      const highlight = row => {
        current?.classList.remove("current");
        current = row;
        current?.classList.add("current");
      };
      const filter = () => {
        const query = input.value.trim().toLowerCase();
        // Added rows come first, then the remaining symbols in All's order.
        const pool = filling
          ? Array.from(new Set([...list.symbols, ...this.lists[0].symbols]), sym => this.bySym[sym])
          : this.all;
        const matches = pool.filter(s => (s.sym + " " + s.name).toLowerCase().includes(query));
        results.innerHTML = matches.map(({ sym, name }) =>
          `<button type="button" class="menu-item" data-sym="${sym}" ${filling && list.symbols.includes(sym) ? "disabled" : ""}><span class="menu-label">${sym}<small>${name}</small></span>`
          + `<span class="menu-detail">${list.symbols.includes(sym) ? (filling ? "Added" : "Show") : "Add"}</span></button>`
        ).join("") || '<p role="status">Clear the search to see the demo symbols.</p>';
        highlight(results.querySelector("button:enabled"));
      };
      results.onpointermove = e => {
        const row = e.target.closest("button:enabled");
        if (row && row !== current && e.pointerType === "mouse") {
          if (results.contains(document.activeElement)) input.focus({ preventScroll: true });
          highlight(row);
        }
      };
      results.onfocusin = e => highlight(e.target);
      box.onfocusout = e => { if (!box.contains(e.relatedTarget)) box.hidden = true; };
      results.onmousedown = e => e.preventDefault();
      box.onkeydown = e => {
        e.stopPropagation();
        if (e.key === "Escape") { e.preventDefault(); close(); }
        if (e.target === done) return;
        if (e.target === input && e.key === "Enter" && !e.isComposing) {
          e.preventDefault();
          current?.click();
        }
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          const rows = [...results.querySelectorAll("button:enabled")];
          const next = rows[rows.indexOf(current) + (e.key === "ArrowDown" ? 1 : -1)];
          if (next) {
            if (e.target === input) highlight(next);
            else next.focus({ preventScroll: true });
            next.scrollIntoView({ block: "nearest" });
          }
        }
      };
      results.onclick = e => {
        const sym = e.target.closest("button")?.dataset.sym;
        if (!sym) return;
        if (filling) input.focus({ preventScroll: true });
        else close();
        this.selectedSym = sym;
        if (list.symbols.includes(sym)) {
          this.setSymbol(sym);
        } else {
          for (const target of [this.lists[0], list]) {
            if (!target.symbols.includes(sym)) target.symbols.unshift(sym);
          }
          if (this.undoable?.sym === sym) { this.undoable = null; this.el.undo.hidden = true; }
          Sound.play(Look.retro, "add");
          this.listChanged();
          if (filling) { input.value = ""; filter(); results.scrollTop = 0; }
        }
      };
      input.oninput = filter;
      input.value = "";
      box.hidden = false;
      filter();
      input.focus();
    }

    moveSelected(delta) {
      const list = this.activeList();
      if (list.order !== "manual") {
        this.say("Switch to manual order to move rows");
        return;
      }
      const from = list.symbols.indexOf(this.selectedSym);
      const to = from + delta;
      if (from < 0 || to < 0 || to >= list.symbols.length) return;
      list.symbols.splice(from, 1);
      list.symbols.splice(to, 0, this.selectedSym);
      this.listChanged(this.root.contains(document.activeElement));
    }

    listChanged(inside = this.root.contains(document.activeElement)) {
      this.buildRows();
      this.render();
      const now = document.activeElement;
      if (inside && (!this.root.contains(now) || now.offsetParent === null)) {
        const btn = this.el.rows.querySelector(`.row-slot[data-sym="${this.selectedSym}"] .row`)
          || this.el.rows.querySelector(".row");
        (btn || this.el.chart).focus({ preventScroll: true });
      }
    }

    setSymbol(sym) {
      this.stopReplay();
      if (typeof sym === "number") {
        const syms = this.displayedSymbols();
        if (!syms.length) return;
        sym = syms[(sym + syms.length) % syms.length];
      }
      if (!this.bySym[sym]) return;
      this.featuredSym = sym;
      this.scrub = -1;
      this.render();
    }

    stepSymbol(d) {
      const syms = this.displayedSymbols();
      if (!syms.length) return;
      const cur = Math.max(0, syms.indexOf(this.featuredSym));
      const next = syms[(cur + d + syms.length) % syms.length];
      this.selectedSym = next;
      this.setSymbol(next);
    }

    setRange(key) {
      this.stopReplay();
      this.range = key;
      this.scrub = -1;
      this.render();
    }

    stepRange(d) {
      const keys = RANGES.map((r) => r[0]);
      const k = keys.indexOf(this.range);
      this.setRange(keys[Math.max(0, Math.min(keys.length - 1, k + d))]);
    }

    // Toggle between percent (%) and amount (±) — no obsolete open unit.
    cycleChange() {
      this.changeMode = this.changeMode === "pct" ? "abs" : "pct";
      this.render();
    }

    endScrub() {
      this.stopReplay();
      this.scrub = -1;
      this.chimed = -1;
      this.render();
    }

    scrubTo(i, again) {
      this.stopReplay();
      this.scrub = i;
      const pts = this.render();
      const bar = Sound.barAt(this.chart, pts[i].x);
      if (bar !== this.chimed || again) Sound.chime(Look.retro, bar);
      this.chimed = bar;
    }

    scrubAt(clientX, clientY) {
      const { pts } = this.series();
      if (!pts.length) return;
      const rect = this.el.chart.getBoundingClientRect();
      const x = clientX - rect.left, y = clientY - rect.top;
      const hit = this.marks.find(({ box }) => box && x >= box.left - 3 && x <= box.right + 3 && y >= box.y - 3 && y <= box.y + 14);
      this.scrubTo(hit ? hit.i : nearest(pts, this.chart, this.el.chart, clientX), false);
    }

    // User-triggered replay plays sound; under reduced motion it plays the
    // chart's melody without sweeping the chart. Auto attract-mode runs only
    // visually without sound and never runs under reduced motion.
    replay({ auto = false } = {}) {
      this.stopReplay();
      const { pts } = this.series();
      if (!pts.length) return;
      if (reducedMotion.matches) {
        if (auto) return;
        Sound.wake();
        this.scrub = -1;
        this.reveal = 1;
        this.render();
        this.stopAudio = audioReplay(pts, this.chart, () => { this.stopAudio = null; });
        return;
      }
      if (!auto) Sound.wake();
      this.stopSweep = sweep(pts, this.chart, (i, reveal) => {
        if (i < 0) this.stopSweep = null;
        this.scrub = i;
        this.reveal = reveal;
        this.render();
      }, { auto });
    }

    stopReplay() {
      if (this.stopSweep) this.stopSweep();
      this.stopSweep = null;
      if (this.stopAudio) this.stopAudio();
      this.stopAudio = null;
      this.reveal = 1;
    }

    toggleSheet(open, moveFocus = false) {
      if (!this.el.sheet) return;
      const next = open ?? !this.sheetOpen;
      if (next) this.closeMenu(false);
      this.sheetOpen = next;
      this.el.sheet.hidden = !next;
      if (moveFocus) {
        if (next) {
          this.el.sheet.scrollTop = 0;
          this.el.sheetClose.focus({ preventScroll: true });
          this.el.sheetClose.scrollIntoView({ block: "nearest" });
        } else this.el.chart.focus({ preventScroll: true });
      }
    }

    key(e) {
      if (e.metaKey || e.altKey) return;
      if (this.menu) return;
      const k = e.key;
      if (e.ctrlKey) {
        if (!this.full) return;
        if (k.toLowerCase() === "z") { e.preventDefault(); this.undo(); }
        else if (k === "ArrowUp") { e.preventDefault(); this.moveSelected(-1); }
        else if (k === "ArrowDown") { e.preventDefault(); this.moveSelected(1); }
        return;
      }
      const onButton = e.target.tagName === "BUTTON";
      const { pts } = this.series();
      let handled = true;
      if (k === "?" && this.full) this.toggleSheet(undefined, true);
      else if (k === "Escape") {
        if (this.sheetOpen) this.toggleSheet(false, true);
        else if (this.scrub >= 0) this.endScrub();
        else handled = false;
      } else if (this.sheetOpen) {
        handled = false;
      } else if (["ArrowLeft", "h", "ArrowRight", "l"].includes(k) && pts.length) {
        const from = this.scrub >= 0 ? this.scrub : pts.length - 1;
        this.scrubTo(Math.max(0, Math.min(pts.length - 1, from + (k === "ArrowLeft" || k === "h" ? -1 : 1))), true);
      } else if (!this.full) handled = false;
      else if (k === "[" || k === "]") this.stepRange(k === "[" ? -1 : 1);
      else if (k === "a" || k === "/") this.find();
      else if (k === "p") this.togglePin(this.selectedSym);
      else if (k === "u") this.cycleChange();
      else if (k === "w") this.openMenu("list", this.el.listBtn);
      else if (k === "o") this.openMenu("order", this.el.orderBtn);
      else if (k === "m") this.openMenu("more", this.el.more);
      else if (k === "x" || k === "Delete" || k === "Backspace") { if (!e.repeat) this.remove(this.selectedSym, this.listName === ""); }
      else if (["ArrowUp", "k", "ArrowDown", "j", "Home", "End"].includes(k)) {
        const syms = this.displayedSymbols();
        if (!syms.length) return;
        const cur = Math.max(0, syms.indexOf(this.selectedSym));
        let next = cur;
        if (k === "Home") next = 0;
        else if (k === "End") next = syms.length - 1;
        else next = (cur + (k === "ArrowUp" || k === "k" ? -1 : 1) + syms.length) % syms.length;
        this.selectedSym = syms[next];
        if (e.target.classList.contains("row")) {
          this.el.rows.querySelector(`.row-slot[data-sym="${this.selectedSym}"] .row`)?.focus({ preventScroll: true });
        }
        this.renderRows();
      } else if ((k === "Enter" || k === " ") && !onButton) this.setSymbol(this.selectedSym);
      else handled = false;
      if (handled) e.preventDefault();
    }
  }

  // ---- The hero's panel (6 made-up arcade listings, 3 watchlists)

  const hero = new Popup(document.getElementById("demo"), {
    symbols: Market.SYMBOLS,
    lists: Market.LISTS,
    clock: HERO_CLOCK,
    full: true,
  });

  const recording = document.getElementById("recording");
  const video = recording.querySelector("video");
  document.querySelector(".watch").addEventListener("click", () => {
    recording.showModal();
    video.play().catch(() => {});
  });
  function showLinkedFilm() {
    if (location.hash === "#film") {
      video.preload = "metadata";
      recording.showModal();
    } else if (recording.open) {
      recording.close();
    }
  }
  window.addEventListener("hashchange", showLinkedFilm);
  showLinkedFilm();
  recording.addEventListener("close", () => {
    video.pause();
    video.currentTime = 0;
    if (location.hash === "#film") window.history.replaceState(window.history.state, "", location.pathname + location.search);
  });

  // ---- One day: a panel held in view while the clock follows the scroll.

  const daySection = document.getElementById("day");
  const dayPop = new Popup(document.getElementById("daypop"), { symbols: [Market.SYMBOLS[0]], clock: Market.PRE, full: false, holdScale: true });
  const clockDigits = daySection.querySelector(".clock-digits");
  const track = daySection.querySelector(".day-track");
  const LAST = 23 * 60 + 55;
  const STOPS = [[0, Market.PRE], [0.2, Market.OPEN], [0.65, Market.CLOSE], [1, LAST]];
  function clockFor(p) {
    for (let i = 1; i < STOPS.length; i++) {
      const [p0, m0] = STOPS[i - 1];
      const [p1, m1] = STOPS[i];
      if (p <= p1) return Math.round(m0 + ((m1 - m0) * (p - p0)) / (p1 - p0));
    }
    return LAST;
  }
  let dayCell = 0;
  function paintClock() {
    const cell = innerWidth <= 640 ? 6 : 12;
    const text = Market.hhmm(dayPop.clock);
    if (clockDigits.dataset.text === text && dayCell === cell) return;
    clockDigits.dataset.text = text;
    dayCell = cell;
    clockDigits.innerHTML = Cells.blocksSVG(text, cell, COL.fg, 5, 0.06);
  }
  dayPop.onRender = paintClock;
  const sticky = track.firstElementChild;
  function dayProgress() {
    const travel = track.offsetHeight - sticky.offsetHeight;
    const top = parseFloat(getComputedStyle(sticky).top) || 0;
    return Math.max(0, Math.min(1, (top - track.getBoundingClientRect().top) / Math.max(1, travel)));
  }

  const bells = [Market.OPEN, Market.CLOSE];
  let nextNote = 0, lastBell = 0;
  function showDay(p, quiet) {
    const before = dayPop.clock;
    const now = clockFor(p);
    if (now === before) return;
    const bar = dayPop.setClock(now);
    const changed = bar !== undefined && dayPop.chimed !== bar;
    if (bellNamed && (quiet || now < lastBell || now >= lastBell + 60)) nameBell(0);
    if (quiet || now < lastBell - 10) lastBell = 0;
    if (quiet || !Sound.heard) {
      if (changed) dayPop.chimed = bar;
      return;
    }
    const time = performance.now();
    const bell = bells.find((m) => before < m && now >= m);
    if (bell && bell !== lastBell) {
      dayPop.chimed = bar;
      lastBell = bell;
      ringBell(bell);
      nextNote = time + 240;
    } else if (changed && time >= nextNote && !bells.some((m) => now < m && clockFor(target) >= m)) {
      dayPop.chimed = bar;
      Sound.chime(Look.retro, bar);
      nextNote = time + 110;
    }
  }

  let position = 0, target = 0, frame = 0, lastFrame = 0;
  function advance(time) {
    const dt = lastFrame ? time - lastFrame : 16;
    lastFrame = time;
    position += (target - position) * (1 - Math.exp(-dt / 46));
    if (Math.abs(target - position) < 0.002) position = target;
    showDay(position, false);
    frame = position === target ? 0 : requestAnimationFrame(advance);
  }
  function followScroll(reset = false) {
    if (reducedMotion.matches) return;
    const p = dayProgress();
    if (reset || performance.now() < linkScroll || Math.abs(p - target) > 0.25) {
      cancelAnimationFrame(frame);
      frame = 0;
      position = target = p;
      showDay(p, true);
    } else if (p !== target) {
      target = p;
      if (!frame) {
        lastFrame = 0;
        frame = requestAnimationFrame(advance);
      }
    }
  }

  const place = daySection.querySelector(".clock-place");
  place.innerHTML = [place.textContent, "OPENING BELL", "CLOSING BELL"].map((t, i) => `<span${i ? "" : ' class="shown"'}>${t}</span>`).join("");
  let bellNamed = 0;
  async function ringBell(bell) {
    const rang = await Sound.play(Look.retro, "bell");
    if (rang && lastBell === bell && dayPop.clock >= bell && dayPop.clock < bell + 60) {
      nameBell(bell === Market.OPEN ? 1 : 2);
    }
  }
  function nameBell(i) {
    [...place.children].forEach((s, k) => s.classList.toggle("shown", k === i));
    clearTimeout(bellNamed);
    bellNamed = i ? setTimeout(() => nameBell(0), 2000) : 0;
  }
  let linkScroll = 0;
  document.addEventListener("click", (e) => { if (e.target.closest('a[href^="#"]')) linkScroll = performance.now() + 1500; });
  function setDayMode() {
    daySection.classList.toggle("still", reducedMotion.matches);
    if (reducedMotion.matches) {
      cancelAnimationFrame(frame);
      frame = 0;
      showDay(1, true);
    } else followScroll(true);
  }
  addEventListener("scroll", () => followScroll(), { passive: true });
  reducedMotion.addEventListener("change", setDayMode);
  addEventListener("load", setDayMode);

  // ---- Both bars follow the pinned stock (or the featured stock) and open the panel.

  const pills = document.querySelectorAll(".pill");

  function renderPill() {
    const s = hero.barSymbol();
    const q = Market.quoteAt(s, HERO_CLOCK);
    const move = moveFor(q.price, q.base, hero.changeMode);
    const small = innerWidth <= 640;
    const html = pillFaceHTML(Bar.form, s, q, Look.retro, hero.changeMode, { inMenu: false, small });
    const pinNote = hero.pinnedSym ? " Pinned." : "";
    const label = `Stonks ticker with ${{ sparkline: "a sparkline", full: "a sparkline and price", arrow: "an arrow", text: "the price as text", icon: "an icon for the day" }[Bar.form]}. Demo with made-up prices. Change for ${s.sym}, ${signed(move.n, false, move.pct ? "%" : " USD")}.${pinNote} Click for the watchlist. Right-click to change styles.`;
    for (const pill of pills) {
      pill.innerHTML = html;
      pill.classList.toggle("full", Bar.form === "full");
      pill.classList.toggle("pinned", !!hero.pinnedSym);
      pill.setAttribute("aria-label", label);
      paintPillCanvas(pill.querySelector("canvas"), s, q, HERO_CLOCK, Look.retro, small);
    }
    formButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.form === Bar.form)));
  }

  let wheelSum = 0, wheelAt = 0;
  for (const pill of pills) {
    pill.addEventListener("click", () => {
      hero.toggleSheet(false);
      hero.closeMenu(false);
      hero.el.chart.focus({ preventScroll: true });
      hero.root.scrollIntoView({ block: "start", behavior: reducedMotion.matches ? "instant" : "smooth" });
    });
    pill.addEventListener("contextmenu", (e) => { e.preventDefault(); Bar.cycle(); });
    pill.addEventListener("wheel", (e) => {
      e.preventDefault();
      wheelSum += e.deltaY;
      const now = performance.now();
      if (Math.abs(wheelSum) < 40 || now - wheelAt < 120) return;
      const d = wheelSum > 0 ? 1 : -1;
      wheelSum = 0; wheelAt = now;
      if (!hero.pinnedSym) hero.stepSymbol(d);
      if (!reducedMotion.matches) {
        const offset = hero.pinnedSym ? 3 : 11;
        for (const ticker of pills) ticker.animate([
          { translate: `0 ${d * offset}px`, opacity: hero.pinnedSym ? 1 : 0.4 },
          { translate: "0 0", opacity: 1 },
        ], { duration: 150, easing: "ease-out" });
      }
    }, { passive: false });
  }
  formButtons.forEach((b) => b.addEventListener("click", () => Bar.set(b.dataset.form)));
  Bar.on(renderPill);
  hero.onRender = renderPill;

  // ---- Themes, in either look: real renders of the same screen.

  const THEMES = [
    ["tokyo-night", "Tokyo Night", "#1A1B26"], ["anduril-bluechip", "Anduril Bluechip", "#0A0B0C"], ["catppuccin", "Catppuccin", "#1E1E2E"], ["ethereal", "Ethereal", "#060B1E"],
    ["everforest", "Everforest", "#2D353B"], ["gruvbox", "Gruvbox", "#282828"], ["hackerman", "Hackerman", "#0B0C16"],
    ["jade-horse", "Jade Horse", "#142620"], ["kanagawa", "Kanagawa", "#1F1F28"], ["last-horizon", "Last Horizon", "#0C0B0C"], ["lumon", "Lumon", "#16242D"],
    ["matte-black", "Matte Black", "#121212"], ["miasma", "Miasma", "#222222"], ["nord", "Nord", "#2E3440"],
    ["osaka-jade", "Osaka Jade", "#111C18"], ["retro-82", "Retro 82", "#05182E"], ["ristretto", "Ristretto", "#2C2525"],
    ["solitude", "Solitude", "#101315"], ["starship", "Starship", "#1C1C1E"], ["vantablack", "Vantablack", "#000000"],
    ["catppuccin-latte", "Catppuccin Latte", "#EFF1F5", true], ["flexoki-light", "Flexoki Light", "#FFFCF0", true],
    ["lupine", "Lupine", "#FAFAFA", true], ["rose-pine", "Rosé Pine", "#FAF4ED", true], ["white", "White", "#FFFFFF", true],
  ];
  const themeImg = document.querySelector(".theme-shot img");
  const themeGround = document.querySelector(".theme-ground");
  const themeCap = document.querySelector(".theme-shot figcaption");
  const lookButtons = document.querySelectorAll("[data-look]");
  let theme = THEMES[0];
  const themeSrc = (file, look) => `img/themes/${file}-${look}.webp`;

  async function showTheme() {
    const [file, name, ground] = theme;
    const look = Look.value;
    for (const b of document.querySelectorAll("[data-theme]")) b.setAttribute("aria-pressed", String(b.dataset.theme === file));
    lookButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.look === look)));
    const src = themeSrc(file, look);
    const next = new Image();
    next.src = src;
    try { await next.decode(); } catch { /* shown below as it loads */ }
    if (src !== themeSrc(theme[0], Look.value)) return;
    themeImg.src = src;
    themeImg.alt = `NVIDIA after hours in ${name}. The ${look === "retro" ? "pixel chart" : "smooth curve"} peaks at $217.75.`;
    themeGround.style.backgroundColor = ground;
    themeCap.textContent = `${name} · ${look === "retro" ? "Retro" : "Smooth"}`;
  }
  for (const [file, name, ground, light] of THEMES) {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.theme = file;
    b.style.setProperty("--sw", ground);
    b.textContent = name;
    b.addEventListener("click", () => { theme = THEMES.find((t) => t[0] === file); showTheme(); });
    b.addEventListener("pointerenter", () => { new Image().src = themeSrc(file, Look.value); });
    document.querySelector(`.chips[data-group="${light ? "light" : "dark"}"]`).appendChild(b);
  }
  lookButtons.forEach((b) => b.addEventListener("click", () => Look.set(b.dataset.look)));
  Look.on(showTheme);

  // ---- Look shortcut: s switches between smooth and retro anywhere on the page.

  document.addEventListener("keydown", (e) => {
    if (e.metaKey || e.altKey || e.ctrlKey || e.repeat) return;
    if (e.target.closest("dialog, input, textarea, select, [contenteditable]")) return;
    if (e.key === "s") Look.toggle();
  });

  // ---- The topbar speaker button, synced with Sound and More menu.

  const SPEAKER = {
    on: ["soundOn", "Turn sounds off"],
    off: ["soundOff", "Turn sounds on"],
    waiting: ["soundWaiting", "Start sounds"],
  };
  function paintSpeakers() {
    const state = !Sound.on ? "off" : Sound.heard ? "on" : "waiting";
    const [icon, label] = SPEAKER[state];
    document.querySelectorAll("[data-sound-toggle]").forEach((b) => {
      b.querySelector(".speaker-icon").innerHTML = Cells.iconSVG(icon, 3, "currentColor");
      b.dataset.state = state;
      b.setAttribute("aria-pressed", String(state === "on"));
      b.setAttribute("aria-label", label);
      b.dataset.tip = label;
    });
  }
  document.addEventListener("click", (e) => {
    if (!e.target.closest("[data-sound-toggle]")) return;
    const activeAuto = hero.stopSweep && hero.stopSweep.join;
    Sound.press(Look.retro, joining());
    if (Sound.on && activeAuto) hero.stopSweep.join();
  });
  Sound.onChange(paintSpeakers);

  // The hero's invitation: while sound waits for the reader's first click
  // or key, the button beneath the panel replays the day with
  // its sound (and under reduced motion, hears the replay without sweeping).
  const hear = document.createElement("button");
  hear.type = "button";
  hear.className = "hear";
  hear.hidden = true;
  hear.innerHTML = `<span class="speaker-icon" aria-hidden="true">${Cells.iconSVG("soundOn", 3, "currentColor")}</span>Hear the replay`;
  document.querySelector(".demo-wrap figcaption").append(hear);
  let held = false, release = 0;
  const letGo = () => { clearTimeout(release); held = false; paintHear(); };
  for (const type of ["pointerdown", "keydown"]) hear.addEventListener(type, () => { clearTimeout(release); held = true; });
  hear.addEventListener("click", () => {
    Sound.wake();
    if (hero.stopSweep) hero.stopSweep.join();
    else hero.replay();
    letGo();
  });
  for (const type of ["pointerup", "pointercancel", "keyup"]) {
    addEventListener(type, () => { if (held) { clearTimeout(release); release = setTimeout(letGo, 300); } });
  }
  const paintHear = () => {
    const gone = !Sound.on || (Sound.heard && !held);
    if (gone && document.activeElement === hear) hero.el.chart.focus({ preventScroll: true });
    hear.hidden = gone;
  };
  Sound.onChange(paintHear);

  // ---- Sound test: a made-up day to run the pointer along, and every
  // sound on a pad of its own, in the page's look's voice.

  const strip = document.querySelector("#sound .chimes");
  const stripDay = Market.dayAt(Market.SYMBOLS[0], Market.POST_END);
  const stripPts = stripDay.pts;
  const soundState = document.querySelector(".sound-state");
  let stripScrub = -1, stripReveal = 1, stripChart = null, stripChimed = -1, stopStrip = null, stopStripAudio = null;

  function stopStripAll() {
    if (stopStrip) stopStrip();
    stopStrip = null;
    if (stopStripAudio) stopStripAudio();
    stopStripAudio = null;
    stripReveal = 1;
  }

  function drawStrip() {
    const { ctx, w, h } = Cells.fit(strip);
    const o = { scrub: stripScrub, reveal: stripReveal, ticks: stripDay.ticks, fade: true };
    stripChart = Look.retro
      ? Cells.drawRetro(ctx, w, h, stripPts, stripDay.base, { ...o, pixel: 5, gap: 1, ghost: 0.035 })
      : Cells.drawSmooth(ctx, w, h, stripPts, stripDay.base, o);
    const p = stripPts[stripScrub >= 0 ? stripScrub : stripPts.length - 1];
    strip.setAttribute("aria-valuenow", String(Math.round(p.x * 100)));
    strip.setAttribute("aria-valuetext", `${Market.hhmm(p.m)}, ${money(p.v)}`);
  }
  function stripTo(i, again) {
    stopStripAll();
    stripScrub = i;
    drawStrip();
    const bar = i < 0 ? -1 : Sound.barAt(stripChart, stripPts[i].x);
    if (bar !== stripChimed || again) Sound.chime(Look.retro, bar);
    stripChimed = bar;
  }
  function stripReplay() {
    stopStripAll();
    stripScrub = -1;
    stripReveal = 1;
    drawStrip();
    Sound.wake();
    if (reducedMotion.matches) {
      stopStripAudio = audioReplay(stripPts, stripChart, () => { stopStripAudio = null; });
      return;
    }
    stopStrip = sweep(stripPts, stripChart, (i, reveal) => {
      if (i < 0) stopStrip = null;
      stripScrub = i;
      stripReveal = reveal;
      drawStrip();
    });
  }
  const stripAt = (e) => {
    stripTo(nearest(stripPts, stripChart, strip, e.clientX), false);
  };
  strip.addEventListener("pointermove", (e) => { if (!stopStrip) stripAt(e); });
  strip.addEventListener("pointerdown", (e) => { if (!stopStrip) stripAt(e); });
  strip.addEventListener("pointerleave", () => { if (!stopStrip && stripScrub >= 0) stripTo(-1); });
  strip.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const from = stripScrub >= 0 ? stripScrub : stripPts.length - 1;
    stripTo(Math.max(0, Math.min(stripPts.length - 1, from + (e.key === "ArrowLeft" ? -1 : 1))), true);
  });
  document.querySelector("#sound .pads").addEventListener("click", (e) => {
    const pad = e.target.closest("[data-sound]");
    if (!pad) return;
    if (pad.dataset.sound === "replay") stripReplay();
    else {
      stopStripAll();
      Sound.wake();
      Sound.play(Look.retro, pad.dataset.sound);
    }
  });

  function paintSoundState() {
    if (!Sound.on) soundState.textContent = "Sound is off. Click the speaker to turn it on.";
    else if (!Sound.heard) soundState.textContent = "Click or press a key to hear the sounds.";
    else soundState.textContent = `Press s to hear ${Look.retro ? "Smooth" : "Retro"} instead.`;
  }
  Sound.onChange(paintSoundState);
  Look.on(() => { stripTo(-1); paintSoundState(); });

  // ---- The screenshot: Stonks' own picture, in the page's look.

  const shareImg = document.querySelector(".share-shot img");
  const showShare = () => {
    shareImg.src = shareImg.dataset.lookSrc.replace("{look}", Look.value);
    shareImg.alt = shareImg.alt.replace(/^A (retro|smooth) chart/, `A ${Look.value} chart`);
  };
  Look.on(showShare);

  // ---- Page cells: headings, sprites, the hero's ground

  function paintBlocks() {
    document.querySelectorAll(".blocks[data-cell]").forEach((node) => {
      const cell = Number(node.dataset.cell);
      const small = innerWidth <= 640 && cell > 8 ? Math.round(cell * 0.62) : cell;
      node.innerHTML = Cells.blocksSVG(node.dataset.text, small, COL.fg, 5, 0.06);
    });
    document.querySelectorAll("[data-sprite]").forEach((node) => {
      const bull = node.dataset.sprite === "bull";
      node.innerHTML = Cells.spriteSVG(bull ? Cells.BULL : Cells.BEAR, 8, bull ? COL.up : COL.down);
    });
  }

  function paintScatter() {
    const { ctx, w, h } = Cells.fit(document.querySelector(".scatter"));
    const r = Market.rng(5);
    for (let y = 0; y < h; y += 22) {
      for (let x = 0; x < w; x += 22) {
        const edge = Math.abs(x / w - 0.5) * 2;
        if (r() < Math.pow(edge, 6) * 0.6) {
          ctx.fillStyle = rgba(COL.accent, 0.06 + r() * 0.12);
          ctx.fillRect(x, y, 12, 12);
        }
      }
    }
  }

  function paintSkyline() {
    const { ctx, w, h } = Cells.fit(document.querySelector(".skyline"));
    const r = Market.rng(42);
    const pts = [];
    let val = 0;
    for (let i = 0; i < 240; i++) {
      val = val * 0.97 + (r() - 0.5) * 1.6 + Math.sin(i / 19) * 0.35;
      pts.push({ x: i / 239, v: val });
    }
    Cells.drawRetro(ctx, w, h, pts, 0, { pixel: innerWidth <= 640 ? 6 : 10, gap: 2, scrub: -1, stem: 0.18, cap: 0.55, ghost: 0.025 });
  }

  // ---- Start

  function paintAll() {
    paintBlocks();
    hero.render();
    dayPop.render();
    drawStrip();
    paintScatter();
    paintSkyline();
  }
  setDayMode();
  paintAll();
  showTheme();
  showShare();
  paintSpeakers();
  paintHear();
  paintSoundState();
  if (document.fonts) document.fonts.ready.then(paintAll);
  let resizeTimer = 0;
  addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { dayCell = 0; paintAll(); followScroll(true); }, 120);
  });

  // Attract mode: first time the hero's panel comes into view, sweep visually
  // in silence (never auto sound, and never under reduced motion).
  if (!reducedMotion.matches && "IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      setTimeout(() => {
        if (!reducedMotion.matches && !Sound.heard && !hero.stopSweep && hero.scrub < 0) {
          hero.replay({ auto: true });
        }
      }, 400);
    }, { threshold: 0.6 });
    io.observe(hero.el.chart);
  }
})();
