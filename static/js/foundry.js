/* VideoFoundry — the foundry scene.
 * A deterministic 2D canvas scene: every frame is a pure function of t (seconds), so the
 * same code drives the live project page and the frame-by-frame teaser render.
 *
 *   Foundry.draw(ctx, t, {x, y, s, w, h}, opts)
 *     x, y : world point shown at the canvas centre      s : CSS px per world unit
 *     w, h : canvas size in CSS px (ctx already scaled by devicePixelRatio)
 *   opts: { labels:0..1, stage:null|0..2, query:null|int, spot:null|{x,y,r,a}, night:0..1 }
 */
(function () {
  'use strict';
  const TAU = Math.PI * 2;
  const INK = '#0d1b33';
  const C = {
    white: '#ffffff', paper: '#f4f7fd',
    steelL: '#d5deee', steelM: '#93a6c6', steelD: '#51648b', steelX: '#2c3a5c',
    wall: '#182a4d', wallD: '#13223f', wallL: '#22386a', beam: '#2a4273',
    floor: '#22355e', floorD: '#0b1328',
    blue: '#3b9bff', blueD: '#1f6fd6', blueL: '#c4e2ff',
    green: '#25c88d', greenD: '#0f9b6a', greenL: '#bdf4de',
    mint: '#7fe7d6', red: '#f0524f', redL: '#ff8f8a', purple: '#9b7bff', purpleD: '#6d4ae0',
    hot: '#fff3c4', yel: '#ffd24a', org: '#ff9a1f', orgD: '#ff5a1f', hat: '#ffc933', hatD: '#f2a900',
  };
  const TEAM = {
    blue: { main: C.blue, dark: C.blueD, pale: C.blueL },
    green: { main: C.green, dark: C.greenD, pale: C.greenL },
    grey: { main: '#aab8d2', dark: '#6f80a3', pale: '#e3e9f5' },
  };
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, p) => a + (b - a) * p;
  const frac = x => x - Math.floor(x);
  const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const hash2 = (n, m) => hash(n * 31.7 + m * 17.3 + 0.5);
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const eIO = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const eOut = x => 1 - Math.pow(1 - x, 3);
  const eBack = x => 1 + 2.7 * Math.pow(x - 1, 3) + 1.7 * Math.pow(x - 1, 2);

  /* ---------- layout (world units, y grows downward) ---------- */
  const L = {
    W: 3600, X0: 60, X1: 3540, GY: 800, CEIL: 200,
    console: { x: 550, y: 700 },
    P0: { x: 668, y: 716 }, P1: { x: 872, y: 440 }, P2: { x: 1058, y: 440 },   // collection belt
    cat: { y: 462, x0: 846, x1: 1076 },
    FX: 1190,                                                                    // furnace centre
    HX: 1378, PX: 1626,                                                          // crucible home / pour x
    line: { x0: 1775, x1: 2806, y: 640, first: 1818 },
    za: 2010, zb: 2440,                                                          // annotation zones
    board: { x: 2096, y: 288, w: 256, h: 190 },
    trainer: { x: 2815, y: 420, w: 335, h: 380 },
    gauge: { x: 3200, y: 318, w: 176, h: 136 },
    chim: [1308, 2230, 2985],
  };
  const QUERIES = [
    ['RoboBench-MCQ', 'humanoid robot pouring tea between a teapot and cups', 'robot gripper aligning and inserting a component'],
    ['GroundingYT', 'cooking tutorial with pots pans and kitchen tools', 'wok cooking lesson, ingredients prepared and stir-fried'],
    ['VALU', 'local news video building evacuation smoke visible', 'police bodycam apartment fire evacuation on scene'],
    ['V-STaR', 'city traffic and vehicles moving through intersections', 'mechanic changing a tire beside a car'],
    ['ReXSonoVQA', 'shoulder ultrasound examination with probe adjustment', 'dynamic wrist ultrasound examining the median nerve'],
    ['MedVidBench', 'robotic-assisted surgery procedure video', 'robot-assisted prostatectomy surgical procedure'],
  ];
  const POLICY = [
    { tag: 'P0', lines: ['Annotate the video and generate', 'QA content using the supplied', 'definitions and schema.'], hi: 0 },
    { tag: 'P02', lines: ['Annotate the video and generate', 'QA content using the supplied', 'definitions and schema.', '+ Do not start at a climax when', '  preceding actions belong.'], hi: 2 },
    { tag: 'P020', lines: ['Annotate the video and generate', 'QA content using the supplied', 'definitions and schema.', '+ Do not start at a climax when', '  preceding actions belong.', '+ Include the lead-in, event,', '  and relevant reactions.'], hi: 2 },
  ];
  const TB = 110, TDT = 1.2;        // collection belt speed (px/s), tile interval (s)
  const LV = 62, LT = 2.4;          // annotation line speed, clip interval
  const CRANE_T = 12;

  let thumbs = null, thumbN = 0, TW = 160, TH = 100;
  function loadThumbs(url, n, tw, th) {
    return new Promise(res => {
      const im = new Image();
      im.onload = () => { thumbs = im; thumbN = n; TW = tw || 160; TH = th || 100; res(true); };
      im.onerror = () => res(false);
      im.src = url;
    });
  }

  /* ---------- primitives ---------- */
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2)) || 0;   // a shrinking tile can ask for a slightly negative radius
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else {
      r = Math.min(r, w / 2, h / 2);
      ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    }
  }
  function box(ctx, x, y, w, h, r, fill, lw = 3.5, stroke = INK) {
    rr(ctx, x, y, w, h, r);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.stroke(); }
  }
  function circ(ctx, x, y, r, fill, lw = 3, stroke = INK) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.stroke(); }
  }
  function path(ctx, pts, close) {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    if (close) ctx.closePath();
  }
  function poly(ctx, pts, fill, lw = 3.5, stroke = INK) {
    path(ctx, pts, true);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.lineJoin = 'round'; ctx.stroke(); }
  }
  function line(ctx, pts, lw, stroke, cap = 'round') {
    path(ctx, pts, false); ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.lineCap = cap; ctx.lineJoin = 'round'; ctx.stroke();
  }
  function tube(ctx, pts, w, fill) { line(ctx, pts, w + 6, INK); line(ctx, pts, w, fill); }
  function glow(ctx, x, y, r, color, a = 1) {
    if (a <= 0.003) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a; ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore();
  }
  function vgrad(ctx, y0, y1, stops) {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    for (const [p, c] of stops) g.addColorStop(p, c);
    return g;
  }
  let PX = 1;   // current CSS px per world unit — used to skip unreadable text
  function text(ctx, str, x, y, size, color, o = {}) {
    if (size * PX < (o.min || 4.2)) return;
    ctx.font = `${o.weight || 700} ${size}px ${o.mono ? '"JetBrains Mono", ui-monospace, monospace' : '"Barlow Condensed", "Arial Narrow", sans-serif'}`;
    ctx.textAlign = o.align || 'center'; ctx.textBaseline = o.base || 'middle'; ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }
  function check(ctx, x, y, r, col) { line(ctx, [[x - r * .5, y], [x - r * .12, y + r * .4], [x + r * .55, y - r * .42]], r * .3, col); }
  function cross(ctx, x, y, r, col) { line(ctx, [[x - r * .42, y - r * .42], [x + r * .42, y + r * .42]], r * .3, col); line(ctx, [[x + r * .42, y - r * .42], [x - r * .42, y + r * .42]], r * .3, col); }
  function play(ctx, x, y, r, col) { ctx.beginPath(); ctx.moveTo(x - r * .42, y - r * .55); ctx.lineTo(x + r * .62, y); ctx.lineTo(x - r * .42, y + r * .55); ctx.closePath(); ctx.fillStyle = col; ctx.fill(); }
  function lock(ctx, x, y, s) {
    ctx.lineWidth = 2.6 * s; ctx.strokeStyle = INK; ctx.beginPath(); ctx.arc(x, y - 4 * s, 5 * s, Math.PI, 0); ctx.stroke();
    box(ctx, x - 8 * s, y - 4 * s, 16 * s, 13 * s, 3 * s, C.hat, 2.4 * s);
  }
  function crown(ctx, x, y, s) {
    poly(ctx, [[x - 11 * s, y + 6 * s], [x - 12 * s, y - 6 * s], [x - 5 * s, y], [x, y - 9 * s], [x + 5 * s, y], [x + 12 * s, y - 6 * s], [x + 11 * s, y + 6 * s]], C.hat, 2.2 * s);
  }

  /* ---------- video tile ---------- */
  const TILE_COL = [['#4ea6ff', '#1f6fd6'], ['#62c4ff', '#2488de'], ['#7aa8ff', '#4468e0'], ['#3fd0c4', '#1898ad'], ['#5b8cff', '#2d4fd0'], ['#56b6f7', '#2a78cf']];
  function tile(ctx, cx, cy, w, h, o = {}) {
    const id = o.id || 0, st = o.state || 'ok';
    if (!(w > .5 && h > .5)) return;
    ctx.save(); ctx.translate(cx, cy); if (o.rot) ctx.rotate(o.rot); if (o.sc && o.sc !== 1) ctx.scale(o.sc, o.sc);
    if (o.alpha !== undefined) ctx.globalAlpha *= o.alpha;
    const r = Math.min(w, h) * .16;
    rr(ctx, -w / 2, -h / 2, w, h, r);
    if (thumbs && st !== 'raw' && !o.plain) {
      ctx.save(); ctx.clip();
      const k = Math.floor(hash(id * 7.13 + 3) * thumbN) % thumbN;
      ctx.drawImage(thumbs, k * TW, 0, TW, TH, -w / 2, -h / 2, w, h);
      ctx.restore(); rr(ctx, -w / 2, -h / 2, w, h, r);
    } else {
      const pc = st === 'raw' ? ['#b4c1d8', '#7f90b0'] : TILE_COL[Math.floor(hash(id * 3.7 + 1) * TILE_COL.length) % TILE_COL.length];
      const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, pc[0]); g.addColorStop(1, pc[1]);
      ctx.fillStyle = g; ctx.fill();
    }
    if (st === 'bad') { ctx.fillStyle = 'rgba(240,82,79,.55)'; ctx.fill(); }
    if (o.heat > 0.01) { ctx.fillStyle = `rgba(255,150,40,${0.75 * o.heat})`; ctx.fill(); }
    ctx.lineWidth = o.lw || Math.max(2.4, w * .045); ctx.strokeStyle = st === 'bad' ? '#7a1512' : INK; ctx.stroke();
    if (o.film) {                                   // film perforations
      const n = 6, pw = w * .07, ph = h * .09;
      ctx.fillStyle = 'rgba(8,16,36,.82)';
      ctx.fillRect(-w / 2 + 2, -h / 2 + 2, w - 4, ph + 4); ctx.fillRect(-w / 2 + 2, h / 2 - ph - 6, w - 4, ph + 4);
      ctx.fillStyle = '#dfe9fb';
      for (let i = 0; i < n; i++) {
        const px = -w / 2 + (i + .5) * (w / n) - pw / 2;
        ctx.fillRect(px, -h / 2 + 4, pw, ph); ctx.fillRect(px, h / 2 - ph - 4, pw, ph);
      }
    }
    if (!o.noplay) {
      const pr = Math.min(w, h) * .3;
      ctx.beginPath(); ctx.arc(0, 0, pr * .98, 0, TAU); ctx.fillStyle = 'rgba(8,18,40,.42)'; ctx.fill();
      play(ctx, 0, 0, pr * .82, '#fff');
    }
    ctx.restore();
  }

  /* ---------- robot (factory worker) ---------- */
  function robot(ctx, x, y, o = {}) {
    const s = o.s || 1, d = o.dir || 1, col = TEAM[o.team || 'blue'];
    const w = o.walk, moving = w !== undefined && w !== null;
    const bob = moving ? -Math.abs(Math.sin(w)) * 2.6 : Math.sin(o.idle || 0) * 1.1;
    let aB = moving ? Math.sin(w) * .55 : .08, aF = moving ? -Math.sin(w) * .55 : -.08;
    if (o.armF !== undefined) aF = o.armF; if (o.armB !== undefined) aB = o.armB;
    ctx.save(); ctx.translate(x, y); ctx.scale(s * d, s); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // shadow
    ctx.fillStyle = 'rgba(4,8,20,.35)'; ctx.beginPath(); ctx.ellipse(0, 1, 26, 5, 0, 0, TAU); ctx.fill();
    const arm = (sx, ang, front) => {
      const Ln = 25, hx = sx + Math.sin(ang) * Ln, hy = -55 + bob + Math.cos(ang) * Ln;
      line(ctx, [[sx, -55 + bob], [hx, hy]], 10, INK); line(ctx, [[sx, -55 + bob], [hx, hy]], 5, front ? '#fff' : '#dbe3f2');
      circ(ctx, hx, hy, 5.6, col.main, 2.6);
      return [hx, hy];
    };
    arm(-9, aB, false);
    for (const side of [-1, 1]) {
      const ph = moving ? w + (side > 0 ? 0 : Math.PI) : 0;
      const fx = side * 8 + (moving ? Math.cos(ph) * 10 : 0), fy = moving ? -Math.max(0, Math.sin(ph)) * 7 : 0;
      line(ctx, [[side * 7, -29 + bob], [fx, -7 + fy]], 9.5, INK); line(ctx, [[side * 7, -29 + bob], [fx, -7 + fy]], 4.6, side > 0 ? '#fff' : '#dbe3f2');
      box(ctx, fx - 8, -10 + fy, 20, 10, 4.5, col.dark, 2.6);
    }
    // body
    box(ctx, -20, -63 + bob, 40, 37, 12, '#fff', 3.3);
    box(ctx, -9, -54 + bob, 19, 11, 3.5, col.main, 2.4);
    circ(ctx, 4.5, -48.5 + bob, 2.2, o.lamp || '#fff', 0);
    line(ctx, [[-15, -33 + bob], [15, -33 + bob]], 2.4, 'rgba(13,27,51,.28)');
    // head
    const hy = -102 + bob + (o.nod || 0);
    box(ctx, -29, hy + 12, 8, 15, 3.5, col.main, 2.6); box(ctx, 21, hy + 12, 8, 15, 3.5, col.main, 2.6);
    box(ctx, -23, hy, 46, 38, 13, '#fff', 3.3);
    box(ctx, -14, hy + 8, 32, 21, 8, '#11233f', 0);
    ctx.strokeStyle = o.eye || C.mint; ctx.lineWidth = 3;
    const blink = o.blink;
    for (const ex of [-5, 9]) {
      ctx.beginPath();
      if (blink) { ctx.moveTo(ex - 4, hy + 20); ctx.lineTo(ex + 4, hy + 20); }
      else ctx.arc(ex, hy + 21, 4.4, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
    }
    if (o.hat !== false) {
      ctx.beginPath(); ctx.arc(0, hy + 3, 25, Math.PI, 0); ctx.closePath();
      ctx.fillStyle = C.hat; ctx.fill(); ctx.lineWidth = 3.2; ctx.strokeStyle = INK; ctx.stroke();
      box(ctx, -27, hy, 62, 7, 3.5, C.hatD, 2.8);
      box(ctx, -4, hy - 24, 8, 9, 2.5, C.hatD, 2.4);
      line(ctx, [[0, hy - 24], [0, hy - 33]], 3, INK); circ(ctx, 0, hy - 37, 4.6, col.main, 2.6);
    } else {
      line(ctx, [[0, hy], [0, hy - 11]], 3, INK); circ(ctx, 0, hy - 15, 5, col.main, 2.6);
    }
    const [hx, hy2] = arm(11, aF, true);
    // tool in the front hand
    const tl = o.tool;
    if (tl === 'label') {
      ctx.save(); ctx.translate(hx + 2, hy2 - 16); ctx.rotate(-.12);
      box(ctx, -17, -13, 34, 26, 4, '#fff', 2.6);
      text(ctx, 'Q', -9, -5, 10, C.blueD, { min: 3 }); text(ctx, 'A', -9, 6, 10, C.greenD, { min: 3 });
      line(ctx, [[-2, -5], [11, -5]], 2.2, '#9fb0cc'); line(ctx, [[-2, 6], [9, 6]], 2.2, '#9fb0cc');
      ctx.restore();
    } else if (tl === 'bar') {
      ctx.save(); ctx.translate(hx + 2, hy2 - 12);
      box(ctx, -20, -7, 40, 14, 4, '#11233f', 2.4); box(ctx, -8, -4, 20, 8, 3, C.green, 0);
      ctx.restore();
    } else if (tl === 'paddle') {
      line(ctx, [[hx, hy2], [hx + 2, hy2 - 26]], 5, INK); line(ctx, [[hx, hy2], [hx + 2, hy2 - 26]], 2.2, '#c9a36a');
      const ok = o.toolData !== false, pop = o.toolPop === undefined ? 1 : o.toolPop;
      ctx.save(); ctx.translate(hx + 2, hy2 - 40); ctx.scale(d * pop, pop);
      circ(ctx, 0, 0, 16, ok ? '#39d98a' : '#ff6b66', 3);
      if (ok) check(ctx, 0, 0, 15, '#fff'); else cross(ctx, 0, 0, 15, '#fff');
      ctx.restore();
    } else if (tl === 'scissors') {
      ctx.save(); ctx.translate(hx + 3, hy2 - 14); ctx.rotate(-.5); const op = (o.toolData || 0) * .5 + .12;
      for (const sg of [-1, 1]) {
        ctx.save(); ctx.rotate(sg * op);
        line(ctx, [[0, 0], [0, -24]], 5.5, INK); line(ctx, [[0, 0], [0, -24]], 2.4, '#e9eef8');
        circ(ctx, sg * 5, 8, 5.2, null, 3, '#a66bff');
        ctx.restore();
      }
      ctx.restore();
    } else if (tl === 'pen') {
      ctx.save(); ctx.translate(hx, hy2); ctx.rotate(-.9 + (o.toolData || 0) * .25);
      box(ctx, -3.5, -30, 7, 26, 2, C.hat, 2.2); poly(ctx, [[-3.5, -4], [3.5, -4], [0, 4]], '#f6d7a8', 2);
      ctx.restore();
    } else if (tl === 'clipboard') {
      ctx.save(); ctx.translate(hx + 4, hy2 - 12); ctx.rotate(.1);
      box(ctx, -15, -19, 30, 38, 4, '#c9935a', 2.6); box(ctx, -11, -14, 22, 30, 2, '#fff', 1.6);
      box(ctx, -6, -23, 12, 7, 2, C.steelM, 2);
      for (let i = 0; i < 3; i++) {
        const yy = -8 + i * 8; const ok = i < (o.toolData === undefined ? 3 : o.toolData);
        if (ok) check(ctx, -6, yy, 6, C.greenD); line(ctx, [[-1, yy], [8, yy]], 1.8, '#9fb0cc');
      }
      ctx.restore();
    } else if (tl === 'scroll') {
      ctx.save(); ctx.translate(hx + 3, hy2 - 14); ctx.rotate(-.08);
      box(ctx, -13, -17, 26, 34, 4, '#fff', 2.5);
      for (let i = 0; i < 4; i++) line(ctx, [[-8, -10 + i * 7], [8 - (i % 2) * 5, -10 + i * 7]], 2, '#9fb0cc');
      ctx.restore();
    }
    ctx.restore();
  }
  function nameTag(ctx, x, y, str, team, a) {
    if (a <= 0.01) return;
    ctx.save(); ctx.globalAlpha = a;
    ctx.font = '700 17px "Barlow Condensed", sans-serif';
    const w = ctx.measureText(str).width + 34;
    box(ctx, x - w / 2, y - 14, w, 28, 14, 'rgba(8,16,36,.92)', 2, TEAM[team].main);
    circ(ctx, x - w / 2 + 14, y, 4.5, TEAM[team].main, 0);
    text(ctx, str, x + 8, y + 1, 17, '#fff', { min: 3 });
    ctx.restore();
  }

  /* ---------- sky + exterior ---------- */
  function drawSky(ctx, t, vr) {
    ctx.fillStyle = vgrad(ctx, -1200, 860, [[0, '#04060f'], [.45, '#0a1330'], [.78, '#1a2456'], [.93, '#3a2a5c'], [1, '#5a3353']]);
    ctx.fillRect(vr.x0, vr.y0, vr.x1 - vr.x0, vr.y1 - vr.y0);
    // stars
    for (let i = 0; i < 150; i++) {
      const sx = -500 + hash(i * 1.7) * 4600, sy = -1150 + hash(i * 2.9 + 4) * 1260;
      if (sx < vr.x0 || sx > vr.x1 || sy < vr.y0) continue;
      const tw = .45 + .55 * Math.sin(t * (0.6 + hash(i) * 1.6) + i);
      ctx.globalAlpha = (0.25 + 0.6 * hash(i * 5.3)) * tw * clamp((120 - sy) / 300);
      ctx.fillStyle = '#dfe9ff'; const r = 1.2 + hash(i * 9.1) * 1.9;
      ctx.fillRect(sx - r / 2, sy - r / 2, r, r);
    }
    ctx.globalAlpha = 1;
    // moon
    glow(ctx, 3010, -560, 260, 'rgba(160,190,255,.5)', .55);
    circ(ctx, 3010, -560, 62, '#eef3ff', 0); circ(ctx, 2988, -576, 13, '#d6e0f5', 0); circ(ctx, 3030, -540, 9, '#d6e0f5', 0);
    // distant skyline
    ctx.fillStyle = '#0c1634';
    for (let i = 0; i < 46; i++) {
      const bx = -700 + i * 118 + hash(i * 3.3) * 40, bw = 70 + hash(i * 4.1) * 70, bh = 60 + hash(i * 6.7) * 190;
      if (bx > 30 && bx + bw < 3570) continue;
      ctx.fillRect(bx, 800 - bh, bw, bh);
      if (hash(i * 8.8) > .55) ctx.fillRect(bx + bw * .3, 800 - bh - 60, 12, 60);
    }
    ctx.fillStyle = 'rgba(255,196,110,.5)';
    for (let i = 0; i < 46; i++) {
      const bx = -700 + i * 118 + hash(i * 3.3) * 40, bw = 70 + hash(i * 4.1) * 70, bh = 60 + hash(i * 6.7) * 190;
      if (bx > 30 && bx + bw < 3570) continue;
      for (let k = 0; k < 5; k++) if (hash2(i, k) > .5) ctx.fillRect(bx + 10 + hash2(i, k + 9) * (bw - 26), 800 - bh + 14 + hash2(i, k + 20) * (bh - 30), 7, 9);
    }
    // ground outside
    ctx.fillStyle = vgrad(ctx, 800, 1500, [[0, '#0d1731'], [1, '#050912']]);
    ctx.fillRect(vr.x0, 800, vr.x1 - vr.x0, Math.max(0, vr.y1 - 800));
  }
  function puff(ctx, x, y, r, a, tint) {
    const blob = rad => { ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.arc(x - r * .72, y + r * .28, rad * .68, 0, TAU); ctx.arc(x + r * .78, y + r * .2, rad * .72, 0, TAU); };
    ctx.globalAlpha = a * .5; ctx.fillStyle = '#6f83ad'; blob(r + 2.6); ctx.fill();
    ctx.globalAlpha = a; ctx.fillStyle = tint; blob(r); ctx.fill();
    ctx.globalAlpha = a * .5; ctx.fillStyle = '#c3d0e8'; ctx.beginPath(); ctx.arc(x + r * .3, y + r * .34, r * .62, 0, TAU); ctx.arc(x - r * .6, y + r * .5, r * .42, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
  }
  function drawChimneys(ctx, t, vr) {
    L.chim.forEach((cx, ci) => {
      const main = ci === 0, top = main ? -120 : -40, wd = main ? 74 : 56;
      // smoke (behind the stack)
      const n = main ? 9 : 6, per = main ? 7.5 : 9, H = main ? 760 : 520;
      for (let k = 0; k < n; k++) {
        const ph = frac(t / per + k / n + ci * .37), y = top - 14 - ph * H;
        const x = cx + Math.sin(ph * 5.2 + k * 1.9 + ci) * (14 + ph * 46) + ph * ph * 150;
        const r = (main ? 22 : 15) + ph * (main ? 60 : 44);
        const a = Math.min(1, ph * 9) * Math.pow(1 - ph, 1.25) * .95;
        if (y - r * 2 > vr.y1 || a < .01) continue;
        puff(ctx, x, y, r, a, main && ph < .12 ? '#ffe7c9' : '#f2f6fd');
      }
      if (main) glow(ctx, cx, top - 10, 110, 'rgba(255,140,50,.9)', .35 + .15 * Math.sin(t * 6));
      // stack
      box(ctx, cx - wd / 2, top, wd, 330 - top, 4, vgrad(ctx, top, 200, [[0, '#e8eef9'], [1, '#aebcd6']]), 4);
      box(ctx, cx - wd / 2, top + 34, wd, 30, 0, C.red, 3.5);
      box(ctx, cx - wd / 2 - 9, top - 14, wd + 18, 20, 5, '#f4f7fd', 4);
      ctx.fillStyle = 'rgba(13,27,51,.16)'; ctx.fillRect(cx + wd / 2 - 16, top + 6, 13, 190 - top);
    });
  }
  function drawShell(ctx, t) {
    // back wall
    ctx.fillStyle = vgrad(ctx, 200, 800, [[0, '#101d3b'], [.5, C.wall], [1, '#1d3160']]);
    ctx.fillRect(L.X0, 200, L.X1 - L.X0, 600);
    // wall panels + rivets
    for (let x = L.X0 + 140; x < L.X1; x += 290) { ctx.fillStyle = 'rgba(8,16,36,.34)'; ctx.fillRect(x - 5, 200, 10, 600); ctx.fillStyle = 'rgba(120,150,210,.10)'; ctx.fillRect(x + 5, 200, 3, 600); }
    ctx.fillStyle = 'rgba(8,16,36,.28)'; ctx.fillRect(L.X0, 520, L.X1 - L.X0, 6);
    // high windows
    for (let x = L.X0 + 34; x < L.X1 - 120; x += 290) {
      if (Math.abs(x + 106 - L.FX) < 190) continue;
      box(ctx, x + 174, 232, 92, 70, 8, vgrad(ctx, 232, 302, [[0, '#182f66'], [1, '#2a3f7c']]), 3.5);
      line(ctx, [[x + 220, 232], [x + 220, 302]], 3, INK); line(ctx, [[x + 174, 267], [x + 266, 267]], 3, INK);
      ctx.fillStyle = 'rgba(190,215,255,.18)'; ctx.fillRect(x + 180, 238, 14, 26);
    }
    // sawtooth roof
    for (let x = L.X0; x < L.X1 - 10; x += 290) {
      const w = Math.min(290, L.X1 - x);
      poly(ctx, [[x, 204], [x, 112], [x + w, 204]], vgrad(ctx, 112, 204, [[0, '#3c517f'], [1, '#27385f']]), 4);
      poly(ctx, [[x + 8, 196], [x + 8, 136], [x + 60, 152], [x + 60, 196]], `rgba(255,190,96,${.55 + .15 * Math.sin(t * 2.1 + x)})`, 3);
    }
    box(ctx, L.X0 - 14, 196, L.X1 - L.X0 + 28, 20, 4, '#31466f', 4);
    // end walls
    box(ctx, L.X0 - 14, 210, 30, 600, 3, '#2a3c66', 4); box(ctx, L.X1 - 16, 210, 30, 600, 3, '#2a3c66', 4);
    // floor
    ctx.fillStyle = vgrad(ctx, 800, 870, [[0, '#2a4172'], [.12, '#1d2f58'], [1, '#111c3a']]);
    ctx.fillRect(L.X0 - 14, 800, L.X1 - L.X0 + 28, 70);
    line(ctx, [[L.X0 - 14, 800], [L.X1 + 14, 800]], 4, INK, 'butt');
    line(ctx, [[L.X0 - 14, 870], [L.X1 + 14, 870]], 4, INK, 'butt');
    for (let x = L.X0 + 40; x < L.X1; x += 160) { ctx.fillStyle = 'rgba(8,16,36,.3)'; ctx.fillRect(x, 804, 3, 64); }
    // hazard stripe in front of the furnace
    ctx.save(); rr(ctx, 1060, 803, 420, 13, 3); ctx.clip();
    ctx.fillStyle = C.hat; ctx.fillRect(1060, 803, 420, 13); ctx.fillStyle = INK;
    for (let x = 1050; x < 1500; x += 26) { ctx.beginPath(); ctx.moveTo(x, 816); ctx.lineTo(x + 13, 803); ctx.lineTo(x + 26, 803); ctx.lineTo(x + 13, 816); ctx.fill(); }
    ctx.restore(); box(ctx, 1060, 803, 420, 13, 3, null, 2.5);
  }
  function drawLamps(ctx, t) {
    for (const x of [330, 760, 1560, 1960, 2600, 3380]) {
      line(ctx, [[x, 214], [x, 268]], 3, INK);
      poly(ctx, [[x - 26, 292], [x - 12, 268], [x + 12, 268], [x + 26, 292]], '#3b4f7d', 3.2);
      box(ctx, x - 14, 290, 28, 8, 4, C.hot, 2.4);
    }
  }
  function drawLampLight(ctx) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const x of [330, 760, 1560, 1960, 2600, 3380]) {
      const g = ctx.createLinearGradient(0, 296, 0, 800); g.addColorStop(0, 'rgba(255,225,160,.11)'); g.addColorStop(1, 'rgba(255,225,160,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - 16, 296); ctx.lineTo(x + 16, 296); ctx.lineTo(x + 190, 800); ctx.lineTo(x - 190, 800); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  /* ---------- feedback pipes ---------- */
  const PIPE_RED = [[1034, 372], [1034, 232], [552, 232], [552, 528]];
  const PIPE_PUR = [[3288, 318], [3288, 232], [2222, 232], [2222, 292]];
  function alongPath(pts, u) {
    let tot = 0; const ls = [];
    for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); ls.push(l); tot += l; }
    let d = u * tot;
    for (let i = 0; i < ls.length; i++) { if (d <= ls[i] || i === ls.length - 1) { const p = clamp(d / ls[i]); return [lerp(pts[i][0], pts[i + 1][0], p), lerp(pts[i][1], pts[i + 1][1], p)]; } d -= ls[i]; }
    return pts[pts.length - 1];
  }
  function drawPipe(ctx, t, pts, col, colD, speed, act) {
    tube(ctx, pts, 12, '#33486f'); line(ctx, pts, 4, colD);
    for (const p of pts.slice(1, -1)) circ(ctx, p[0], p[1], 11, '#42587f', 3.5);
    const n = 5;
    for (let k = 0; k < n; k++) {
      const u = frac(t * speed + k / n), [x, y] = alongPath(pts, u);
      const a = Math.sin(u * Math.PI) * act;
      if (a < .02) continue;
      glow(ctx, x, y, 34, col, .8 * a); circ(ctx, x, y, 5.5, '#fff', 0); ctx.globalAlpha = 1;
    }
  }
  function sign(ctx, x, y, w, str, col, colD) {
    line(ctx, [[x + 26, 214], [x + 26, y]], 3, INK); line(ctx, [[x + w - 26, 214], [x + w - 26, y]], 3, INK);
    box(ctx, x, y, w, 46, 9, colD, 4); box(ctx, x + 5, y + 5, w - 10, 36, 6, col, 0);
    text(ctx, str, x + w / 2, y + 24, 30, '#fff', { weight: 800 });
  }

  /* ---------- station: intake (benchmark description + fixed guidelines) ---------- */
  function drawIntake(ctx, t, o) {
    box(ctx, 108, 316, 250, 214, 10, '#213663', 4);
    text(ctx, 'BENCHMARK DESCRIPTION', 233, 338, 19, '#a9c1ee', { weight: 700 });
    ctx.save(); ctx.translate(180, 432); ctx.rotate(-.05);
    box(ctx, -52, -68, 104, 136, 5, C.paper, 3);
    box(ctx, -40, -56, 80, 34, 3, '#cfe0fb', 0); play(ctx, 0, -39, 14, C.blueD);
    for (let i = 0; i < 6; i++) line(ctx, [[-40, -10 + i * 11], [40 - (i % 3) * 14, -10 + i * 11]], 3, '#a8b6d2');
    ctx.restore(); circ(ctx, 180, 362, 5, C.red, 2.4);
    for (const [k, col, lab] of [[0, C.blue, 'COLLECTION'], [1, C.green, 'ANNOTATION']]) {
      const y = 372 + k * 76;
      box(ctx, 250, y, 96, 62, 6, '#fff', 3);
      box(ctx, 250, y, 96, 16, 0, col, 0); rr(ctx, 250, y, 96, 62, 6); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
      text(ctx, lab, 298, y + 9, 12, '#fff', { weight: 700, min: 3.5 });
      for (let i = 0; i < 3; i++) { check(ctx, 262, y + 27 + i * 11, 6, col === C.blue ? C.blueD : C.greenD); line(ctx, [[271, y + 27 + i * 11], [318 - i * 8, y + 27 + i * 11]], 2.2, '#a8b6d2'); }
      lock(ctx, 334, y + 50, .82);
    }
    text(ctx, 'FIXED GUIDELINES', 298, 518, 13, '#8fa6d3', { weight: 600, min: 3.5 });
    robot(ctx, 170, 800, { team: 'blue', dir: 1, s: .96, idle: t * 2, tool: 'scroll', armF: 1.9 + Math.sin(t * 1.6) * .12, blink: frac(t / 3.3) < .05 });
    robot(ctx, 268, 800, { team: 'green', dir: -1, s: .96, idle: t * 2 + 2, tool: 'scroll', armF: 1.85 + Math.sin(t * 1.4 + 1) * .12, blink: frac(t / 4.1 + .5) < .05 });
    // pneumatic tubes carrying the guidelines into the hall
    tube(ctx, [[358, 402], [404, 402], [404, 560], [452, 560]], 7, '#3a5080');
  }

  /* ---------- station: query console ---------- */
  function queryState(t, o) {
    const per = 6, i = o.query != null ? o.query : Math.floor(t / per);
    const ph = o.query != null ? (o.queryPh != null ? o.queryPh : 1) : frac(t / per);
    const q = QUERIES[((i >> 1) % QUERIES.length + QUERIES.length) % QUERIES.length];
    const evolved = o.evolved != null ? o.evolved : (i & 1) === 1;
    return { bench: q[0], str: evolved ? q[2] : q[1], evolved, ph, i };
  }
  function drawConsole(ctx, t, o) {
    const qs = queryState(t, o);
    // desk + monitor
    box(ctx, 452, 716, 216, 84, 8, '#31466f', 4); box(ctx, 452, 702, 226, 20, 6, '#445b8a', 4);
    box(ctx, 540, 676, 40, 28, 3, '#31466f', 3.5);
    box(ctx, 446, 528, 228, 152, 12, '#0b1630', 4.5);
    box(ctx, 456, 538, 208, 132, 7, '#0f2247', 0);
    // search bar
    box(ctx, 464, 546, 192, 26, 13, '#fff', 2.4);
    box(ctx, 470, 551, 23, 16, 5, C.red, 0); play(ctx, 481.5, 559, 7, '#fff');
    const nch = Math.round(qs.str.length * clamp(qs.ph / .34));
    const shown = qs.str.slice(0, nch), maxc = 23;
    const vis = shown.length > maxc ? shown.slice(shown.length - maxc) : shown;
    text(ctx, vis + (frac(t * 2) < .5 && qs.ph < .4 ? '|' : ''), 498, 560, 10.5, INK, { mono: true, align: 'left', weight: 600, min: 3.2 });
    // results grid
    for (let k = 0; k < 6; k++) {
      const p = eBack(seg(qs.ph, .38 + k * .035, .5 + k * .035));
      if (p <= 0) continue;
      const gx = 493 + (k % 3) * 67, gy = 601 + Math.floor(k / 3) * 44;
      tile(ctx, gx, gy, 58 * p, 36 * p, { id: qs.i * 6 + k + 100, lw: 2, state: 'ok' });
    }
    text(ctx, qs.evolved ? 'REFINED QUERY' : 'SEARCH QUERY', 560, 662, 10, qs.evolved ? '#7ef0c4' : '#8fb4f5', { mono: true, weight: 700, min: 3.2 });
    // keyboard + robot
    box(ctx, 470, 692, 96, 10, 3, '#93a6c6', 2.6);
    const typing = qs.ph < .36;
    robot(ctx, 396, 800, { team: 'blue', dir: 1, s: 1, idle: t * 2.2, armF: typing ? 1.25 + Math.sin(t * 22) * .16 : 1.05, armB: typing ? 1.1 + Math.sin(t * 22 + 2) * .16 : .25, blink: frac(t / 3.9 + .2) < .05, nod: typing ? Math.sin(t * 11) * .6 : 0 });
    // output slot to the belt
    box(ctx, 660, 688, 26, 40, 4, '#0b1630', 3.5);
  }

  /* ---------- collection belt + tiles + inspectors ---------- */
  const LEN1 = Math.hypot(L.P1.x - L.P0.x, L.P1.y - L.P0.y), LEN2 = L.P2.x - L.P1.x, ANG1 = Math.atan2(L.P1.y - L.P0.y, L.P1.x - L.P0.x);
  function beltPos(d) {
    if (d <= LEN1) { const p = d / LEN1; return [lerp(L.P0.x, L.P1.x, p), lerp(L.P0.y, L.P1.y, p), ANG1]; }
    return [L.P1.x + (d - LEN1), L.P1.y, 0];
  }
  const D_EDIT = LEN1 + 52, D_VER = LEN1 + 128, D_END = LEN1 + LEN2;
  function tileFate(n) { return hash(n * 5.31 + 2.2) > .36; }       // accepted?
  function drawBeltBody(ctx, t, pts, th) {
    line(ctx, pts, th + 7, INK, 'butt'); line(ctx, pts, th, '#3a4f7e', 'butt');
    ctx.save(); ctx.setLineDash([10, 16]); ctx.lineDashOffset = -t * TB; line(ctx, pts, th * .34, '#5b74a8', 'butt'); ctx.restore();
    for (const p of [pts[0], pts[pts.length - 1]]) { circ(ctx, p[0], p[1], th * .78, '#93a6c6', 3.5); const a = t * 6; line(ctx, [[p[0] - Math.cos(a) * th * .5, p[1] - Math.sin(a) * th * .5], [p[0] + Math.cos(a) * th * .5, p[1] + Math.sin(a) * th * .5]], 3, INK); }
  }
  function drawCollectBack(ctx, t, o) {
    // scrap bin + rejected tiles falling
    const n1 = Math.floor(t / TDT);
    for (let n = n1 - 7; n <= n1; n++) {
      if (tileFate(n)) continue;
      const age = t - n * TDT, dv = age * TB;
      if (dv < D_VER + 14) continue;
      const f = (dv - D_VER - 14) / TB, [bx, by] = beltPos(D_VER + 14);
      const yy = by - 10 + 360 * f * f * 1.6, a = clamp(1 - (yy - 700) / 70);
      if (a <= 0) continue;
      tile(ctx, bx - 6 - f * 26, Math.min(yy, 768), 54, 38, { id: n, state: 'bad', rot: f * 5.2, alpha: a });
    }
    box(ctx, 934, 738, 124, 62, 8, '#3a2b3f', 4); box(ctx, 926, 730, 140, 14, 5, '#5a4460', 3.5);
    text(ctx, 'REJECT', 996, 772, 16, '#ff9d98', { weight: 700 });
    // catwalk hangers + platform
    line(ctx, [[L.cat.x0 + 8, 214], [L.cat.x0 + 8, L.cat.y]], 4, INK); line(ctx, [[L.cat.x1 - 8, 214], [L.cat.x1 - 8, L.cat.y]], 4, INK);
    // inspectors behind the belt
    const dPh = frac((t - D_EDIT / TB) / TDT), vPh = frac((t - D_VER / TB) / TDT);
    const nV = Math.floor((t - D_VER / TB) / TDT + .5), okV = tileFate(nV);
    const snip = Math.sin(clamp(1 - Math.abs(dPh - .0) * 6, 0, 1) * Math.PI);
    robot(ctx, 912, L.cat.y, { team: 'blue', dir: 1, s: .9, idle: t * 2.4, tool: 'scissors', toolData: 1 - snip, armF: 2.35 - snip * .5, blink: frac(t / 3.1) < .05 });
    const vv = frac((t - D_VER / TB) / TDT + .5);            // 0.5 when a tile is under the verifier
    const pop = eBack(seg(vv, .28, .5)) * (1 - seg(vv, .86, 1));
    robot(ctx, 1004, L.cat.y, { team: 'blue', dir: -1, s: .9, idle: t * 2.1 + 1, tool: 'paddle', toolData: okV, toolPop: Math.max(.05, pop), armF: 2.5 + Math.sin(vv * TAU) * .12, blink: frac(t / 2.7 + .4) < .05 });
  }
  function drawCollectFront(ctx, t, o) {
    box(ctx, L.cat.x0, L.cat.y - 2, L.cat.x1 - L.cat.x0, 12, 4, '#445b8a', 3.5);
    // struts
    line(ctx, [[760, 800], [760, 594]], 6, INK); line(ctx, [[760, 800], [760, 594]], 2.5, '#5b74a8');
    line(ctx, [[872, 800], [872, 452]], 6, INK); line(ctx, [[872, 800], [872, 452]], 2.5, '#5b74a8');
    drawBeltBody(ctx, t, [[L.P0.x, L.P0.y], [L.P1.x, L.P1.y], [L.P2.x, L.P2.y]], 15);
    // tiles
    const n1 = Math.floor(t / TDT);
    for (let n = n1 - 7; n <= n1; n++) {
      const age = t - n * TDT, d = age * TB, ok = tileFate(n);
      if (d < 0) continue;
      const trimmed = d > D_EDIT, w = trimmed ? 46 : 54, st = d > D_VER ? (ok ? 'ok' : 'bad') : (trimmed ? 'ok' : 'raw');
      if (d <= D_END) {
        if (!ok && d > D_VER + 14) continue;
        const [bx, by, ang] = beltPos(d);
        const grow = eBack(seg(d, 0, 40));
        if (ang) { box(ctx, bx - 20, by - 9, 40, 9, 3, '#93a6c6', 2.6); line(ctx, [[bx - 20, by - 1], [bx - 26, by + 7]], 4, INK); }
        tile(ctx, bx, by - 27 - (ang ? 2 : 0), w * grow, 38 * grow, { id: n, state: st });
        if (d > D_EDIT - 6 && d < D_EDIT + 26) { const f = (d - D_EDIT + 6) / 32; ctx.globalAlpha = 1 - f; tile(ctx, bx - 34 - f * 10, by - 27 + f * f * 60, 9, 38, { id: n, state: 'raw', noplay: true, rot: -f * 1.4 }); ctx.globalAlpha = 1; }
        if (d > D_VER && d < D_VER + 60) { const p = eBack(seg(d, D_VER, D_VER + 18)); circ(ctx, bx + 18, by - 50, 10 * p, ok ? '#39d98a' : '#ff6b66', 2.4); if (p > .5) { if (ok) check(ctx, bx + 18, by - 50, 10, '#fff'); else cross(ctx, bx + 18, by - 50, 10, '#fff'); } }
      } else if (ok) {                             // fly into the hopper
        const f = (d - D_END) / TB / .75; if (f > 1) continue;
        const x = L.P2.x + f * 112, y = L.P2.y - 27 - Math.sin(f * Math.PI) * 44 + f * 58;
        tile(ctx, x, y, w, 38, { id: n, state: 'ok', rot: f * 2.2, heat: f * .8, alpha: 1 - seg(f, .82, 1) });
      }
    }
  }

  /* ---------- furnace ---------- */
  function flame(ctx, x, y, w, h, t, seed, cols, lw = 3) {
    const k = .78 + .16 * Math.sin(t * 7.3 + seed * 5.1) + .1 * Math.sin(t * 12.7 + seed * 2.3);
    const sway = Math.sin(t * 4.1 + seed * 3.7) * w * .2;
    for (let i = 0; i < cols.length; i++) {
      const f = 1 - i * .26, hh = h * k * f, ww = w * f * .5;
      ctx.beginPath(); ctx.moveTo(x - ww, y);
      ctx.bezierCurveTo(x - ww * 1.2, y - hh * .45, x - ww * .3 + sway * .5, y - hh * .68, x + sway, y - hh);
      ctx.bezierCurveTo(x + ww * .5 + sway * .5, y - hh * .6, x + ww * 1.2, y - hh * .4, x + ww, y);
      ctx.closePath(); ctx.fillStyle = cols[i]; ctx.fill();
      if (i === 0 && lw) { ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.stroke(); }
    }
  }
  const FL = [C.orgD, C.org, C.yel, C.hot];
  function drawFurnace(ctx, t, o) {
    const fx = L.FX;
    // flames out of the hopper (behind its front wall)
    for (let i = 0; i < 7; i++) flame(ctx, fx - 96 + i * 32, 486, 62, 150 + 40 * hash(i + 3), t, i * 1.31, FL);
    // duct to the main chimney
    tube(ctx, [[fx + 118, 520], [fx + 118, 212]], 34, '#55698f');
    // hopper
    poly(ctx, [[fx - 128, 452], [fx + 128, 452], [fx + 96, 506], [fx - 96, 506]], vgrad(ctx, 452, 506, [[0, '#c9d4e8'], [1, '#8195b8']]), 4);
    box(ctx, fx - 136, 444, 272, 16, 6, '#e3e9f5', 4);
    // body
    rr(ctx, fx - 118, 500, 236, 300, 26);
    ctx.fillStyle = vgrad(ctx, 500, 800, [[0, '#5a6d95'], [.5, '#3d4e75'], [1, '#2a3757']]); ctx.fill(); ctx.lineWidth = 4.5; ctx.strokeStyle = INK; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.10)'; ctx.fillRect(fx - 104, 512, 16, 270);
    for (const yb of [540, 742]) { box(ctx, fx - 124, yb, 248, 18, 6, '#6c80aa', 3.5); for (let i = 0; i < 9; i++) circ(ctx, fx - 108 + i * 27, yb + 9, 3, '#c9d4e8', 0); }
    // window
    const wx = fx - 62, wy = 572, ww = 124, wh = 150;
    ctx.save(); ctx.beginPath(); ctx.moveTo(wx, wy + wh); ctx.lineTo(wx, wy + 56); ctx.arc(fx, wy + 62, 62, Math.PI, 0); ctx.lineTo(wx + ww, wy + wh); ctx.closePath();
    const g = ctx.createRadialGradient(fx, wy + 110, 8, fx, wy + 90, 110); g.addColorStop(0, '#fff6cf'); g.addColorStop(.35, '#ffc23a'); g.addColorStop(.75, '#ff6a1f'); g.addColorStop(1, '#b3200f');
    ctx.fillStyle = g; ctx.fill(); ctx.save(); ctx.clip();
    for (let i = 0; i < 5; i++) flame(ctx, fx - 48 + i * 24, wy + wh + 4, 44, 110 + 30 * hash(i + 9), t * 1.2, i * 2.17 + 4, [C.org, C.yel, C.hot], 0);
    ctx.restore(); ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke(); ctx.restore();
    for (let i = 1; i < 4; i++) line(ctx, [[wx + i * ww / 4, wy + 16 + (i === 2 ? -12 : 4)], [wx + i * ww / 4, wy + wh]], 5, INK, 'butt');
    box(ctx, wx - 10, wy + wh - 4, ww + 20, 14, 5, '#6c80aa', 3.5);
    // gauge
    circ(ctx, fx - 82, 532, 0, null, 0);
    circ(ctx, fx + 84, 600, 17, '#f4f7fd', 3.5); const na = -2.2 + 1.5 * (.6 + .4 * Math.sin(t * 1.7)) ; line(ctx, [[fx + 84, 600], [fx + 84 + Math.cos(na) * 12, 600 + Math.sin(na) * 12]], 3, C.red);
    // tap
    box(ctx, fx + 112, 622, 62, 26, 6, '#8195b8', 4); box(ctx, fx + 160, 616, 18, 40, 5, '#c9d4e8', 3.5);
  }
  function drawFurnaceGlow(ctx, t) {
    const fx = L.FX, fl = .82 + .18 * Math.sin(t * 9.1) * Math.sin(t * 3.3);
    glow(ctx, fx, 660, 330, 'rgba(255,150,40,.55)', .55 * fl);
    glow(ctx, fx, 430, 300, 'rgba(255,120,30,.6)', .5 * fl);
    // embers
    for (let k = 0; k < 34; k++) {
      const life = 2.2 + hash(k) * 2.4, ph = frac(t / life + hash(k * 3.1));
      const x = fx - 110 + hash(k * 7.7) * 220 + Math.sin(ph * 7 + k) * 22, y = 470 - ph * (240 + hash(k * 2.3) * 160);
      const a = (1 - ph) * .9; ctx.globalAlpha = a; ctx.fillStyle = k % 3 ? '#ffc04a' : '#fff3c4';
      const r = 1.6 + hash(k * 5.5) * 2.4; ctx.fillRect(x - r / 2, y - r / 2, r, r);
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- crane + crucible ---------- */
  function craneState(t) {
    const p = frac(t / CRANE_T);
    const fill = p < .36 ? seg(p, .03, .34) : (p < .54 ? 1 : 1 - seg(p, .56, .8));
    const lift = p < .36 ? 0 : p < .44 ? eIO(seg(p, .36, .44)) : p < .94 ? 1 : 1 - eIO(seg(p, .94, 1));
    const trav = p < .44 ? 0 : p < .54 ? eIO(seg(p, .44, .54)) : p < .86 ? 1 : 1 - eIO(seg(p, .86, .94));
    const tilt = p < .54 ? 0 : p < .6 ? eIO(seg(p, .54, .6)) : p < .8 ? 1 : 1 - eIO(seg(p, .8, .86));
    return { p, fill, x: lerp(L.HX, L.PX, trav), y: lerp(704, 424, lift), tilt: tilt * 1.15, stream: p > .03 && p < .345, pour: seg(p, .575, .6) * (1 - seg(p, .79, .815)) };
  }
  function drawCrane(ctx, t, o) {
    const cs = craneState(t);
    // rail
    box(ctx, 1330, 250, 520, 16, 4, '#55698f', 4);
    for (let x = 1350; x < 1850; x += 96) line(ctx, [[x, 214], [x, 250]], 5, INK, 'butt');
    box(ctx, cs.x - 38, 244, 76, 30, 7, C.hat, 4); circ(ctx, cs.x - 22, 262, 8, '#31466f', 3); circ(ctx, cs.x + 22, 262, 8, '#31466f', 3);
    const cy = cs.y + 46;                         // trunnion centre
    line(ctx, [[cs.x - 16, 274], [cs.x - 70, cy]], 3.5, INK); line(ctx, [[cs.x + 16, 274], [cs.x + 70, cy]], 3.5, INK);
    // tap stream (filling)
    if (cs.stream) {
      const sx = L.FX + 169, top = 656, bot = cs.y + 16, wob = Math.sin(t * 13) * 2;
      glow(ctx, sx, (top + bot) / 2, 90, 'rgba(255,160,40,.9)', .6);
      poly(ctx, [[sx - 9, top], [sx + 9, top], [sx + 7 + wob, bot], [sx - 7 + wob, bot]], C.org, 3);
      poly(ctx, [[sx - 4, top], [sx + 4, top], [sx + 3 + wob, bot], [sx - 3 + wob, bot]], C.hot, 0);
      for (let k = 0; k < 3; k++) { const ph = frac(t * 1.6 + k / 3); tile(ctx, sx + wob * ph, lerp(top, bot, ph), 20, 14, { id: k + Math.floor(t * 1.6 + k / 3) * 3, lw: 1.6, rot: ph * 6, heat: .5 }); }
    }
    // stand at home
    box(ctx, L.HX - 62, 790, 124, 12, 4, '#31466f', 3.5);
    ctx.save(); ctx.translate(cs.x, cy); ctx.rotate(cs.tilt);
    // heap of collected videos
    const nT = Math.round(cs.fill * 13);
    for (let k = 0; k < nT; k++) {
      const row = k < 5 ? 0 : k < 9 ? 1 : k < 12 ? 2 : 3, idx = k < 5 ? k : k < 9 ? k - 5 : k < 12 ? k - 9 : 0, cnt = [5, 4, 3, 1][row];
      const tx = (idx - (cnt - 1) / 2) * 26 + (hash(k) - .5) * 6, ty = -56 - row * 19 + (hash(k * 2.2) - .5) * 5;
      tile(ctx, tx, ty, 34, 24, { id: k + 40, lw: 2, rot: (hash(k * 3.1) - .5) * .7 });
    }
    // tub
    poly(ctx, [[-66, -46], [66, -46], [50, 40], [-50, 40]], vgrad(ctx, -46, 40, [[0, '#ffffff'], [.6, '#dfe7f5'], [1, '#ffcf8a']]), 4.5);
    box(ctx, -74, -54, 148, 16, 7, '#f4f7fd', 4);
    box(ctx, -84, -8, 20, 16, 5, '#8195b8', 3.5); box(ctx, 64, -8, 20, 16, 5, '#8195b8', 3.5);
    text(ctx, 'COLLECTED', 0, -14, 15, '#51648b', { weight: 700 }); text(ctx, 'VIDEOS', 0, 3, 15, '#51648b', { weight: 700 });
    ctx.restore();
    glow(ctx, cs.x, cy + 30, 120, 'rgba(255,150,40,.8)', .28 + .3 * cs.fill);
    // pour stream
    if (cs.pour > .01) {
      const lx = cs.x + Math.cos(cs.tilt) * 70 - Math.sin(cs.tilt) * -50, ly = cy + Math.sin(cs.tilt) * 70 + Math.cos(cs.tilt) * -50;
      const ex = 1812, ey = 574, pts = [], pts2 = [];
      for (let i = 0; i <= 14; i++) { const u = i / 14, x = lerp(lx, ex, u), y = lerp(ly, ey, u * u * .86 + u * .14) - Math.sin(u * Math.PI) * 10; const wd = (21 - u * 8 + Math.sin(u * 9 - t * 14) * 1.6) * cs.pour; pts.push([x - wd * .3, y - wd]); pts2.unshift([x + wd * .3, y + wd]); }
      glow(ctx, (lx + ex) / 2, (ly + ey) / 2, 210, 'rgba(255,160,40,.9)', .7 * cs.pour);
      glow(ctx, ex, ey, 150, 'rgba(255,200,90,.95)', (.55 + .2 * Math.sin(t * 17)) * cs.pour);
      poly(ctx, pts.concat(pts2), C.org, 3);
      const c1 = [], c2 = [];
      for (let i = 0; i <= 14; i++) { const u = i / 14, x = lerp(lx, ex, u), y = lerp(ly, ey, u * u * .86 + u * .14) - Math.sin(u * Math.PI) * 10; const wd = (9 - u * 3.5) * cs.pour; c1.push([x, y - wd]); c2.unshift([x, y + wd]); }
      poly(ctx, c1.concat(c2), C.hot, 0);
      for (let k = 0; k < 11; k++) {
        const ph = frac(t * 1.5 + k / 11), x = lerp(lx, ex, ph), y = lerp(ly, ey, ph * ph * .86 + ph * .14) - Math.sin(ph * Math.PI) * 10;
        tile(ctx, x + (hash(k * 4.1) - .5) * 10, y - 8 + (hash(k * 6.3) - .5) * 12, 34, 23, { id: k + Math.floor(t * 1.5 + k / 11) * 11 + 300, lw: 2, rot: ph * 7 + k, heat: .35, alpha: cs.pour });
      }
      // sparks bursting from where the stream lands, and a few shed along it
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 34; k++) {
        const ph = frac(t * (1.5 + hash(k * 2.9) * .9) + hash(k * 1.7)), ang = -Math.PI / 2 + (hash(k * 5.3) - .5) * 2.5, sp = 70 + hash(k * 9.1) * 150;
        const along = k % 4 === 0, u0 = hash(k * 3.7) * .8, ox = along ? lerp(lx, ex, u0) : ex, oy = along ? lerp(ly, ey, u0 * u0 * .86 + u0 * .14) : ey - 4;
        const x = ox + Math.cos(ang) * sp * ph * (along ? .5 : 1), y = oy + Math.sin(ang) * sp * ph * (along ? .4 : 1) + 190 * ph * ph, r = (1 - ph) * (2.2 + hash(k * 7.9) * 2.6);
        ctx.globalAlpha = (1 - ph) * cs.pour; ctx.fillStyle = k % 3 ? '#ffd24a' : '#fff6d0';
        ctx.beginPath(); ctx.arc(x, y, Math.max(.3, r), 0, TAU); ctx.fill();
      }
      ctx.restore(); ctx.globalAlpha = 1;
    }
  }

  /* ---------- annotation line ---------- */
  function clipX(k, t) { return L.line.first + LV * (t - k * LT); }
  function drawLineBack(ctx, t, o) {
    // receiver funnel
    poly(ctx, [[1752, 566], [1868, 566], [1846, 628], [1786, 628]], vgrad(ctx, 566, 628, [[0, '#c9d4e8'], [1, '#7f93b6']]), 4);
    box(ctx, 1744, 558, 132, 14, 6, '#e3e9f5', 4);
    // label dispensers (behind the belt)
    for (const [zx, lab] of [[L.za, 'QA'], [L.zb, 'EVIDENCE']]) {
      const dx = zx - 152;
      const bx2 = zx === L.za ? L.board.x + 34 : L.board.x + L.board.w - 34;
      line(ctx, [[dx + 42, 504], [dx + 42, 492], [bx2, 492], [bx2, L.board.y + L.board.h]], 3.5, '#2f9d7c');
      box(ctx, dx, 502, 84, 140, 8, '#2f7d68', 4); box(ctx, dx + 7, 510, 70, 28, 5, '#0b1630', 3);
      text(ctx, lab, dx + 42, 525, lab.length > 3 ? 12.5 : 17, '#7ef0c4', { mono: true, weight: 700 });
      const pp = frac(t / LT + (zx === L.za ? .2 : .7));
      box(ctx, dx + 20, 552 + pp * 16, 44, 20, 3, '#fff', 2.4); box(ctx, dx + 12, 548, 60, 9, 3, '#0b1630', 2.4);
    }
  }
  function policyStage(t, o) {
    if (o.stage != null) return o.stage;
    const u = frac(t / 36) * 36;
    return u < 10 ? seg(u, 9.2, 10) : u < 22 ? 1 + seg(u, 21.2, 22) : 2;
  }
  function drawBoard(ctx, t, o) {
    const b = L.board, st = policyStage(t, o), si = Math.min(2, Math.floor(st + 1e-6)), tr = st - si, P = POLICY[si];
    line(ctx, [[b.x + 30, 214], [b.x + 30, b.y]], 4, INK); line(ctx, [[b.x + b.w - 30, 214], [b.x + b.w - 30, b.y]], 4, INK);
    box(ctx, b.x, b.y, b.w, b.h, 12, '#15543f', 4.5);
    box(ctx, b.x + 8, b.y + 8, b.w - 16, b.h - 16, 7, '#f6fbf8', 0);
    box(ctx, b.x + 8, b.y + 8, b.w - 16, 34, 7, C.green, 0);
    text(ctx, 'ANNOTATION POLICY', b.x + 16, b.y + 26, 19, '#fff', { align: 'left', weight: 800 });
    const tagw = P.tag.length * 11 + 22;
    box(ctx, b.x + b.w - tagw - 14, b.y + 13, tagw, 24, 12, '#fff', 0);
    text(ctx, P.tag, b.x + b.w - tagw / 2 - 14, b.y + 26, 17, C.greenD, { mono: true, weight: 700 });
    const flash = tr > 0 ? 1 : 1 - seg(frac(t / 36) * 36 - (si === 1 ? 10 : si === 2 ? 22 : -99), 0, 2.5);
    P.lines.forEach((ln, i) => {
      const y = b.y + 58 + i * 16.5, isNew = i >= P.lines.length - P.hi && P.hi > 0;
      if (isNew) { ctx.fillStyle = `rgba(37,200,141,${.2 + .25 * (o.stage != null ? .6 : flash)})`; ctx.fillRect(b.x + 14, y - 8, b.w - 28, 16); }
      text(ctx, ln, b.x + 18, y, 10.8, isNew ? '#0b6b48' : '#33415f', { mono: true, align: 'left', weight: isNew ? 700 : 500, min: 3.4 });
    });
    if (si === 2) crown(ctx, b.x + b.w - tagw / 2 - 14, b.y - 9, 1.05);   // sits on the frame above the tag, clear of the title
    // policy generator on a hung platform, writing
    const px = b.x + b.w + 62;
    line(ctx, [[px - 44, 214], [px - 44, 506]], 4, INK); line(ctx, [[px + 44, 214], [px + 44, 506]], 4, INK);
    robot(ctx, px, 506, { team: 'green', dir: -1, s: .88, idle: t * 2, tool: 'pen', toolData: Math.sin(t * 9), armF: 1.75 + Math.sin(t * 9) * .16 + Math.sin(t * 1.3) * .2, blink: frac(t / 3.6 + .1) < .05 });
    box(ctx, px - 54, 504, 108, 11, 4, '#445b8a', 3.5);
  }
  function clipLabels(ctx, x, yTop, k, t) {
    // QA tag (zone a) and evidence (zone b)
    const ta = (L.za - L.line.first) / LV + k * LT + .36 * LT * .35, tb = (L.zb - L.line.first) / LV + k * LT + .36 * LT * .35;
    const pa = eBack(seg(t, ta, ta + .28)), pb = eBack(seg(t, tb, tb + .28));
    if (pb > 0) {
      if (hash(k * 1.9) > .45) {                       // temporal segment
        ctx.save(); ctx.translate(x, yTop + 46); ctx.scale(pb, pb);
        box(ctx, -42, -6, 84, 12, 5, '#0b1630', 2); const s0 = -30 + hash(k * 4.4) * 20, wd = 26 + hash(k * 6.1) * 22;
        box(ctx, s0, -4, wd, 8, 3.5, '#39d98a', 0); ctx.restore();
      } else {                                         // box grounding
        ctx.save(); ctx.translate(x - 8 + hash(k * 4.4) * 20, yTop + 30); ctx.scale(pb, pb);
        rr(ctx, -20, -15, 40, 30, 4); ctx.lineWidth = 3.4; ctx.strokeStyle = '#39ffa0'; ctx.stroke(); ctx.restore();
      }
    }
    if (pa > 0) {
      ctx.save(); ctx.translate(x - 22, yTop - 2); ctx.rotate(-.1); ctx.scale(pa, pa);
      line(ctx, [[0, 0], [0, -8]], 3, INK);
      box(ctx, -22, -42, 62, 36, 6, '#fff', 3);
      text(ctx, 'Q', -12, -31, 13, C.blueD, { weight: 800, min: 3 }); text(ctx, 'A', -12, -16, 13, C.greenD, { weight: 800, min: 3 });
      line(ctx, [[-2, -31], [31, -31]], 3, '#9fb0cc'); line(ctx, [[-2, -16], [24, -16]], 3, '#9fb0cc');
      ctx.restore();
    }
  }
  function drawLine(ctx, t, o) {
    const ln = L.line;
    for (let x = ln.x0 + 60; x < ln.x1; x += 190) { line(ctx, [[x, 656], [x, 800]], 7, INK, 'butt'); line(ctx, [[x, 656], [x, 800]], 3, '#5b74a8', 'butt'); }
    line(ctx, [[ln.x0, 652], [ln.x1, 652]], 31, INK, 'butt'); line(ctx, [[ln.x0, 652], [ln.x1, 652]], 24, '#3a4f7e', 'butt');
    ctx.save(); ctx.setLineDash([12, 18]); ctx.lineDashOffset = -t * LV; line(ctx, [[ln.x0, 644], [ln.x1, 644]], 5, '#5b74a8', 'butt'); ctx.restore();
    for (let x = ln.x0 + 12; x < ln.x1; x += 62) { circ(ctx, x, 656, 8, '#93a6c6', 2.6); const a = t * LV / 8 + x; line(ctx, [[x - Math.cos(a) * 5, 656 - Math.sin(a) * 5], [x + Math.cos(a) * 5, 656 + Math.sin(a) * 5]], 2, INK); }
    const k1 = Math.floor(t / LT);
    for (let k = k1 - 8; k <= k1; k++) {
      const age = t - k * LT, x = clipX(k, t);
      if (age < 0 || x > ln.x1 + 60) continue;
      const drop = eOut(seg(age, 0, .45)), y = 640 - 31 - (1 - drop) * 26 - Math.sin(seg(age, .45, .8) * Math.PI) * 5;
      ctx.save(); ctx.beginPath(); ctx.rect(ln.x0 - 80, 200, ln.x1 - ln.x0 + 88, 640); ctx.clip();
      tile(ctx, x, y, 100, 62, { id: k + 900, film: true, heat: 1 - seg(age, .2, 2.6), lw: 3.4 });
      clipLabels(ctx, x, y - 31, k, t);
      ctx.restore();
      if (age < 2.4) glow(ctx, x, y, 70, 'rgba(255,150,40,.9)', .35 * (1 - age / 2.4));
    }
  }
  function annotatorPose(t, zx, off) {
    // q = 0 when a clip centre passes zx
    const q = frac((t - (zx - L.line.first) / LV) / LT + off), T = LT;
    const xWork = zx + LV * q * T, back = zx - 112;
    let x, dir, moving = true, carrying = false, reach = 0;
    if (q < .36) { x = zx + LV * q * T - 30; dir = 1; carrying = q < .36 * .35; reach = Math.sin(seg(q, 0, .36) * Math.PI); }
    else if (q < .66) { const p = eIO(seg(q, .36, .66)); x = lerp(zx + LV * .36 * T - 30, back, p); dir = -1; }
    else if (q < .78) { x = back; dir = -1; moving = false; reach = Math.sin(seg(q, .66, .78) * Math.PI) * .8; }
    else { const p = eIO(seg(q, .78, 1)); x = lerp(back, zx - 30, p); dir = 1; carrying = true; }
    return { x, dir, moving, carrying, reach, q };
  }
  function drawAnnotators(ctx, t, o) {
    [[L.za, 0, 'label'], [L.zb, 0, 'bar']].forEach(([zx, off, tool], i) => {
      const p = annotatorPose(t, zx, off);
      robot(ctx, p.x, 800, { team: 'green', dir: p.dir, s: 1.02, walk: p.moving ? p.x / 7.2 : null, idle: t * 2, tool: p.carrying ? tool : null, armF: p.carrying ? 2.45 : (p.reach > 0 ? 1.2 + p.reach * 1.3 : undefined), blink: frac(t / 3.3 + i * .37) < .05 });
    });
  }

  /* ---------- trainer (target VideoLLM) + verifier ---------- */
  function drawTrainer(ctx, t, o) {
    const T = L.trainer, st = policyStage(t, o);
    // steam vent
    for (let k = 0; k < 4; k++) { const ph = frac(t / 2.6 + k / 4), a = Math.min(1, ph * 6) * (1 - ph) * .8; puff(ctx, T.x + T.w - 46 + Math.sin(ph * 5 + k) * 8, T.y - 10 - ph * 110, 9 + ph * 20, a, '#eaf0fb'); }
    box(ctx, T.x + T.w - 62, T.y - 14, 32, 22, 4, '#8195b8', 3.5);
    rr(ctx, T.x, T.y, T.w, T.h, 24); ctx.fillStyle = vgrad(ctx, T.y, T.y + T.h, [[0, '#4d7fd6'], [.55, '#3560b4'], [1, '#22417f']]); ctx.fill(); ctx.lineWidth = 4.5; ctx.strokeStyle = INK; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(T.x + 12, T.y + 16, 14, T.h - 40);
    // sign
    box(ctx, T.x + 42, T.y - 40, T.w - 110, 44, 9, '#0b1630', 4);
    text(ctx, 'TARGET VideoLLM', T.x + 42 + (T.w - 110) / 2, T.y - 17, 27, '#9fd0ff', { weight: 800 });
    // screen with a little network
    const sx = T.x + 36, sy = T.y + 42, sw = T.w - 72, sh = 150;
    box(ctx, sx, sy, sw, sh, 10, '#081226', 4);
    const layers = [3, 4, 4, 2], pos = [];
    layers.forEach((n, li) => { pos.push([]); for (let j = 0; j < n; j++) pos[li].push([sx + 44 + li * ((sw - 88) / 3), sy + 28 + (j + .5) * ((sh - 60) / n)]); });
    for (let li = 0; li < 3; li++) for (const a of pos[li]) for (const b of pos[li + 1]) {
      const act = .5 + .5 * Math.sin(t * 5 - li * 1.3 + a[1] * .05 + b[1] * .07);
      ctx.globalAlpha = .18 + .5 * act; line(ctx, [a, b], 1.8, '#5fb0ff');
    }
    ctx.globalAlpha = 1;
    pos.forEach((ly, li) => ly.forEach((p, j) => { const act = .5 + .5 * Math.sin(t * 5 - li * 1.3 + j); circ(ctx, p[0], p[1], 7.5, act > .5 ? '#9fe0ff' : '#3b7fd6', 2.4, '#06102a'); }));
    const prog = frac(t / LT);
    box(ctx, sx + 14, sy + sh - 24, sw - 28, 10, 5, '#11264d', 0); box(ctx, sx + 14, sy + sh - 24, (sw - 28) * prog, 10, 5, '#39d98a', 0);
    text(ctx, 'TRAIN', sx + 14, sy + 14, 11, '#7ef0c4', { mono: true, align: 'left', weight: 700, min: 3.4 });
    // intake slot + lights
    box(ctx, T.x - 8, 566, 26, 96, 6, '#081226', 4);
    for (let i = 0; i < 4; i++) circ(ctx, T.x + 60 + i * 30, T.y + 232, 7, frac(t * 1.5 + i * .25) < .5 ? '#39d98a' : '#15543f', 2.6);
    box(ctx, T.x + 190, T.y + 222, 104, 22, 6, '#081226', 3); text(ctx, 'LoRA r=8', T.x + 242, T.y + 234, 12, '#9fd0ff', { mono: true, weight: 700, min: 3.4 });
    for (let i = 0; i < 5; i++) line(ctx, [[T.x + 50, T.y + 280 + i * 15], [T.x + T.w - 50, T.y + 280 + i * 15]], 4, 'rgba(8,18,38,.45)');
    // responses tray
    box(ctx, T.x + T.w - 6, 640, 26, 40, 5, '#081226', 4);
    for (let k = 0; k < 3; k++) {
      const ph = frac(t / LT + k / 3), x = T.x + T.w + 18 + ph * 44, y = 652 - Math.sin(ph * Math.PI) * 26, a = Math.sin(ph * Math.PI);
      ctx.globalAlpha = a; box(ctx, x - 13, y - 10, 26, 18, 6, '#fff', 2.4); line(ctx, [[x - 6, y - 3], [x + 6, y - 3]], 2, '#93a6c6'); line(ctx, [[x - 6, y + 2], [x + 2, y + 2]], 2, '#93a6c6'); ctx.globalAlpha = 1;
    }
    // gauge S(P)
    const G = L.gauge;
    line(ctx, [[G.x + 24, 214], [G.x + 24, G.y]], 4, INK); line(ctx, [[G.x + G.w - 24, 214], [G.x + G.w - 24, G.y]], 4, INK);
    box(ctx, G.x, G.y, G.w, G.h, 12, '#2a2055', 4.5); box(ctx, G.x + 8, G.y + 8, G.w - 16, G.h - 16, 7, '#120d2e', 0);
    const gx = G.x + G.w / 2, gy = G.y + 98, R = 58;
    ctx.lineCap = 'butt';
    const arcs = [['#ff6b66', 0, .33], ['#ffd24a', .33, .66], ['#39d98a', .66, 1]];
    for (const [c, a0, a1] of arcs) { ctx.beginPath(); ctx.arc(gx, gy, R, Math.PI + a0 * Math.PI, Math.PI + a1 * Math.PI); ctx.lineWidth = 12; ctx.strokeStyle = c; ctx.stroke(); }
    const val = lerp(.34, .9, clamp(st / 2)) + Math.sin(t * 3.1) * .012, na = Math.PI + val * Math.PI;
    line(ctx, [[gx, gy], [gx + Math.cos(na) * (R - 8), gy + Math.sin(na) * (R - 8)]], 5, '#fff'); circ(ctx, gx, gy, 7, '#fff', 2.6);
    text(ctx, 'S(P)', gx, G.y + 26, 21, '#c9b8ff', { weight: 800 });
    text(ctx, 'VERIFIER SCORE', gx, G.y + G.h - 16, 12, '#8d7fd0', { weight: 600, min: 3.4 });
    // verifier robot
    robot(ctx, G.x + 62, 800, { team: 'green', dir: -1, s: 1.02, idle: t * 2.3, tool: 'clipboard', toolData: Math.floor(frac(t / LT) * 4), armF: 1.5 + Math.sin(t * 2) * .08, nod: Math.sin(t * 2.4) * .8, blink: frac(t / 2.9 + .6) < .05 });
    // validation rack
    box(ctx, 3410, 596, 112, 204, 6, '#31466f', 4);
    for (let i = 0; i < 3; i++) { line(ctx, [[3414, 660 + i * 62], [3518, 660 + i * 62]], 4, INK, 'butt'); tile(ctx, 3466, 632 + i * 62, 70, 44, { id: 700 + i, film: true, lw: 2.6 }); }
    text(ctx, 'VALIDATION', 3466, 582, 15, '#a9c1ee', { weight: 700 });
  }

  /* ---------- main ---------- */
  function draw(ctx, t, view, opts) {
    const o = opts || {};
    const W = view.w, H = view.h, s = view.s; PX = s;
    const vr = { x0: view.x - W / 2 / s, x1: view.x + W / 2 / s, y0: view.y - H / 2 / s, y1: view.y + H / 2 / s };
    ctx.save();
    ctx.translate(W / 2, H / 2); ctx.scale(s, s); ctx.translate(-view.x, -view.y);
    ctx.lineJoin = 'round';
    drawSky(ctx, t, vr);
    drawChimneys(ctx, t, vr);
    drawShell(ctx, t);
    drawLamps(ctx, t);
    drawPipe(ctx, t, PIPE_RED, 'rgba(255,90,90,1)', '#ff6b66', .22, o.loopA == null ? 1 : o.loopA);
    drawPipe(ctx, t, PIPE_PUR, 'rgba(160,120,255,1)', '#a98bff', .16, o.loopB == null ? 1 : o.loopB);
    sign(ctx, 566, 268, 232, 'VIDEO COLLECTOR', C.blue, C.blueD);
    sign(ctx, 2486, 268, 236, 'VIDEO ANNOTATOR', C.green, C.greenD);
    drawIntake(ctx, t, o);
    drawCollectBack(ctx, t, o);
    drawFurnace(ctx, t, o);
    drawCollectFront(ctx, t, o);
    drawCrane(ctx, t, o);
    drawLineBack(ctx, t, o);
    drawBoard(ctx, t, o);
    drawLine(ctx, t, o);
    drawTrainer(ctx, t, o);
    drawConsole(ctx, t, o);
    drawAnnotators(ctx, t, o);
    drawFurnaceGlow(ctx, t);
    drawLampLight(ctx);
    const la = o.labels || 0;
    if (la > 0.01) {
      nameTag(ctx, 220, 640, 'Guideline Generators', 'grey', la);
      nameTag(ctx, 396, 640, 'Query Generator', 'blue', la);
      nameTag(ctx, 900, 304, 'Video Editor', 'blue', la);
      nameTag(ctx, 1016, 268, 'Video Verifier', 'blue', la);
      if (!o.noFloorTags) nameTag(ctx, L.za - 30, 846, 'Annotation Generator', 'green', la);
      nameTag(ctx, L.board.x + L.board.w + 62, 354, 'Policy Generator', 'green', la);
      if (!o.noFloorTags) nameTag(ctx, L.gauge.x + 62, 846, 'Annotation Verifier', 'green', la);
    }
    if (o.spot) {
      const sp = o.spot, g = ctx.createRadialGradient(sp.x, sp.y, sp.r * .55, sp.x, sp.y, sp.r * 1.5);
      g.addColorStop(0, 'rgba(3,6,16,0)'); g.addColorStop(1, `rgba(3,6,16,${sp.a == null ? .62 : sp.a})`);
      ctx.fillStyle = g; ctx.fillRect(vr.x0, vr.y0, vr.x1 - vr.x0, vr.y1 - vr.y0);
    }
    ctx.restore();
  }

  window.Foundry = { draw, robot, L, QUERIES, POLICY, loadThumbs, craneState, policyStage, CRANE_T, LT, TDT };
})();
