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

  // ---- The look, page-wide: every panel, the pill, and the theme picture.

  const Look = {
    value: "retro",
    listeners: [],
    get retro() { return this.value === "retro"; },
    set(look) {
      this.value = look;
      this.listeners.forEach((fn) => fn());
    },
    toggle() { this.set(this.retro ? "smooth" : "retro"); },
    on(fn) { this.listeners.push(fn); },
  };

  // ---- A chart's scrub and replay, the same on every chart here. A scrub
  // lands on the print nearest the pointer and strikes the chart's chime
  // there. A replay is a scrub that drives itself over 2 s on InOutSine, as
  // Stonks' does, its sound made from the chart as drawn when it starts.

  const REPLAY_MS = 2000;
  const inOutSine = (u) => -(Math.cos(Math.PI * u) - 1) / 2;

  function nearest(pts, f) {
    let best = 0;
    for (let i = 0; i < pts.length; i++) if (Math.abs(pts[i].x - f) < Math.abs(pts[best].x - f)) best = i;
    return f > pts[pts.length - 1].x ? pts.length - 1 : best;
  }

  // `step(scrub, reveal)` draws each frame, then (-1, 1) at the end. The
  // picture and the sound start together, once the sound can be heard
  // (`Sound.whenHeard`), and the picture keeps to what the speakers have
  // played (the replay's clock), never more than 1 s behind the page's own.
  // Returns the replay's stop, which stops its sound too, or drops its wait.
  //
  // Sound joins a replay as a song unmuted plays on: one drawing in
  // silence, before the reader's first press or with sound off, is joined
  // by its sound as sound starts, from where the picture has reached; one
  // muted draws on by the page's clock (`replays`, those drawing).
  const replays = new Set();
  Sound.onChange(() => replays.forEach((r) => (Sound.heard ? r.join() : !Sound.on && r.hush())));

  function sweep(pts, chart, step) {
    const from = pts[0].x, to = pts[pts.length - 1].x;
    let frame = 0, heard = null, t0 = 0, f = 0, dropJoin = () => {};
    const r = {
      join() {
        if (heard) return;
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
    const drop = Sound.whenHeard(() => {
      heard = Sound.replay(chart, from, to, REPLAY_MS / 1000);
      t0 = performance.now();
      replays.add(r);
      frame = requestAnimationFrame(tick);
    });
    return () => {
      drop();
      dropJoin();
      replays.delete(r);
      if (!frame) return;
      cancelAnimationFrame(frame);
      frame = 0;
      Sound.stopReplay();
    };
  }
  // Whether a replay is drawing: sound turned on now joins it, and plays no
  // add sound, which would cut it off.
  const joining = () => replays.size > 0;

  // ---- History for the ranges: every range is a slice of one made-up
  // history, so a range's high is never above the 52 weeks' it sits in.

  const HISTORY_DAYS = 5040;
  const TODAY = new Date();
  const RANGES = [
    ["1D", 0], ["1W", 5], ["1M", 21], ["3M", 63], ["6M", 126],
    ["YTD", Math.max(5, Math.round(((TODAY - new Date(TODAY.getFullYear(), 0, 1)) / 864e5) * 5 / 7))],
    ["1Y", 252], ["2Y", 504], ["5Y", 1260], ["10Y", 2520], ["ALL", HISTORY_DAYS],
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

  // A range at the hero's clock: its points, its low and high (`lo`, `hi`),
  // and which points they are (`loI`, `hiI`), which the chart marks. The
  // range's lowest and highest closes are always among its points, and, as
  // in Stonks, today's low and high count too, marked on today.
  function rangeSeries(s, key, q) {
    s.ranges = s.ranges || {};
    if (s.ranges[key]) return s.ranges[key];
    const back = RANGES.find((r) => r[0] === key)[1];
    const closes = history(s);
    const today = q.prints.filter((p) => !p.ext);
    let pts;
    if (key === "1W") {
      pts = [];
      const r = Market.rng(s.seed * 7 + 1);
      for (let k = 4; k >= 1; k--) {
        const from = closes[HISTORY_DAYS - k - 1];
        const to = closes[HISTORY_DAYS - k];
        for (let h = 0; h < 13; h++) {
          const v = from + (to - from) * (h / 13) + (h ? (r() - 0.5) * to * 0.006 : 0);
          pts.push({ v: Market.round2(v), d: SESSIONS[k], m: Market.OPEN + h * 30 });
        }
      }
      today.forEach((p, i) => { if (p.m % 30 === 0 || i === today.length - 1) pts.push({ v: p.v, d: SESSIONS[0], m: p.m }); });
    } else {
      const n = Math.min(back, HISTORY_DAYS - 1);
      const step = Math.max(1, Math.round(n / 130));
      const span = closes.slice(HISTORY_DAYS - n);
      const days = new Set([n - span.indexOf(Math.max(...span)), n - span.indexOf(Math.min(...span))]);
      for (let j = n; j >= 1; j -= step) days.add(j);
      pts = [...days].sort((a, b) => b - a).map((j) => ({ v: closes[HISTORY_DAYS - j], d: SESSIONS[j] }));
      pts.push({ v: q.price, d: SESSIONS[0] });
    }
    pts.forEach((p, i) => { p.x = i / (pts.length - 1); });
    const values = pts.map((p) => p.v);
    pts.lo = Math.min(...values);
    pts.hi = Math.max(...values);
    pts.loI = values.indexOf(pts.lo);
    pts.hiI = values.indexOf(pts.hi);
    if (q.low !== null && q.low < pts.lo) { pts.lo = q.low; pts.loI = pts.length - 1; }
    if (q.high !== null && q.high > pts.hi) { pts.hi = q.high; pts.hiI = pts.length - 1; }
    s.ranges[key] = pts;
    return pts;
  }

  function rangeLabel(key, p) {
    const d = p.d;
    if (key === "1W") return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${Market.hhmm(p.m)}`;
    if (["2Y", "5Y", "10Y", "ALL"].includes(key)) return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
    return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  }

  // ---- A panel: the hero's whole one, or the day's compact one.

  const LOOK_ICONS = {
    toSmooth: `<svg width="18" height="14" viewBox="0 0 18 14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="1,12 6,6 10,9 17,2"/></svg>`,
    toRetro: () => Cells.markSVG(2, 7, "currentColor", false),
  };
  // The rows' unit, as the sign at the end of the list's header says it.
  const UNITS = [["pct", "percents"], ["abs", "amounts"], ["open", "since the open"]];

  class Popup {
    constructor(root, { symbols, clock, full, holdScale }) {
      this.root = root;
      this.all = symbols;
      this.symbols = symbols.slice(); // the rows listed; a removal takes one out
      this.clock = clock;
      this.full = full;
      this.holdScale = holdScale;
      this.sym = 0;
      this.sel = 0;
      this.range = "1D"; // every stock shows the range picked
      this.changeMode = 0; // the rows', and on 1D the price's: UNITS
      this.scrub = -1;
      this.reveal = 1;
      this.stopSweep = null;
      this.chart = null; // what the chart drew, which its chimes play
      this.chimed = -1;
      this.scrubMinute = null;
      this.removed = []; // what "+ Find or add a symbol" puts back, the latest last
      this.undoable = null; // the removal Ctrl+Z undoes, until the list next changes
      this.timers = {};
      this.build();
      Look.on(() => this.render());
    }

    build() {
      const r = this.root;
      const tool = (cls, label, inner = "") => `<button type="button" class="tool ${cls}" aria-label="${label}" data-tip="${label}">${inner}</button>`;
      r.innerHTML = `
        <div class="pop-head">
          <button type="button" class="animal"></button>
          <span class="zz" aria-hidden="true"></span>
          <span class="head-words"><span class="title"></span><span class="status"></span></span>
          <span class="head-tools">
            <button type="button" class="tool" data-sound-toggle><span class="speaker-icon" aria-hidden="true"></span></button>
            ${this.full ? tool("camera", "Take a screenshot") : ""}
            ${tool("look", "")}
            ${this.full ? tool("help", "Show the keys", "?") : ""}
          </span>
          ${this.full ? `<p class="toast" hidden></p>` : ""}
        </div>
        <div class="listing"></div>
        <div class="hero-row">
          <div class="price"></div>
          <button type="button" class="change"></button>
        </div>
        <div class="strip"><span class="ext"></span><span class="change-cap"></span></div>
        <canvas class="chart" tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="100"></canvas>
        ${this.full ? `
        <div class="ranges" role="group" aria-label="Chart range">${RANGES.map(([k]) => `<button type="button" data-range="${k}">${k}</button>`).join("")}</div>
        <div class="info"></div>
        <div class="list-head"><span class="list-name">ALL</span><span>TODAY</span><canvas class="breadth-rule" aria-hidden="true"></canvas>${tool("unit", "")}</div>
        <div class="rows" role="group" aria-label="Made-up watchlist"></div>
        <div class="pop-foot"><button type="button" class="add">+ Find or add a symbol</button><button type="button" class="undo" hidden></button></div>
        <div class="sheet" hidden>
          <p class="sheet-title">KEYS · THIS DEMO</p>
          <dl>
            <dt><kbd>↑</kbd> <kbd>↓</kbd></dt><dd>Move the selection</dd>
            <dt><kbd>⏎</kbd></dt><dd>Show the selected row's chart</dd>
            <dt><kbd>a</kbd> <kbd>/</kbd></dt><dd>Find or add a symbol: here, put one back</dd>
            <dt><kbd>Del</kbd> <kbd>⌫</kbd></dt><dd>Remove the selected row</dd>
            <dt><kbd>Ctrl+Z</kbd></dt><dd>Undo a removal</dd>
            <dt><kbd>←</kbd> <kbd>→</kbd></dt><dd>Move along the chart</dd>
            <dt><kbd>[</kbd> <kbd>]</kbd></dt><dd>Change the range</dd>
            <dt><kbd>s</kbd></dt><dd>Switch between smooth and retro</dd>
            <dt><kbd>Esc</kbd></dt><dd>Close</dd>
          </dl>
        </div>` : ""}`;
      const $ = (sel) => r.querySelector(sel);
      this.el = {
        animal: $(".animal"), zz: $(".zz"), title: $(".title"), status: $(".status"), look: $(".look"), help: $(".help"),
        camera: $(".camera"), toast: $(".toast"), listing: $(".listing"), price: $(".price"), change: $(".change"),
        ext: $(".ext"), cap: $(".change-cap"), chart: $(".chart"), ranges: $(".ranges"), info: $(".info"),
        breadth: $(".breadth-rule"), unit: $(".unit"), rows: $(".rows"), add: $(".add"), undo: $(".undo"), sheet: $(".sheet"),
      };
      const el = this.el;
      el.animal.addEventListener("click", () => this.replay());
      el.look.addEventListener("click", () => Look.toggle());
      el.change.addEventListener("click", () => { if (this.range === "1D") this.cycleChange(); });
      // While a replay draws, the pointer leaves it be: the opening replay
      // plays out under a reader's passing cursor. Once it's drawn, the
      // pointer scrubs.
      // A finger landing on the chart may be scrolling the page. Wait
      // for a tap or a horizontal drag before sounding the price under it.
      let touch;
      const scrub = (e) => { if (!this.stopSweep) this.scrubAt(e.clientX); };
      el.chart.addEventListener("pointerdown", (e) => {
        if (e.pointerType === "touch") touch = e;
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
      el.chart.addEventListener("pointerleave", () => { if (this.scrub >= 0 && !this.stopSweep) this.endScrub(); });
      r.addEventListener("keydown", (e) => this.key(e));
      if (this.full) {
        el.help.addEventListener("click", () => this.toggleSheet());
        el.sheet.addEventListener("click", () => this.toggleSheet(false));
        el.camera.addEventListener("click", () => this.screenshot());
        el.ranges.addEventListener("click", (e) => { const b = e.target.closest("[data-range]"); if (b) this.setRange(b.dataset.range); });
        el.unit.addEventListener("click", () => this.cycleChange());
        el.add.addEventListener("click", () => this.putBack());
        el.undo.addEventListener("click", () => this.undo());
        // The row that slides into a removed one's place shows its × only
        // once the pointer moves, so a second click can't remove it.
        el.rows.addEventListener("pointermove", () => el.rows.classList.remove("calm"));
        el.rows.addEventListener("click", (e) => {
          const slot = e.target.closest(".row-slot");
          if (!slot) return;
          const i = [...el.rows.children].indexOf(slot);
          if (e.target.closest(".x")) this.remove(i);
          else { this.sel = i; this.setSymbol(i); el.rows.classList.remove("calm"); }
        });
        el.rows.addEventListener("focusin", (e) => {
          const i = [...el.rows.children].indexOf(e.target.closest(".row-slot"));
          if (i >= 0 && this.sel !== i && e.target.classList.contains("row")) { this.sel = i; this.renderRows(); }
        });
        this.buildRows();
      }
    }

    buildRows() {
      const one = this.symbols.length === 1;
      this.el.rows.innerHTML = this.symbols.map((s) => `
        <div class="row-slot"><button type="button" class="row"><span class="who"><span class="sym">${s.sym}</span><span class="name">${s.name}</span></span><canvas aria-hidden="true"></canvas><span class="nums"><span></span><b></b></span></button>${one ? "" : `<button type="button" class="x" aria-label="Remove ${s.sym}" data-tip="Remove"></button>`}</div>`).join("");
    }

    feat() { return this.symbols[this.sym]; }
    quote() { return Market.quoteAt(this.feat(), this.clock); }

    // The range on show: on 1D, the day Stonks' chart draws (`Market.dayAt`).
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

    setClock(m) {
      this.stopReplay();
      this.clock = m;
      const q = this.quote();
      // Between trades only the clock and the countdown can change.
      if (this.scrub < 0 && this.drawn?.phase === q.phase && this.drawn.prints.length === q.prints.length) {
        this.renderStatus(q.status, money(q.price), q.pct);
        this.onRender();
        return;
      }
      this.scrub = -1;
      const pts = this.render(q);
      return Sound.barAt(this.chart, pts[pts.length - 1].x);
    }

    priceCell() {
      // One cell size for every symbol, so the price never moves the layout.
      const widest = Math.max(...this.all.map((s) => Cells.blockCells(money(s.prev * 1.03)).columns));
      const room = this.root.clientWidth - 44 - (innerWidth <= 640 ? 100 : 140);
      return Math.max(4, Math.min(11, Math.floor(room / widest)));
    }

    // A move from `from` to `to` in the unit shown: a percent, an amount, or
    // a percent from `open`.
    moved(to, from, open, mode) {
      if (mode === 2 && open !== null) return { n: ((to - open) / open) * 100, pct: true };
      if (mode === 1) return { n: to - from, pct: false };
      return { n: ((to - from) / from) * 100, pct: true };
    }

    renderStatus(status, priceText, pct, scrubbed = false) {
      // With less room, as Stonks does, the status says less and keeps the time.
      const short = scrubbed ? status.replace(/ · .*$/, "") : status.replace(/^(Market|[^·]+ ·) /, "");
      this.el.status.textContent = innerWidth <= 640 ? short : status;
      this.el.chart.setAttribute("aria-valuetext", `${status}, ${priceText}, ${signed(pct, false, "%")}`);
    }

    render(quote) {
      const { s, q, key, pts, base, day } = this.series(quote);
      const retro = Look.retro;
      const el = this.el;
      const scrubbed = this.scrub >= 0 && pts[this.scrub];
      this.scrubMinute = scrubbed && day ? pts[this.scrub].m : null;
      // The close the move counts from: a scrubbed moment's, by its place in
      // the day, or the price on top's.
      const from = scrubbed && day ? day.closeAt(pts[this.scrub].m) : null;
      const close = from ? from.v : day ? q.base : base;
      let shown, status;
      if (scrubbed) {
        const read = day ? Market.readingAt(pts, this.scrub, this.clock) : { v: pts[this.scrub].v, status: `At ${rangeLabel(key, pts[this.scrub])}` };
        shown = read.v;
        status = read.status;
      } else {
        shown = q.price;
        status = q.status;
      }

      // The animal is the direction of the moment shown against the
      // baseline; it sleeps while its market rests, and wakes for a scrub.
      // It is the pixel bull or bear in both looks, as Stonks draws it.
      const dir = tone(((shown - close) / close) * 100);
      const asleep = !scrubbed && day && q.asleep;
      el.animal.innerHTML = "";
      el.animal.disabled = !dir || !pts.length;
      el.animal.hidden = !dir;
      if (dir) {
        el.animal.innerHTML = Cells.spriteSVG(Cells.sprite(dir === "up", asleep), 2, dir === "up" ? COL.up : COL.down);
        el.animal.setAttribute("aria-label", "Replay the chart");
      }
      el.zz.innerHTML = asleep && dir ? Cells.spriteSVG(Cells.SLEEP_Z, 2, rgba(COL.fg, 0.5)) : "";
      el.title.textContent = s.name;

      el.look.innerHTML = retro ? LOOK_ICONS.toSmooth : LOOK_ICONS.toRetro();
      el.look.setAttribute("aria-label", retro ? "Switch to smooth" : "Switch to retro");
      el.look.dataset.tip = el.look.getAttribute("aria-label");
      if (el.help) el.help.dataset.tip = el.sheet.hidden ? "Show the keys" : "Hide the keys";
      if (el.camera && !this.timers.toast) el.camera.innerHTML = Cells.iconSVG("camera", 3, "currentColor");
      el.listing.innerHTML = `<b>${s.sym}</b>DEMO · USD`;

      const priceText = money(shown);
      el.price.innerHTML = retro
        ? Cells.blocksSVG(priceText, this.priceCell(), COL.fg, 6)
        : `<span class="smooth-price">${priceText}</span>`;

      // On a longer range the price's change is the range's; the rows stay
      // on the day's move. A move in money names its currency.
      if (this.changeMode === 2 && q.open === null && !this.full) this.changeMode = 0;
      const mode = day ? this.changeMode : 0;
      const sinceOpen = mode === 2 && q.open !== null;
      const move = this.moved(shown, close, day ? q.open : null, mode);
      const inUnit = (m) => signed(m.n, retro, m.pct ? "%" : " USD");
      el.change.textContent = inUnit(move);
      el.change.className = `change ${tone(move.n) || "flat"}`;
      el.change.disabled = !day;
      el.change.setAttribute("aria-label", `${el.change.textContent}. ${day ? "Show the day's change as a percent or an amount, or since the open." : ""}`);

      this.renderLines({ q, key, day, from, shown, close, scrubbed, mode, sinceOpen, move, inUnit });

      this.drawChart({ s, q, pts, base, day, key });

      if (this.full) {
        for (const b of el.ranges.children) b.setAttribute("aria-pressed", String(b.dataset.range === key));
        this.renderInfo(s, q, pts, key);
        this.renderRows();
      }

      const i = scrubbed ? this.scrub : pts.length - 1;
      el.chart.setAttribute("aria-label", `${day ? "The day's chart" : `The ${key} chart`}, made-up prices. Left and right arrows scrub.`);
      el.chart.setAttribute("aria-valuenow", String(Math.round((Math.max(0, i) / Math.max(1, pts.length - 1)) * 100)));
      this.renderStatus(status, priceText, ((shown - close) / close) * 100, scrubbed);
      this.drawn = q;
      this.onRender && this.onRender();
      return pts;
    }

    // The line under the price and the one under the move, as Stonks' panel
    // has them. Under the price, the close the move counts from, by its
    // day's name, with that day's move while the price on top is a trade
    // since, and a whole day's after hours as long as there's room; while
    // scrubbed, the close the moment counts from, or the open. Under the
    // move, its name and the same move in the other unit; a scrubbed moment
    // keeps only a range's name.
    renderLines({ q, key, day, from, shown, close, scrubbed, mode, sinceOpen, move, inUnit }) {
      const el = this.el;
      const retro = Look.retro;
      const moveOf = (to, at) => {
        const pct = ((to - at) / at) * 100;
        return `<span class="${tone(pct) || "flat"}">${mode === 1 ? signed(to - at, retro, "") : signed(pct, retro, "%")}</span>`;
      };
      if (scrubbed && day) el.ext.textContent = sinceOpen ? `OPEN ${money(q.open)}` : `┄ ${from.label} ${money(from.v)}`;
      else if (scrubbed) el.ext.textContent = "";
      else {
        const c = q.close;
        el.ext.innerHTML = `${c.label} <b>${money(c.v)}</b>${c.from === null ? "" : ` ${moveOf(c.v, c.from)}`}`
          + (day && c.since && money(q.price) !== money(c.v) ? `<span> · AFTER HOURS ${moveOf(q.price, c.v)}</span>` : "");
      }
      const at = sinceOpen ? q.open : close;
      const other = move.pct ? { n: shown - at, pct: false } : { n: ((shown - close) / close) * 100, pct: true };
      const name = scrubbed ? (day ? "" : key) : !day ? key : sinceOpen ? "SINCE OPEN" : q.name;
      el.cap.innerHTML = `${name ? `${name} ` : ""}<span class="${tone(move.pct ? move.n : other.n) || "flat"}">${inUnit(other)}</span>`;
      // Drop optional figures from the right, one whole move at a time.
      while (el.ext.lastElementChild?.tagName === "SPAN" && el.ext.scrollWidth > el.ext.clientWidth) {
        el.ext.lastElementChild.remove();
      }
    }

    drawChart({ s, q, pts, base, day, key }) {
      const { ctx, w, h } = Cells.fit(this.el.chart);
      const mark = (i, v, low) => ({ i, v, low, value: money(v), date: `${pts[i].d.getDate()} ${MONTHS[pts[i].d.getMonth()]} ${pts[i].d.getFullYear()}` });
      const o = {
        scrub: this.scrub,
        reveal: this.reveal,
        lastCap: day && this.scrub < 0 ? day.lastCap : -1,
        ticks: day ? day.ticks : [],
        aside: day ? day.aside : 0,
        scale: day && this.holdScale ? day.scale : null,
        marks: day ? null : [mark(pts.hiI, pts.hi, false), mark(pts.loI, pts.lo, true)],
      };
      this.chart = Look.retro
        ? Cells.drawRetro(ctx, w, h, pts, base, { ...o, pixel: 6, gap: 1, ghost: 0.035 })
        : Cells.drawSmooth(ctx, w, h, pts, base, o);
    }

    // The lines under the ranges: the range's low and high with the price
    // between, beside its open (on 1D) or START, and its volume; then the
    // past 52 weeks', beside the market cap and P/E.
    renderInfo(s, q, pts, key) {
      const retro = Look.retro;
      const day = key === "1D";
      const week = rangeSeries(s, "1W", q), year = rangeSeries(s, "1Y", q);
      const yearLo = Math.min(year.lo, week.lo, q.low ?? Infinity), yearHi = Math.max(year.hi, week.hi, q.high ?? -Infinity);
      const sessions = day ? 0 : RANGES.find((r) => r[0] === key)[1];
      const lines = [
        [key, day ? q.low : pts.lo, day ? q.high : pts.hi,
          day ? "Open" : "Start", day ? (q.open === null ? "" : money(q.open)) : money(pts[0].v),
          "Vol", Market.big(day ? q.volume : s.vol * Math.min(sessions, HISTORY_DAYS) * 0.94 + q.volume)],
        ["52W", yearLo, yearHi, "Mkt cap", `USD ${Market.big(s.shares * q.price)}`, "P/E", (q.price / s.eps).toFixed(1)],
      ];
      this.el.info.innerHTML = lines.map(([label, , , k1, v1, k2, v2]) =>
        `<span>${label}</span><b></b><canvas aria-hidden="true"></canvas><b></b><span class="fact">${k1}</span><b class="fact">${v1}</b><span class="fact">${k2}</span><b class="fact">${v2}</b>`).join("");
      const kids = this.el.info.children;
      lines.forEach(([, lo, hi], k) => {
        kids[k * 8 + 1].textContent = lo === null ? "" : money(lo);
        kids[k * 8 + 3].textContent = hi === null ? "" : money(hi);
        Cells.drawRule(kids[k * 8 + 2], retro, [[1, COL.fg, 0.14]], lo === null ? null : (q.price - lo) / (hi - lo || 1));
      });
      const pcts = this.symbols.map((x) => this.rowReading(x).pct);
      const ups = pcts.filter((p) => tone(p) === "up").length;
      const downs = pcts.filter((p) => tone(p) === "down").length;
      const n = pcts.length;
      Cells.drawRule(this.el.breadth, retro, [[ups / n, COL.up, 1], [(n - ups - downs) / n, COL.fg, 0.14], [downs / n, COL.down, 1]]);
      const [unit] = UNITS[this.changeMode];
      const [, next] = UNITS[(this.changeMode + 1) % UNITS.length];
      this.el.unit.innerHTML = Cells.iconSVG(unit, 3, "currentColor");
      this.el.unit.dataset.tip = `Show ${next}`;
      this.el.unit.setAttribute("aria-label", `Show every row's change ${next === "since the open" ? next : `as ${next}`}`);
    }

    // A row's figures: today's, or, while the day is scrubbed, its price at
    // that moment, as Stonks' rows follow the pointer.
    rowReading(s) {
      const q = Market.quoteAt(s, this.clock);
      if (this.scrubMinute === null) return q;
      const v = Market.priceAt(q.prints, s.prev, this.scrubMinute);
      return { price: v, base: s.prev, open: q.open, pct: ((v - s.prev) / s.prev) * 100 };
    }

    renderRows() {
      const retro = Look.retro;
      [...this.el.rows.children].forEach((slot, i) => {
        const s = this.symbols[i];
        const q = this.rowReading(s);
        const row = slot.firstElementChild;
        row.setAttribute("aria-current", String(i === this.sym));
        row.classList.toggle("selected", i === this.sel && i !== this.sym);
        const nums = row.querySelector(".nums");
        const move = this.moved(q.price, q.base, q.open, this.changeMode);
        nums.firstElementChild.textContent = money(q.price);
        nums.lastElementChild.textContent = signed(move.n, retro, move.pct ? "%" : "");
        nums.lastElementChild.className = tone(move.n) || "flat";
        const { ctx, w, h } = Cells.fit(row.querySelector("canvas"));
        const day = Market.dayAt(s, this.clock);
        const o = { scrub: -1, scale: day.scale, aside: day.aside };
        if (retro) Cells.drawRetro(ctx, w, h, day.pts, day.base, { ...o, pixel: 2, gap: 1 });
        else Cells.drawSmooth(ctx, w, h, day.pts, day.base, { ...o, pad: 2, lineWidth: 1.2 });
        // The × sits beside the symbol: a pixel × in retro, the sign in smooth.
        const x = slot.querySelector(".x");
        if (x) {
          const sym = row.querySelector(".sym");
          x.style.left = `${sym.offsetLeft + sym.offsetWidth + 8}px`;
          x.innerHTML = retro ? Cells.spriteSVG(Cells.REMOVE, 2, "currentColor") : "×";
        }
      });
    }

    // A note under the header's icons for a few seconds, as Omarchy's
    // notification shows after a screenshot.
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

    // In Stonks the camera saves a picture of the chart; here it sounds the
    // shutter and points to one Stonks made.
    screenshot() {
      Sound.play(Look.retro, "shutter");
      this.el.camera.innerHTML = Cells.iconSVG("cameraLit", 3, "currentColor");
      this.root.classList.remove("flash");
      void this.root.offsetWidth;
      this.root.classList.add("flash");
      this.toast(`In Stonks, this saves a picture of the chart. <a href="#screenshot">See one</a>`, 5000);
    }

    // A removal takes the row out, and for 5 seconds "Undo …" shows beside
    // "+ Find or add a symbol"; Ctrl+Z undoes it until the list next changes.
    remove(i) {
      if (this.symbols.length < 2) return;
      const [s] = this.symbols.splice(i, 1);
      const shown = this.sym === i;
      if (this.sym > i || this.sym === this.symbols.length) this.sym--;
      if (this.sel > i || this.sel === this.symbols.length) this.sel--;
      // `left` is the chart that took a shown row's place, so its undo can
      // show the row again if nobody has picked another chart since.
      const removal = { s, at: i, shown, left: this.feat() };
      this.removed.push(removal);
      this.undoable = removal;
      Sound.play(Look.retro, "remove");
      clearTimeout(this.timers.undo);
      this.el.undo.textContent = `Undo ${s.sym}`;
      this.el.undo.hidden = false;
      this.timers.undo = setTimeout(() => { this.el.undo.hidden = true; }, 5000);
      this.listChanged();
      this.el.rows.classList.add("calm");
    }
    // A removed row back in its old place, and selected, as Stonks puts
    // it back; its chart shows again if the removal moved the chart off it
    // and the chart is still the one it moved to.
    restore({ s, at, shown, left }) {
      const inside = this.root.contains(document.activeElement); // before Undo hides, losing focus
      this.removed = this.removed.filter((r) => r.s !== s);
      const place = Math.min(at, this.symbols.length);
      const back = shown && this.feat() === left;
      this.symbols.splice(place, 0, s);
      if (back) this.sym = place;
      else if (this.sym >= place) this.sym++;
      this.sel = place;
      this.undoable = null;
      clearTimeout(this.timers.undo);
      this.el.undo.hidden = true;
      this.listChanged(inside);
    }
    undo() {
      if (!this.undoable) return;
      Sound.play(Look.retro, "undo");
      this.restore(this.undoable);
    }
    // "+ Find or add a symbol" searches in Stonks; the demo's four are all it has,
    // so it puts back the one removed last.
    putBack() {
      const last = this.removed[this.removed.length - 1];
      if (!last) {
        this.toast("In Stonks, this searches by name or symbol.", 3000);
        return;
      }
      Sound.play(Look.retro, "add");
      this.restore(last);
    }
    // The rows are drawn again. Focus that was on a row or a control that's
    // gone moves to the selected row, so the demo's keys, Ctrl+Z among
    // them, keep working.
    listChanged(inside = this.root.contains(document.activeElement)) {
      this.buildRows();
      this.render();
      const now = document.activeElement;
      if (inside && (!this.root.contains(now) || now.offsetParent === null)) {
        this.el.rows.children[this.sel].firstElementChild.focus({ preventScroll: true });
      }
    }

    setSymbol(i) {
      this.stopReplay();
      this.sym = (i + this.symbols.length) % this.symbols.length;
      this.scrub = -1;
      this.render();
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
    // The change's unit steps: a percent, an amount, since the open.
    cycleChange() {
      const canOpen = this.full || this.quote().open !== null;
      this.changeMode = (this.changeMode + 1) % (canOpen ? 3 : 2);
      this.render();
    }
    endScrub() {
      this.stopReplay();
      this.scrub = -1;
      this.chimed = -1;
      this.render();
    }

    // The scrub moved onto print `i`: the pointer strikes a bar as it moves
    // onto it, and each key step, `again`, strikes the same bar too.
    scrubTo(i, again) {
      this.stopReplay();
      this.scrub = i;
      const pts = this.render();
      const bar = Sound.barAt(this.chart, pts[i].x);
      if (bar !== this.chimed || again) Sound.chime(Look.retro, bar);
      this.chimed = bar;
    }

    scrubAt(clientX) {
      const { pts } = this.series();
      if (!pts.length) return;
      const r = this.el.chart.getBoundingClientRect();
      this.scrubTo(nearest(pts, Math.max(0, Math.min(1, (clientX - r.left) / r.width))), false);
    }

    // The chart draws in behind the replay's scrub.
    replay() {
      this.stopReplay();
      const { pts } = this.series();
      if (!pts.length || reducedMotion.matches) { this.scrub = -1; this.render(); return; }
      this.stopSweep = sweep(pts, this.chart, (i, reveal) => {
        if (i < 0) this.stopSweep = null;
        this.scrub = i;
        this.reveal = reveal;
        this.render();
      });
    }
    stopReplay() {
      if (this.stopSweep) this.stopSweep();
      this.stopSweep = null;
      this.reveal = 1;
    }

    toggleSheet(open) {
      if (!this.el.sheet) return;
      this.el.sheet.hidden = !(open ?? this.el.sheet.hidden);
      this.el.help.dataset.tip = this.el.sheet.hidden ? "Show the keys" : "Hide the keys";
    }

    key(e) {
      if (e.metaKey || e.altKey) return;
      const k = e.key;
      if (e.ctrlKey) {
        // Ctrl+Z undoes a removal here; every other Ctrl key stays the browser's.
        if (this.full && k.toLowerCase() === "z" && this.undoable) { e.preventDefault(); this.undo(); }
        return;
      }
      const onButton = e.target.tagName === "BUTTON";
      const { pts } = this.series();
      let handled = true;
      if (k === "?" && this.full) this.toggleSheet();
      else if (k === "Escape") {
        if (this.el.sheet && !this.el.sheet.hidden) this.toggleSheet(false);
        else if (this.scrub >= 0) this.endScrub();
        else handled = false;
      } else if (["ArrowLeft", "h", "ArrowRight", "l"].includes(k) && pts.length) {
        // h and l scrub too, as in Stonks' panel.
        const from = this.scrub >= 0 ? this.scrub : pts.length - 1;
        this.scrubTo(Math.max(0, Math.min(pts.length - 1, from + (k === "ArrowLeft" || k === "h" ? -1 : 1))), true);
      } else if (!this.full) handled = false;
      else if (k === "[" || k === "]") this.stepRange(k === "[" ? -1 : 1);
      else if (k === "a" || k === "/") this.putBack();
      else if (k === "Delete" || k === "Backspace") this.remove(this.sel);
      else if (k === "ArrowUp" || k === "ArrowDown") {
        this.sel = (this.sel + (k === "ArrowUp" ? -1 : 1) + this.symbols.length) % this.symbols.length;
        // Keep focus on the selected row, so Enter on it shows that row.
        if (e.target.classList.contains("row")) this.el.rows.children[this.sel].firstElementChild.focus();
        this.renderRows();
      } else if ((k === "Enter" || k === " ") && !onButton) this.setSymbol(this.sel);
      else handled = false;
      if (handled) e.preventDefault();
    }
  }

  // ---- The hero's panel

  const hero = new Popup(document.getElementById("demo"), { symbols: Market.SYMBOLS, clock: HERO_CLOCK, full: true });

  const recording = document.getElementById("recording");
  const video = recording.querySelector("video");
  document.querySelector(".watch").addEventListener("click", () => {
    recording.showModal();
    video.play().catch(() => {}); // The native play button still works if playback needs a tap.
  });
  recording.addEventListener("close", () => {
    video.pause();
    video.currentTime = 0;
  });

  // ---- One day: a panel held in view while the clock follows the scroll.

  const daySection = document.getElementById("day");
  const dayPop = new Popup(document.getElementById("daypop"), { symbols: [Market.SYMBOLS[0]], clock: Market.PRE, full: false, holdScale: true });
  const clockDigits = daySection.querySelector(".clock-digits");
  const track = daySection.querySelector(".day-track");
  const LAST = 23 * 60 + 55;
  // Give the regular session nearly half the scroll. Within each session
  // equal distances move the clock by equal amounts.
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

  // Sound only the price on screen. Leave room for a note to ring and
  // give the bell the beat to itself, even when a wheel step crosses it.
  const bells = [Market.OPEN, Market.CLOSE];
  let nextNote = 0, lastBell = 0;
  function showDay(p, quiet) {
    const before = dayPop.clock;
    const now = clockFor(p);
    if (now === before) return;
    const bar = dayPop.setClock(now);
    const changed = bar !== undefined && dayPop.chimed !== bar;
    if (bellNamed && (quiet || now < lastBell || now >= lastBell + 60)) nameBell(0);
    // A small reversal at the bell shouldn't strike it twice.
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

  // Follow the latest scroll position, never a queue of wheel events.
  // Ease big steps over a few frames. Small trackpad moves land directly.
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

  // Name a bell when the speakers play it, only while the clock is still
  // in that hour. The three labels share a grid cell so nothing moves.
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
  addEventListener("load", setDayMode); // a restored scroll lands mid-day

  // Both bars follow the same stock and open the same chart.

  const pills = document.querySelectorAll(".pill");
  const formButtons = document.querySelectorAll(".forms button");
  const FORMS = ["sparkline", "arrow", "text", "icon"];
  let form = "sparkline";

  function renderPill() {
    const s = hero.feat();
    const q = Market.quoteAt(s, HERO_CLOCK);
    const t = tone(q.pct);
    const color = t === "up" ? COL.up : t === "down" ? COL.down : COL.fg;
    const small = innerWidth <= 640;
    const change = `<span class="${t || "flat"}">${signed(q.pct, Look.retro, "%")}</span>`;
    const sym = `<span>${s.sym}</span>`;
    let html;
    if (form === "sparkline") {
      html = `<canvas aria-hidden="true" style="width:${small ? 39 : 51}px;height:${small ? 16 : 22}px"></canvas>${sym}${change}`;
    } else if (form === "arrow") {
      const angle = Math.min(45, (Math.abs(q.pct) / 5) * 45) * Math.sign(q.pct);
      html = `<span class="arrow ${t}" aria-hidden="true" style="transform:rotate(${-angle}deg)">➜</span>${sym}${change}`;
    } else if (form === "text") {
      html = `${sym}<span>${money(q.price)}</span>${change}`;
    } else {
      // The day's animal: the bull up, the bear down, nothing on a flat day.
      html = t ? Cells.spriteSVG(Cells.sprite(t === "up", false), 2, color) : "";
    }
    const day = form === "sparkline" ? Market.dayAt(s, HERO_CLOCK) : null;
    const label = `Stonks' pill as ${{ sparkline: "a sparkline", arrow: "an arrow", text: "the price as text", icon: "an icon for the day" }[form]}, made-up prices: ${s.sym} ${signed(q.pct, false, "%")}. Click for the chart and watchlist. Right-click to switch style.`;
    for (const pill of pills) {
      pill.innerHTML = html;
      pill.setAttribute("aria-label", label);
      if (!day) continue;
      const { ctx, w, h } = Cells.fit(pill.querySelector("canvas"));
      if (Look.retro) Cells.drawRetro(ctx, w, h, day.pts, day.base, { pixel: small ? 2 : 3, gap: 1, scrub: -1, aside: day.aside });
      else Cells.drawSmooth(ctx, w, h, day.pts, day.base, { pad: 2, scrub: -1, lineWidth: 1.5, aside: day.aside });
    }
    formButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.form === form)));
  }
  const setForm = (f) => { form = f; renderPill(); };
  let wheelSum = 0, wheelAt = 0;
  for (const pill of pills) {
    pill.addEventListener("click", () => {
      hero.toggleSheet(false);
      hero.el.chart.focus({ preventScroll: true });
      hero.root.scrollIntoView({ block: "start", behavior: reducedMotion.matches ? "instant" : "smooth" });
    });
    pill.addEventListener("contextmenu", (e) => { e.preventDefault(); setForm(FORMS[(FORMS.indexOf(form) + 1) % FORMS.length]); });
    pill.addEventListener("wheel", (e) => {
      e.preventDefault();
      wheelSum += e.deltaY;
      const now = performance.now();
      if (Math.abs(wheelSum) < 40 || now - wheelAt < 120) return;
      const d = wheelSum > 0 ? 1 : -1;
      wheelSum = 0; wheelAt = now;
      hero.sel = (hero.sym + d + hero.symbols.length) % hero.symbols.length;
      hero.setSymbol(hero.sel);
    }, { passive: false });
  }
  formButtons.forEach((b) => b.addEventListener("click", () => setForm(b.dataset.form)));
  hero.onRender = renderPill;

  // ---- Themes, in either look: real renders of the same screen. The
  // ground behind the picture is the theme's own.

  const THEMES = [
    ["tokyo-night", "Tokyo Night", "#1A1B26"], ["catppuccin", "Catppuccin", "#1E1E2E"], ["ethereal", "Ethereal", "#060B1E"],
    ["everforest", "Everforest", "#2D353B"], ["gruvbox", "Gruvbox", "#282828"], ["hackerman", "Hackerman", "#0B0C16"],
    ["kanagawa", "Kanagawa", "#1F1F28"], ["last-horizon", "Last Horizon", "#0C0B0C"], ["lumon", "Lumon", "#16242D"],
    ["matte-black", "Matte Black", "#121212"], ["miasma", "Miasma", "#222222"], ["nord", "Nord", "#2E3440"],
    ["osaka-jade", "Osaka Jade", "#111C18"], ["retro-82", "Retro 82", "#05182E"], ["ristretto", "Ristretto", "#2C2525"],
    ["solitude", "Solitude", "#101315"], ["vantablack", "Vantablack", "#000000"],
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
    if (src !== themeSrc(theme[0], Look.value)) return; // a later choice won
    themeImg.src = src;
    themeImg.alt = `Stonks' panel in ${look}, in the ${name} theme: the price, the day's chart, and the list.`;
    themeGround.style.backgroundColor = ground;
    themeCap.textContent = `${name}, ${look}.`;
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
    if (e.metaKey || e.altKey || e.ctrlKey) return;
    if (e.target.closest("dialog, input, textarea, select, [contenteditable]")) return;
    if (e.key === "s") Look.toggle();
  });

  // ---- The speakers: the bar's and each panel's say whether sound is on,
  // off, or on and waiting for the reader's first click or key, which the
  // browser needs before anything sounds; and a press starts it, or turns
  // it on or off.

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
  document.addEventListener("click", (e) => { if (e.target.closest("[data-sound-toggle]")) Sound.press(Look.retro, joining()); });
  Sound.onChange(paintSpeakers);

  // The hero's invitation: while sound waits for the reader's first click
  // or key, a button over the empty corner of the demo's day, after its
  // close, below its baseline, replays it with its sound. It goes once
  // sound has started or is off, and with it the only chart it shows on.
  const hear = document.createElement("button");
  hear.type = "button";
  hear.className = "hear";
  hear.hidden = true;
  hear.innerHTML = `<span class="speaker-icon" aria-hidden="true">${Cells.iconSVG("soundOn", 3, "currentColor")}</span>Hear <span class="hear-long">the replay</span><span class="hear-short">it</span>`;
  hero.el.chart.after(hear);
  // A press on it starts the audio, which would hide it before the press
  // ends and its click lands: it stays until its click, or a moment after
  // a press that ends without one, as one dragged off it; a press again
  // within that moment holds it anew.
  let held = false, release = 0;
  const letGo = () => { clearTimeout(release); held = false; paintHear(); };
  for (const type of ["pointerdown", "keydown"]) hear.addEventListener(type, () => { clearTimeout(release); held = true; });
  // It joins a replay already drawing, as its press starts the sound;
  // with none drawing, it starts one.
  hear.addEventListener("click", () => { if (!hero.stopSweep) hero.replay(); letGo(); });
  for (const type of ["pointerup", "pointercancel", "keyup"]) {
    addEventListener(type, () => { if (held) { clearTimeout(release); release = setTimeout(letGo, 300); } });
  }
  // Going while focused, it hands focus to the chart it replays, so the
  // demo's keys go on working.
  const paintHear = () => {
    const gone = !Sound.on || (Sound.heard && !held) || reducedMotion.matches;
    if (gone && document.activeElement === hear) hero.el.chart.focus({ preventScroll: true });
    hear.hidden = gone;
  };
  Sound.onChange(paintHear);
  reducedMotion.addEventListener("change", paintHear);

  // ---- Sound test: a made-up day to run the pointer along, and every
  // sound on a pad of its own, in the page's look's voice.

  const strip = document.querySelector("#sound .chimes");
  const stripDay = Market.dayAt(Market.SYMBOLS[0], Market.POST_END);
  const stripPts = stripDay.pts;
  const soundState = document.querySelector(".sound-state");
  let stripScrub = -1, stripReveal = 1, stripChart = null, stripChimed = -1, stopStrip = null;

  function drawStrip() {
    const { ctx, w, h } = Cells.fit(strip);
    const o = { scrub: stripScrub, reveal: stripReveal, ticks: stripDay.ticks };
    stripChart = Look.retro
      ? Cells.drawRetro(ctx, w, h, stripPts, stripDay.base, { ...o, pixel: 6, gap: 1, ghost: 0.035 })
      : Cells.drawSmooth(ctx, w, h, stripPts, stripDay.base, o);
    const p = stripPts[stripScrub >= 0 ? stripScrub : stripPts.length - 1];
    strip.setAttribute("aria-valuenow", String(Math.round(p.x * 100)));
    strip.setAttribute("aria-valuetext", `${Market.hhmm(p.m)}, ${money(p.v)}`);
  }
  function stripTo(i, again) {
    if (stopStrip) stopStrip();
    stopStrip = null;
    stripReveal = 1;
    stripScrub = i;
    drawStrip();
    const bar = i < 0 ? -1 : Sound.barAt(stripChart, stripPts[i].x);
    if (bar !== stripChimed || again) Sound.chime(Look.retro, bar);
    stripChimed = bar;
  }
  function stripReplay() {
    stripTo(-1);
    if (reducedMotion.matches) return;
    stopStrip = sweep(stripPts, stripChart, (i, reveal) => {
      if (i < 0) stopStrip = null;
      stripScrub = i;
      stripReveal = reveal;
      drawStrip();
    });
  }
  const stripAt = (e) => {
    const r = strip.getBoundingClientRect();
    stripTo(nearest(stripPts, Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))), false);
  };
  strip.addEventListener("pointermove", (e) => { if (!stopStrip) stripAt(e); });
  strip.addEventListener("pointerdown", (e) => { if (!stopStrip) stripAt(e); });
  strip.addEventListener("pointerleave", () => { if (!stopStrip) stripTo(-1); });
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
    else Sound.play(Look.retro, pad.dataset.sound);
  });

  function paintSoundState() {
    if (!Sound.on) soundState.textContent = "Sound is off. Click the speaker to turn it on.";
    else if (!Sound.heard) soundState.textContent = "Sound is on. It starts with your first click or key on this page.";
    else soundState.textContent = `Sound is on, in ${Look.value}'s voice. Press s to hear the other look.`;
  }
  Sound.onChange(paintSoundState);
  Look.on(() => { stripTo(-1); paintSoundState(); });

  // ---- The screenshot: Stonks' own picture, in the page's look.

  const shareImg = document.querySelector(".share-shot img");
  const showShare = () => {
    shareImg.src = shareImg.dataset.lookSrc.replace("{look}", Look.value);
    shareImg.alt = shareImg.alt.replace(/in (retro|smooth):/, `in ${Look.value}:`);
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

  // Omarchy's ground: scattered cells, thicker toward the edges.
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

  // A long made-up chart under the hero, in the retro chart's cells.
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

  // ---- Copy buttons

  const COMMAND = "omarchy plugin add https://github.com/gmchande/omarchy-stonks.git --enable";
  document.querySelectorAll("[data-copy]").forEach((box) => {
    const btn = box.querySelector(".copy");
    btn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(COMMAND);
        btn.textContent = "Copied";
      } catch {
        const range = document.createRange();
        range.selectNodeContents(box.querySelector("code"));
        getSelection().removeAllRanges();
        getSelection().addRange(range);
        btn.textContent = "Selected";
      }
      setTimeout(() => { btn.textContent = "Copy"; }, 1600);
    });
  });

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

  // Attract mode: the first time the hero's panel comes into view, it
  // replays its day, unless the reader is already replaying or scrubbing it.
  if (!reducedMotion.matches && "IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      setTimeout(() => { if (!hero.stopSweep && hero.scrub < 0) hero.replay(); }, 400);
    }, { threshold: 0.6 });
    io.observe(hero.el.chart);
  }
})();
