// Drawing: Stonks' block digits and pixel sprites (from its Cells.js), and
// the retro and smooth charts. Knows no prices.
window.Cells = (() => {
  "use strict";

  const css = getComputedStyle(document.documentElement);
  const v = (name) => css.getPropertyValue(name).trim();
  const COL = {
    bg: v("--bg"), deep: v("--bg-deep"), fg: v("--fg"), text: v("--text"), muted: v("--muted"),
    faint: v("--faint"), up: v("--up"), down: v("--down"), accent: v("--accent"), line: v("--line"),
  };
  const rgba = (hex, a) => {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
  };

  const GLYPHS = {
    "0": ["111", "101", "101", "101", "111"],
    "1": ["010", "110", "010", "010", "111"],
    "2": ["111", "001", "111", "100", "111"],
    "3": ["111", "001", "111", "001", "111"],
    "4": ["101", "101", "111", "001", "001"],
    "5": ["111", "100", "111", "001", "111"],
    "6": ["111", "100", "111", "101", "111"],
    "7": ["111", "001", "001", "001", "001"],
    "8": ["111", "101", "111", "101", "111"],
    "9": ["111", "101", "111", "001", "111"],
    ".": ["0", "0", "0", "0", "1"],
    ",": ["0", "0", "0", "0", "1", "1"],
    ":": ["0", "1", "0", "1", "0"],
    // The page's letters, five wide, squared off like the digits.
    "I": ["11111", "00100", "00100", "00100", "11111"],
    "S": ["01111", "10000", "01110", "00001", "11110"],
    "T": ["11111", "00100", "00100", "00100", "00100"],
    "O": ["11111", "10001", "10001", "10001", "11111"],
    "N": ["10001", "11001", "10101", "10011", "10001"],
    "K": ["10001", "10010", "11100", "10010", "10001"],
    "F": ["11111", "10000", "11110", "10000", "10000"],
    "R": ["11110", "10001", "11110", "10010", "10001"],
    "E": ["11111", "10000", "11110", "10000", "11111"],
    "P": ["11110", "10001", "11110", "10000", "10000"],
    "L": ["10000", "10000", "10000", "10000", "11111"],
    "A": ["01110", "10001", "11111", "10001", "10001"],
    "Y": ["10001", "01010", "00100", "00100", "00100"],
    " ": ["00", "00", "00", "00", "00"],
  };

  // Every digit and letter keeps its whole slot, faintly, as an LCD shows
  // its unlit segments; punctuation and spaces have none.
  function blockCells(text) {
    const cells = [];
    let x = 0;
    for (const ch of String(text)) {
      const g = GLYPHS[ch];
      if (!g) continue;
      const slot = g[0].length >= 3;
      g.forEach((row, r) => {
        [...row].forEach((b, c) => {
          const lit = b === "1";
          if (lit || slot) cells.push({ x: x + c, y: r, lit });
        });
      });
      x += g[0].length + 1;
    }
    return { columns: Math.max(0, x - 1), cells };
  }

  function blocksSVG(text, cell, color, rows = 5, slotAlpha = 0.07) {
    const { columns, cells } = blockCells(text);
    const gap = Math.max(1, Math.round(cell / 8));
    const s = cell - gap;
    const w = columns * cell;
    const h = rows * cell;
    let rects = "";
    for (const c of cells) {
      if (c.y >= rows) continue;
      rects += `<rect x="${c.x * cell}" y="${c.y * cell}" width="${s}" height="${s}"${c.lit ? "" : ` fill-opacity="${slotAlpha}"`}/>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="${color}" shape-rendering="crispEdges">${rects}</svg>`;
  }

  const BULL = [
    "....................",
    "#..................#",
    "##................##",
    ".###............###.",
    "...######..######...",
    ".....##########.....",
    "...###.######.###...",
    ".....#.######.#.....",
    ".....##########.....",
    ".....##########.....",
    "....############....",
    "....##.######.##....",
    "....############....",
    ".....##########.....",
  ];
  const BEAR = [
    "....................",
    "..###..........###..",
    ".#####........#####.",
    ".##################.",
    ".##################.",
    "..################..",
    ".#####.######.#####.",
    "####################",
    ".#######....#######.",
    ".########..########.",
    ".########..########.",
    "..################..",
    "...##############...",
    ".....##########.....",
  ];
  // The eyes shut as retro steps them: the bull's lowered to slits, the
  // bear's covered and opened as slits at eye level.
  const BULL_SHUT = BULL.slice();
  BULL_SHUT[6] = "...##############...";
  BULL_SHUT[7] = ".....#..####..#.....";
  const BEAR_SHUT = BEAR.slice();
  BEAR_SHUT[6] = ".####..######..####.";
  const SLEEP_Z = ["###", "..#", ".#.", "#..", "###"];
  // Row action sprites in retro (Cells.js): a 5x6 pin and a 5x5 remove ×.
  const PIN = ["#####", ".#.#.", ".#.#.", "#####", "..#..", "..#.."];
  const REMOVE = ["#...#", ".#.#.", "..#..", ".#.#.", "#...#"];

  function spriteSVG(rows, cell, color) {
    const w = rows[0].length * cell;
    const h = rows.length * cell;
    let rects = "";
    rows.forEach((row, y) => {
      let x = 0;
      while (x < row.length) {
        if (row[x] !== "#") { x++; continue; }
        let end = x;
        while (end < row.length && row[end] === "#") end++;
        rects += `<rect x="${x * cell}" y="${y * cell}" width="${(end - x) * cell}" height="${cell}"/>`;
        x = end;
      }
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="${color}" shape-rendering="crispEdges">${rects}</svg>`;
  }

  const sprite = (bull, asleep) => (bull ? (asleep ? BULL_SHUT : BULL) : (asleep ? BEAR_SHUT : BEAR));

  // Header look toggle icon (Header.qml LookIcon): 5 columns, 4 rows with
  // bright cap and faint stem in retro; smooth curve through the same points.
  function markSVG(cell, rows, color) {
    const gap = 1;
    const pitch = cell + gap;
    const levels = [0.9, 0.45, 0.75, 0.25, 0.05].map((y) => Math.round(y * (rows - 1)));
    const w = levels.length * pitch - gap;
    const h = rows * pitch - gap;
    let rects = "";
    levels.forEach((lv, i) => {
      const x = i * pitch;
      const capY = lv * pitch;
      const stemY = capY + pitch;
      if (stemY < h) rects += `<rect x="${x}" y="${stemY}" width="${cell}" height="${h - stemY}" fill-opacity="0.35"/>`;
      rects += `<rect x="${x}" y="${capY}" width="${cell}" height="${cell}"/>`;
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="${color}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
  }

  function curveSVG(w, h, color) {
    const pts = [{ x: 0, y: 0.9 }, { x: 0.25, y: 0.45 }, { x: 0.5, y: 0.75 }, { x: 0.75, y: 0.25 }, { x: 1, y: 0.05 }];
    const at = (p) => [1 + p.x * (w - 2), 1 + p.y * (h - 2)];
    let d = `M${at(pts[0]).map((n) => n.toFixed(2)).join(" ")}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const [cx, cy] = at(pts[i]);
      const [nx, ny] = at(pts[i + 1]);
      d += `Q${cx.toFixed(2)} ${cy.toFixed(2)} ${((cx + nx) / 2).toFixed(2)} ${((cy + ny) / 2).toFixed(2)}`;
    }
    d += `L${at(pts[pts.length - 1]).map((n) => n.toFixed(2)).join(" ")}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  }

  // Crisp small UI glyphs used in smooth mode & menus so nothing depends on
  // missing Nerd Font glyphs in the webfont subset.
  const CHEVRON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="6" viewBox="0 0 10 6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 1l4 4 4-4"/></svg>`;
  const CHECK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="8" viewBox="0 0 10 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 4.2l2.6 2.6L9 1.2"/></svg>`;
  const PIN_SMOOTH_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.2 2h5.6M4.2 2v3.1L3 6.8h6L7.8 5.1V2M6 6.8V10.8"/></svg>`;

  // The header's icons, as Stonks' Cells.js draws them: each a path on a grid
  // of cells 3 px apart, scaled with the cell. "A" is an arc: center, radius,
  // from and to degrees, clockwise.
  const SOUND_CONE = [["M", 0.5, 3.5], ["L", 3.5, 3.5], ["L", 7.5, 0.5], ["L", 7.5, 10.5], ["L", 3.5, 7.5], ["L", 0.5, 7.5], ["Z"], ["fill"]];
  const CAMERA_BODY = [["M", 0.5, 3], ["L", 4.8, 3], ["L", 6.3, 0.5], ["L", 10.7, 0.5], ["L", 12.2, 3], ["L", 16.5, 3], ["L", 16.5, 10.5], ["L", 0.5, 10.5], ["Z"],
    ["M", 11.3, 6.6], ["A", 8.5, 6.6, 2.8, 0, 359.9], ["Z"], ["hollow"]];
  const ICONS = {
    soundOn: { columns: 6, rows: 4, path: SOUND_CONE.concat([["A", 7, 5.5, 3.8, -50, 50], ["stroke"], ["A", 7, 5.5, 7.4, -50, 50], ["stroke"]]) },
    soundOff: { columns: 6, rows: 4, path: SOUND_CONE.concat([["M", 10.5, 3.5], ["L", 14.5, 7.5], ["stroke"], ["M", 14.5, 3.5], ["L", 10.5, 7.5], ["stroke"]]) },
    // The page's own: on, and waiting for the reader's first click or key.
    soundWaiting: { columns: 6, rows: 4, path: SOUND_CONE },
    camera: { columns: 6, rows: 4, path: CAMERA_BODY },
    cameraLit: { columns: 6, rows: 4, path: CAMERA_BODY.concat([["dot", 8.5, 6.6, 1.6]]) },
    more: { columns: 6, rows: 4, path: [["dot", 3, 5.5, 1.6], ["dot", 8.5, 5.5, 1.6], ["dot", 14, 5.5, 1.6]] },
  };

  function iconSVG(name, cell, color) {
    const shape = ICONS[name];
    const s = cell / 3, w = shape.columns * cell - 1, h = shape.rows * cell - 1;
    const at = (cx, cy, r, deg) => `${(cx + r * Math.cos(deg * Math.PI / 180)).toFixed(3)} ${(cy + r * Math.sin(deg * Math.PI / 180)).toFixed(3)}`;
    let d = "", out = "";
    for (const o of shape.path) {
      if (o[0] === "M" || o[0] === "L") d += `${o[0]}${o[1]} ${o[2]}`;
      else if (o[0] === "A") {
        const [, cx, cy, r, a0, a1] = o;
        d += `M${at(cx, cy, r, a0)}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${at(cx, cy, r, a1)}`;
      } else if (o[0] === "Z") d += "Z";
      else if (o[0] === "dot") out += `<circle cx="${o[1]}" cy="${o[2]}" r="${o[3]}" fill="${color}"/>`;
      else {
        if (o[0] === "stroke") out += `<path d="${d}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`;
        else out += `<path d="${d}" fill="${color}"${o[0] === "hollow" ? ` fill-rule="evenodd"` : ""}/>`;
        d = "";
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${(w / s).toFixed(2)} ${(h / s).toFixed(2)}" aria-hidden="true">${out}</svg>`;
  }

  function fit(canvas) {
    const r = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(r.width));
    const h = Math.max(1, Math.round(r.height));
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  }

  // `room` is the share of the range kept clear above and below the line.
  function normFor(pts, base, room = 0.08) {
    let lo = base, hi = base;
    for (const p of pts) { lo = Math.min(lo, p.v); hi = Math.max(hi, p.v); }
    const pad = (hi - lo) * room || 1;
    lo -= pad; hi += pad;
    return (value) => (hi - value) / (hi - lo);
  }

  // A chart's high and low marked on the chart (HeroBand.RangeMarks): bold
  // price, then muted time or date, over the high and under the low, running
  // toward the middle. Hidden while crossed by the scrub line or before the
  // draw-in reaches the mark's end.
  function drawMarks(ctx, w, h, marks, at, revealX, scrubX) {
    ctx.save();
    const mono = v("--mono");
    const gap = 6;
    for (const m of marks) {
      const { x, top, bottom } = at(m.i, m.v);
      ctx.font = `700 11px ${mono}`;
      const priceW = ctx.measureText(m.value).width;
      ctx.font = `700 11px ${mono}`;
      const dateW = ctx.measureText(m.date).width;
      const width = priceW + gap + dateW;
      const left = Math.max(0, Math.min(w - width, x < w / 2 ? x - 2 : x - width + 2));
      if (revealX != null && revealX < left + width) continue;
      if (scrubX != null && scrubX >= 0 && scrubX > left - 4 && scrubX < left + width + 4) continue;
      const y = m.low ? Math.min(h - 2, Math.max(bottom + 13, h - 4)) : Math.max(11, Math.min(top - 5, 12));
      ctx.fillStyle = COL.fg;
      ctx.fillText(m.value, left, y);
      ctx.fillStyle = COL.muted;
      ctx.fillText(m.date, left + priceW + gap, y);
    }
    ctx.restore();
  }

  // The retro chart, as Stonks' RetroChart draws it: a faint grid, the
  // baseline as every other cell, a stem strictly between each cap and the
  // baseline so baseline dots stay visible, the cap at full color; extended
  // hours lighter (`hoursInk`), and columns left of `o.aside` fainter with
  // every other stem cell. `o.solid` draws solid stems for the pill.
  // Returns the grid it drew, which the chimes play.
  function drawRetro(ctx, w, h, pts, base, o) {
    const pixel = o.pixel, gap = o.gap, pitch = pixel + gap;
    const cols = Math.max(1, Math.floor(w / pitch));
    // Centre the complete columns without splitting a pixel at either edge.
    const step = gap || 1;
    const gridX = Math.floor(Math.max(0, w - (cols * pitch - gap)) / (2 * step)) * step;
    const xAt = c => gridX + c * pitch;
    const rows = Math.max(1, Math.floor(h / pixel));
    const topMargin = o.marks ? Math.ceil(16 / pixel) : 0;
    const botMargin = o.marks ? Math.ceil(16 / pixel) : 0;
    const plotRows = Math.max(2, rows - topMargin - botMargin);
    const norm = normFor((o.scale || pts).concat(o.marks || []), base, 0.08);
    const rowOf = (val) => topMargin + Math.round(norm(val) * (plotRows - 1));
    const baseRow = Math.max(0, Math.min(rows - 1, rowOf(base)));
    const baseY = baseRow * pixel;
    if (o.ghost) {
      ctx.fillStyle = rgba(COL.fg, o.ghost);
      for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) ctx.fillRect(xAt(c), r * pixel, pixel, pixel - gap);
    }
    ctx.fillStyle = o.baseColor || COL.faint;
    for (let c = 0; c < cols; c += 2) ctx.fillRect(xAt(c), baseY, pixel, pixel - gap);
    for (const t of o.ticks || []) {
      const c = Math.min(cols - 1, Math.floor(t * cols));
      const top = Math.max(0, (baseRow - 1) * pixel);
      ctx.fillRect(xAt(c), top, pixel, Math.min(h, (baseRow + 2) * pixel) - top);
    }
    const levels = [];
    const dim = [];
    const colOf = (p) => Math.min(cols - 1, Math.floor(p.x * cols));
    for (const p of pts) {
      const c = colOf(p);
      levels[c] = Math.max(0, Math.min(rows - 1, rowOf(p.v)));
      dim[c] = !!p.ext && !p.night;
    }
    // A column shows its last print, but a marked high or low print shows itself.
    for (const m of o.marks || []) {
      if (pts[m.i] && pts[m.i].v === m.v) levels[colOf(pts[m.i])] = Math.max(0, Math.min(rows - 1, rowOf(m.v)));
    }
    const reveal = o.reveal == null || o.reveal >= 1 ? cols : Math.ceil(cols * o.reveal);
    const stem = o.stem || 0.35;
    const hoursInk = o.hoursInk != null ? o.hoursInk : (o.aside ? 0.45 : 0.6);
    const asideCols = o.aside ? Math.floor(o.aside * cols) : 0;
    for (let c = 0; c < reveal; c++) {
      const lv = levels[c];
      if (lv === undefined) continue;
      const aside = c < asideCols;
      const color = aside && o.greyAside ? COL.muted : (o.toneColor || (lv <= baseRow ? COL.up : COL.down));
      const ink = aside ? (o.greyAside ? 1 : 0.4) : dim[c] ? hoursInk : 1;
      const y = lv * pixel;
      const top = Math.min(y, baseY) + pixel;
      const hh = Math.abs(y - baseY) - pixel;
      if (hh > 0 && !(aside && o.solid)) {
        ctx.fillStyle = rgba(color, (o.solid ? 1 : stem) * (aside ? 0.4 : ink));
        if (aside) {
          for (let k = 1; k < Math.abs(lv - baseRow); k += 2) {
            ctx.fillRect(xAt(c), (baseRow + k * Math.sign(lv - baseRow)) * pixel, pixel, pixel - gap);
          }
        } else {
          ctx.fillRect(xAt(c), top, pixel, hh);
        }
      }
      ctx.fillStyle = rgba(color, (o.cap || 1) * ink);
      ctx.fillRect(xAt(c), y, pixel, pixel);
    }
    let scrubX = -1;
    if (o.scrub >= 0 && pts[o.scrub]) {
      const c = colOf(pts[o.scrub]);
      scrubX = xAt(c) + pixel / 2;
      ctx.fillStyle = rgba(COL.fg, 0.3);
      ctx.fillRect(xAt(c), 0, pixel, h);
      ctx.fillStyle = COL.fg;
      ctx.fillRect(xAt(c), levels[c] * pixel, pixel, pixel);
    } else if (o.lastCap >= 0 && pts[o.lastCap] && reveal >= cols) {
      const c = colOf(pts[o.lastCap]);
      ctx.fillStyle = COL.fg;
      ctx.fillRect(xAt(c), levels[c] * pixel, pixel, pixel);
    }
    if (o.marks && o.marks.length) {
      const revealX = reveal >= cols ? w : xAt(reveal);
      drawMarks(ctx, w, h, o.marks, (i, value) => {
        const row = Math.max(0, Math.min(rows - 1, rowOf(value)));
        return { x: xAt(colOf(pts[i])) + pixel / 2, top: row * pixel, bottom: (row + 1) * pixel };
      }, revealX, scrubX);
    }
    return { retro: true, grid: { gridX, pitch, columns: cols, rows, levels, baseRow } };
  }

  // The smooth chart (SmoothChart.qml + ChartPaint.js): line in up/down
  // colors either side of the dashed baseline, fading gradient wash on 1D
  // days (`o.fade`), flat wash on ranges/aside; extended hours lighter,
  // aside thinner with no wash, and a live dot with soft halo on 1D.
  function drawSmooth(ctx, w, h, pts, base, o) {
    if (!pts.length) return;
    const pad = o.marks ? 18 : (o.pad == null ? 6 : o.pad);
    const norm = normFor((o.scale || pts).concat(o.marks || []), base, 0.08);
    const X = (x) => 1 + x * (w - 2);
    const Y = (value) => pad + norm(value) * (h - 2 * pad);
    const by = Math.round(Y(base)) + 0.5;
    let minY = by - 1, maxY = by + 1;
    for (const p of pts) {
      const py = Y(p.v);
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }

    ctx.save();
    ctx.strokeStyle = rgba(COL.fg, 0.28);
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 4]);
    ctx.beginPath(); ctx.moveTo(0, by); ctx.lineTo(w, by); ctx.stroke();
    ctx.setLineDash([]);
    for (const t of o.ticks || []) {
      const x = Math.round(X(t)) + 0.5;
      ctx.beginPath(); ctx.moveTo(x, by - 4); ctx.lineTo(x, by + 4); ctx.stroke();
    }
    ctx.restore();

    const clipW = o.reveal == null || o.reveal >= 1 ? w : X(o.reveal);
    const hoursAlpha = o.hoursAlpha != null ? o.hoursAlpha : (o.aside ? 0.45 : 0.6);
    const runs = [];
    pts.forEach((p, i) => {
      const last = runs[runs.length - 1];
      const dim = !!p.ext && !p.night;
      if (!last || last.dim !== dim) {
        const run = { dim, pts: i ? [pts[i - 1]] : [] };
        runs.push(run);
      }
      runs[runs.length - 1].pts.push(p);
    });
    const asideX = o.aside ? X(o.aside) : 0;
    const upCol = o.singleColor || COL.up;
    const downCol = o.singleColor || COL.down;

    for (const run of runs) {
      const line = new Path2D();
      run.pts.forEach((p, i) => (i ? line.lineTo(X(p.x), Y(p.v)) : line.moveTo(X(p.x), Y(p.v))));
      const area = new Path2D(line);
      area.lineTo(X(run.pts[run.pts.length - 1].x), by);
      area.lineTo(X(run.pts[0].x), by);
      area.closePath();
      const a = run.dim ? hoursAlpha : 1;
      for (const [color, y0, y1, above] of [[upCol, 0, by, true], [downCol, by, h, false]]) {
        for (const [x0, x1, aside] of [[0, Math.min(asideX, clipW), true], [asideX, clipW, false]]) {
          if (x1 <= x0) continue;
          ctx.save();
          ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
          if (!aside && !o.noWash) {
            if (o.fade) {
              const grad = above
                ? ctx.createLinearGradient(0, Math.min(by - 1, minY), 0, by)
                : ctx.createLinearGradient(0, by, 0, Math.max(by + 1, maxY));
              if (above) {
                grad.addColorStop(0, rgba(color, 0.34));
                grad.addColorStop(1, rgba(color, 0));
              } else {
                grad.addColorStop(0, rgba(color, 0));
                grad.addColorStop(1, rgba(color, 0.34));
              }
              ctx.fillStyle = grad;
            } else {
              ctx.fillStyle = rgba(color, 0.16 * a);
            }
            ctx.fill(area);
          }
          ctx.strokeStyle = aside && o.greyAside ? COL.muted : rgba(color, aside ? 0.4 : a);
          ctx.lineWidth = (o.lineWidth || 1.75) * (aside ? 0.5 : 1);
          ctx.lineJoin = "round"; ctx.lineCap = "round";
          ctx.stroke(line);
          ctx.restore();
        }
      }
    }

    const dot = (p, r, color) => {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(X(p.x), Y(p.v), r, 0, Math.PI * 2); ctx.fill();
    };
    let scrubX = -1;
    if (o.scrub >= 0 && pts[o.scrub]) {
      const p = pts[o.scrub];
      scrubX = X(p.x);
      ctx.fillStyle = rgba(COL.fg, 0.6);
      ctx.fillRect(Math.round(scrubX), 0, 1, h);
      dot(p, 4, COL.fg);
    } else if (o.lastCap >= 0 && pts[o.lastCap] && clipW >= w) {
      const p = pts[o.lastCap];
      const c = p.v >= base ? upCol : downCol;
      dot(p, 7, rgba(c, 0.25));
      dot(p, 3.2, c);
    }
    if (o.marks && o.marks.length) {
      drawMarks(ctx, w, h, o.marks, (i, value) => ({ x: X(pts[i].x), top: Y(value), bottom: Y(value) }), clipW, scrubX);
    }
    return { retro: false, geometry: { points: pts.map((p) => ({ x: p.x, y: norm(p.v) })) } };
  }

  // A thin rule: dotted cells in retro, a line in smooth.
  function drawRule(canvas, retro, segments, tickAt) {
    const { ctx, w, h } = fit(canvas);
    const y = Math.round(h / 2) - 1;
    let x0 = 0;
    for (const [frac, color, alpha] of segments) {
      const x1 = x0 + frac * w;
      ctx.fillStyle = rgba(color, alpha);
      if (retro) for (let x = Math.ceil(x0 / 3) * 3; x < x1 - 1; x += 3) ctx.fillRect(x, y, 2, 2);
      else ctx.fillRect(x0, y, x1 - x0, 2);
      x0 = x1;
    }
    if (tickAt != null) {
      const x = Math.min(w - 2, Math.max(0, Math.round(tickAt * (w - 2))));
      ctx.fillStyle = COL.fg;
      if (retro) for (let ty = 0; ty + 2 <= h; ty += 3) ctx.fillRect(x, ty, 2, 2);
      else ctx.fillRect(x, 0, 2, h);
    }
  }

  return {
    COL, rgba, blockCells, blocksSVG, spriteSVG, sprite,
    SLEEP_Z, PIN, REMOVE, BULL, BEAR,
    markSVG, curveSVG, iconSVG, CHEVRON_SVG, CHECK_SVG, PIN_SMOOTH_SVG,
    fit, drawRetro, drawSmooth, drawRule,
  };
})();
