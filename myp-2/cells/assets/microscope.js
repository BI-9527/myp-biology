/* =====================================================================
   Cell Hunters · virtual light microscope (2D canvas, real units in µm)
   createScope(host, { slide, onEvent }) → api
     api.setSlide(key) · setObj(4|10|40|100) · coarse(v) · fine(v) · light(v)
     api.stain() · api.measure(on) · api.state() · api.newSlide()
   Slides: onion (iodine) · cheek (methylene blue) · elodea · blood
   Field-of-view diameters with a 10× eyepiece (field number 18):
     4× → 4.5 mm · 10× → 1.8 mm · 40× → 0.45 mm · 100× (oil) → 0.18 mm
   ===================================================================== */
export const FOV = { 4: 4500, 10: 1800, 40: 450, 100: 180 };
export const SLIDES = {
  onion:  { name: 'Onion epidermis', stainName: 'iodine', kind: 'plant', note: 'Thin skin peeled from inside an onion bulb. Iodine stains the nuclei brown-yellow.' },
  cheek:  { name: 'Human cheek cells', stainName: 'methylene blue', kind: 'animal', note: 'Cells gently scraped from the inside of the cheek. Methylene blue stains the nuclei dark blue.' },
  elodea: { name: 'Elodea (pondweed) leaf', stainName: null, kind: 'plant', note: 'A whole leaf only two cells thick. Already green: no stain needed. Watch the chloroplasts move!' },
  blood:  { name: 'Human blood smear', stainName: null, kind: 'animal', note: 'A thin smear of blood, already stained. Most cells are red blood cells.' }
};

/* ---------- seeded random ---------- */
function rng(seed) { let s = seed % 2147483647; if (s <= 0) s += 2147483646; return () => (s = s * 16807 % 2147483647, (s - 1) / 2147483646); }
const mix = (a, b, t) => a + (b - a) * t;
function hex(h) { h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
function col(a, b, t, al = 1) { const A = hex(a), B = hex(b); return `rgba(${Math.round(mix(A[0], B[0], t))},${Math.round(mix(A[1], B[1], t))},${Math.round(mix(A[2], B[2], t))},${al})`; }

/* ---------- brick tissue: rows of cells that share walls (no gaps) ---------- */
function brick(R, W, H, rowH, len, slant, keep) {
  const cells = []; let y = 0;
  while (y < H) {
    const h = rowH[0] + R() * (rowH[1] - rowH[0]), y0 = y, y1 = Math.min(H, y + h);
    let xt = -R() * len[1], xb = xt + (R() - .5) * slant;
    while (Math.min(xt, xb) < W) {
      const L = len[0] + R() * (len[1] - len[0]), nt = xt + L, nb = nt + (R() - .5) * slant;
      const c = { poly: [[xt, y0], [nt, y0], [nb, y1], [xb, y1]], x0: Math.min(xt, xb), x1: Math.max(nt, nb), y0, y1, cx: (xt + nt + xb + nb) / 4, cy: (y0 + y1) / 2, L, h: y1 - y0 };
      if (!keep || keep(c)) cells.push(c);
      xt = nt; xb = nb;
    }
    y += h;
  }
  return cells;
}
function pathPoly(ctx, p) { ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]); ctx.closePath(); }

/* ---------- specimens ---------- */
function makeOnion() {
  const R = rng(4242), W = 5200, H = 3600;
  const cells = brick(R, W, H, [48, 70], [170, 330], 26);
  const nuclei = [];
  cells.forEach(c => {
    const f = .18 + R() * .64, nx = c.poly[0][0] + (c.poly[1][0] - c.poly[0][0]) * f, ny = c.cy + (R() - .5) * c.h * .35;
    c.nuc = { x: nx, y: ny, rx: 11 + R() * 4, ry: 8 + R() * 3, a: (R() - .5) * .5, nl: [[nx + (R() - .5) * 6, ny + (R() - .5) * 4, 1.6 + R()], [nx + (R() - .5) * 6, ny + (R() - .5) * 4, 1.2 + R() * .6]] };
    c.gran = []; for (let i = 0; i < 14; i++) c.gran.push([c.poly[0][0] + 6 + R() * (c.L - 12), c.y0 + 4 + R() * (c.h - 8), .6 + R() * 1.1]);
    nuclei.push(c.nuc);
  });
  const bubbles = []; for (let i = 0; i < 6; i++) bubbles.push([400 + R() * (W - 800), 300 + R() * (H - 600), 70 + R() * 200]);
  return {
    W, H, nuclei, focus: 62,
    draw(ctx, v, st, px) {
      ctx.fillStyle = col('#f3f1e8', '#f2dc93', st); ctx.fillRect(v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0);
      const vis = cells.filter(c => c.x1 > v.x0 && c.x0 < v.x1 && c.y1 > v.y0 && c.y0 < v.y1);
      const detail = px > .9;
      vis.forEach(c => { pathPoly(ctx, c.poly); ctx.fillStyle = col('#efece0', '#ecca78', st, .9); ctx.fill(); });
      // walls: double line (two neighbouring walls side by side)
      ctx.lineJoin = 'round';
      ctx.strokeStyle = col('#c2bca8', '#8a5a14', st, .95); ctx.lineWidth = Math.max(2.6, 1.3 / px);
      vis.forEach(c => { pathPoly(ctx, c.poly); ctx.stroke(); });
      if (detail) { ctx.strokeStyle = col('#ddd8c6', '#c08a2e', st, .8); ctx.lineWidth = 1.1; vis.forEach(c => { ctx.beginPath(); const p = c.poly; ctx.moveTo(p[0][0] + 3, p[0][1] + 3); ctx.lineTo(p[1][0] - 3, p[1][1] + 3); ctx.lineTo(p[2][0] - 3, p[2][1] - 3); ctx.lineTo(p[3][0] + 3, p[3][1] - 3); ctx.closePath(); ctx.stroke(); }); }
      if (detail) vis.forEach(c => c.gran.forEach(g => { ctx.fillStyle = col('#d9d3bf', '#b98430', st, .7); ctx.beginPath(); ctx.arc(g[0], g[1], g[2], 0, 6.283); ctx.fill(); }));
      vis.forEach(c => { const n = c.nuc; ctx.save(); ctx.translate(n.x, n.y); ctx.rotate(n.a); ctx.beginPath(); ctx.ellipse(0, 0, n.rx, n.ry, 0, 0, 6.283);
        ctx.fillStyle = col('#e4e0d1', '#a5661b', st, .95); ctx.fill(); ctx.lineWidth = Math.max(1.2, .8 / px); ctx.strokeStyle = col('#cfc9b4', '#5e3405', st); ctx.stroke(); ctx.restore();
        if (detail) n.nl.forEach(q => { ctx.fillStyle = col('#d3cdb8', '#4a2604', st); ctx.beginPath(); ctx.arc(q[0], q[1], q[2], 0, 6.283); ctx.fill(); }); });
      // air bubbles: a classic mistake to recognise
      bubbles.forEach(([x, y, r]) => { if (x + r < v.x0 || x - r > v.x1 || y + r < v.y0 || y - r > v.y1) return;
        ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fill();
        ctx.lineWidth = r * .09; ctx.strokeStyle = 'rgba(35,35,35,.85)'; ctx.stroke();
        ctx.beginPath(); ctx.arc(x - r * .3, y - r * .3, r * .18, 0, 6.283); ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fill(); });
    }
  };
}
function makeCheek() {
  const R = rng(777), W = 3200, H = 3200, cells = [], nuclei = [];
  for (let k = 0; k < 30; k++) {
    const gx = 300 + R() * (W - 600), gy = 300 + R() * (H - 600), n = 4 + Math.floor(R() * 16);
    for (let i = 0; i < n; i++) {
      const cx = gx + (R() - .5) * 260, cy = gy + (R() - .5) * 260, r = 26 + R() * 10, m = 10, poly = [];
      for (let j = 0; j < m; j++) { const a = j / m * 6.283 + R() * .3, rr = r * (.78 + R() * .38); poly.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * (.8 + R() * .3)]); }
      const nuc = { x: cx + (R() - .5) * 8, y: cy + (R() - .5) * 8, rx: 4 + R() * 1.4, ry: 3.4 + R() * 1.2, a: R() * 3 };
      const folds = []; for (let f = 0; f < 2; f++) { const a = R() * 6.283; folds.push([cx + Math.cos(a) * r * .3, cy + Math.sin(a) * r * .3, cx + Math.cos(a + 1) * r * .8, cy + Math.sin(a + 1) * r * .8, cx + Math.cos(a + .4) * r * .9, cy + Math.sin(a + .4) * r * .5]); }
      const bac = []; for (let b = 0; b < 10; b++) bac.push([cx + (R() - .5) * r * 1.4, cy + (R() - .5) * r * 1.4]);
      const gran = []; for (let b = 0; b < 16; b++) gran.push([cx + (R() - .5) * r * 1.2, cy + (R() - .5) * r * 1.2, .4 + R() * .7]);
      const c = { poly, cx, cy, r: r * 1.25, nuc, folds, bac, gran }; cells.push(c); nuclei.push(nuc);
    }
  }
  return {
    W, H, nuclei, focus: 61,
    draw(ctx, v, st, px) {
      ctx.fillStyle = col('#f6f6f2', '#eef3f8', st); ctx.fillRect(v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0);
      const vis = cells.filter(c => c.cx + c.r > v.x0 && c.cx - c.r < v.x1 && c.cy + c.r > v.y0 && c.cy - c.r < v.y1);
      const detail = px > 1.2;
      vis.forEach(c => { ctx.beginPath(); const p = c.poly; ctx.moveTo((p[0][0] + p[p.length - 1][0]) / 2, (p[0][1] + p[p.length - 1][1]) / 2);
        for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; ctx.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + q[0]) / 2, (p[i][1] + q[1]) / 2); }
        ctx.closePath(); ctx.fillStyle = col('#ebe8de', '#a9c8e6', st, .55); ctx.fill(); ctx.lineWidth = Math.max(.9, .9 / px); ctx.strokeStyle = col('#cdc8ba', '#4c7fb5', st, .9); ctx.stroke(); });
      if (detail) vis.forEach(c => { ctx.strokeStyle = col('#d8d3c5', '#6d9bc9', st, .7); ctx.lineWidth = .7; c.folds.forEach(f => { ctx.beginPath(); ctx.moveTo(f[0], f[1]); ctx.quadraticCurveTo(f[4], f[5], f[2], f[3]); ctx.stroke(); });
        c.gran.forEach(g => { ctx.fillStyle = col('#d5d0c1', '#7ea6cf', st, .7); ctx.beginPath(); ctx.arc(g[0], g[1], g[2], 0, 6.283); ctx.fill(); }); });
      vis.forEach(c => { const n = c.nuc; ctx.beginPath(); ctx.ellipse(n.x, n.y, n.rx, n.ry, n.a, 0, 6.283); ctx.fillStyle = col('#ddd9cc', '#1f3f8f', st, .95); ctx.fill(); });
      if (px > 2) vis.forEach(c => c.bac.forEach(b => { ctx.fillStyle = col('#d0cbbd', '#27458f', st, .85); ctx.beginPath(); ctx.arc(b[0], b[1], .55, 0, 6.283); ctx.fill(); }));
    }
  };
}
function makeElodea() {
  const R = rng(99), W = 3400, H = 1400, cx0 = W / 2, cy0 = H / 2;
  const inLeaf = c => { const dx = (c.cx - cx0) / (W * .48), dy = (c.cy - cy0) / (H * .46 * (1 - Math.pow(Math.abs(dx), 3) * .85)); return dx * dx + dy * dy < 1; };
  const cells = brick(R, W, H, [24, 32], [70, 115], 10, inLeaf), nuclei = [];
  cells.forEach(c => {
    c.ch = []; const n = 16 + Math.floor(R() * 8), per = 2 * (c.L + c.h), dir = R() < .5 ? 1 : -1, sp = (9 + R() * 6) * dir;
    for (let i = 0; i < n; i++) { if (i < n * .65) c.ch.push({ u: R() * per, sp, r: 2.5 + R() * .8, a: R() * 3, ring: 1 }); else c.ch.push({ x: c.poly[0][0] + 8 + R() * (c.L - 16), y: c.y0 + 7 + R() * (c.h - 14), r: 2.5 + R() * .8, a: R() * 3 }); }
    c.per = per; c.nuc = { x: c.poly[0][0] + c.L * (.3 + R() * .4), y: c.cy, rx: 6, ry: 5, a: 0 }; nuclei.push(c.nuc);
  });
  function perim(c, u) {
    const ins = 4, L = c.L - 2 * ins, h = c.h - 2 * ins, x0 = c.poly[0][0] + ins, y0 = c.y0 + ins; u = ((u % (2 * (L + h))) + 2 * (L + h)) % (2 * (L + h));
    if (u < L) return [x0 + u, y0]; u -= L; if (u < h) return [x0 + L, y0 + u]; u -= h; if (u < L) return [x0 + L - u, y0 + h]; u -= L; return [x0, y0 + h - u];
  }
  return {
    W, H, nuclei, focus: 63, animated: true,
    step(dt) { cells.forEach(c => c.ch.forEach(k => { if (k.ring) k.u += k.sp * dt; })); },
    draw(ctx, v, st, px) {
      ctx.fillStyle = '#f7f7f4'; ctx.fillRect(v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0);
      const vis = cells.filter(c => c.x1 > v.x0 && c.x0 < v.x1 && c.y1 > v.y0 && c.y0 < v.y1);
      vis.forEach(c => { pathPoly(ctx, c.poly); ctx.fillStyle = px > .8 ? 'rgba(214,232,190,.9)' : 'rgba(110,170,80,.85)'; ctx.fill(); });
      ctx.strokeStyle = 'rgba(120,150,80,.95)'; ctx.lineWidth = Math.max(1.6, 1.2 / px); vis.forEach(c => { pathPoly(ctx, c.poly); ctx.stroke(); });
      if (px > .8) {
        vis.forEach(c => { const n = c.nuc; ctx.beginPath(); ctx.ellipse(n.x, n.y, n.rx, n.ry, 0, 0, 6.283); ctx.fillStyle = 'rgba(190,200,170,.8)'; ctx.fill(); ctx.strokeStyle = 'rgba(150,160,130,.8)'; ctx.lineWidth = .6; ctx.stroke(); });
        vis.forEach(c => c.ch.forEach(k => { const [x, y] = k.ring ? perim(c, k.u) : [k.x, k.y];
          ctx.beginPath(); ctx.ellipse(x, y, k.r * 1.15, k.r * .85, k.a, 0, 6.283); ctx.fillStyle = '#3f9a38'; ctx.fill();
          if (px > 3) { ctx.strokeStyle = '#2a6e25'; ctx.lineWidth = .35; ctx.stroke(); ctx.fillStyle = 'rgba(30,90,30,.6)'; for (let g = 0; g < 4; g++) { ctx.beginPath(); ctx.arc(x + Math.cos(g * 1.6 + k.a) * k.r * .45, y + Math.sin(g * 1.6 + k.a) * k.r * .35, .38, 0, 6.283); ctx.fill(); } } }));
      }
    }
  };
}
function makeBlood() {
  const R = rng(31337), W = 1400, H = 1400, c0 = 700, rbc = [], wbc = [], plt = [], nuclei = [];
  for (let y = 10; y < H; y += 8.6) for (let x = 10; x < W; x += 8.6) {
    const px = x + (R() - .5) * 5, py = y + (R() - .5) * 5, d = Math.hypot(px - c0, py - c0) / 640;
    if (d > 1 || R() > .92 - d * .5) continue; rbc.push([px, py, 3.5 + R() * .45]);
  }
  for (let i = 0; i < 9; i++) { const a = R() * 6.283, d = 80 + R() * 480, x = c0 + Math.cos(a) * d, y = c0 + Math.sin(a) * d, lob = []; for (let j = 0; j < 3 + (R() < .5); j++) lob.push([x + (R() - .5) * 6, y + (R() - .5) * 6, 2.1 + R() * .7]); const w = { x, y, r: 6.2 + R() * 1.4, lob }; wbc.push(w); nuclei.push({ x, y, rx: 4, ry: 4 }); }
  for (let i = 0; i < 400; i++) { const a = R() * 6.283, d = R() * 600; plt.push([c0 + Math.cos(a) * d, c0 + Math.sin(a) * d, .8 + R() * .5]); }
  return {
    W, H, nuclei, focus: 62, wbc,
    draw(ctx, v, st, px) {
      ctx.fillStyle = '#f6eef1'; ctx.fillRect(v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0);
      const inV = (x, y, r) => x + r > v.x0 && x - r < v.x1 && y + r > v.y0 && y - r < v.y1;
      ctx.fillStyle = '#e19aa6'; ctx.beginPath(); rbc.forEach(([x, y, r]) => { if (inV(x, y, r)) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.283); } }); ctx.fill();
      if (px > .9) { ctx.fillStyle = 'rgba(248,216,221,.9)'; ctx.beginPath(); rbc.forEach(([x, y, r]) => { if (inV(x, y, r)) { ctx.moveTo(x + r * .42, y); ctx.arc(x, y, r * .42, 0, 6.283); } }); ctx.fill();
        ctx.strokeStyle = 'rgba(196,110,125,.8)'; ctx.lineWidth = .35; ctx.beginPath(); rbc.forEach(([x, y, r]) => { if (inV(x, y, r)) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.283); } }); ctx.stroke(); }
      wbc.forEach(w => { if (!inV(w.x, w.y, w.r)) return; ctx.beginPath(); ctx.arc(w.x, w.y, w.r, 0, 6.283); ctx.fillStyle = '#e6d3ee'; ctx.fill(); ctx.fillStyle = '#5b2a86'; w.lob.forEach(l => { ctx.beginPath(); ctx.arc(l[0], l[1], l[2], 0, 6.283); ctx.fill(); }); });
      ctx.fillStyle = '#8d5ba8'; plt.forEach(([x, y, r]) => { if (inV(x, y, r)) { ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill(); } });
    }
  };
}
const MAKERS = { onion: makeOnion, cheek: makeCheek, elodea: makeElodea, blood: makeBlood };
const cache = {};
function specimen(k) { return cache[k] || (cache[k] = MAKERS[k]()); }

/* ===================================================================== the scope */
export function createScope(host, o = {}) {
  host.classList.add('eyepiece');
  const cv = document.createElement('canvas'), off = document.createElement('canvas'); host.appendChild(cv);
  const ov = document.createElement('canvas'); ov.className = 'ret'; host.appendChild(ov);
  const ctx = cv.getContext('2d'), octx = off.getContext('2d'), vctx = ov.getContext('2d');
  const S = { slide: o.slide || 'onion', obj: 4, coarse: 20 + Math.random() * 15, fine: 0, light: 60, stain: 0, staining: false, cx: 0, cy: 0, measure: false, m: null, cracked: false, invert: false, pointer: true, coarseAtSwitch: null };
  let sp = specimen(S.slide), N = 600, dirty = true, visible = true, last = performance.now(), mAnim = 0;
  function centre() { S.cx = sp.W / 2 + (o.offset ? o.offset[0] : 0); S.cy = sp.H / 2 + (o.offset ? o.offset[1] : 0); }
  centre();
  const OFFS = { 4: 0, 10: .35, 40: .7, 100: 1.0 }, DOF = { 4: .32, 10: .55, 40: 1.35, 100: 2.4 };
  const focusErr = () => (S.coarse + S.fine) - (sp.focus + OFFS[S.obj]);
  const blur = () => Math.min(28, Math.abs(focusErr()) * DOF[S.obj] * 4);
  function resize() { const w = host.clientWidth || 500; N = Math.round(Math.min(900, w * Math.min(2, devicePixelRatio || 1))); [cv, off, ov].forEach(c => { c.width = c.height = N; }); dirty = true; }
  new ResizeObserver(resize).observe(host); resize();
  new IntersectionObserver(e => { visible = e[0].isIntersecting; }, { threshold: .01 }).observe(host);
  const emit = (type, extra) => o.onEvent && o.onEvent(Object.assign({ type }, api.state(), extra || {}));

  function render(t) {
    const px = N / FOV[S.obj];                  // pixels per µm
    const half = FOV[S.obj] / 2, v = { x0: S.cx - half, y0: S.cy - half, x1: S.cx + half, y1: S.cy + half };
    octx.setTransform(1, 0, 0, 1, 0, 0); octx.fillStyle = '#1a1a1a'; octx.fillRect(0, 0, N, N);
    octx.setTransform(px, 0, 0, px, -v.x0 * px, -v.y0 * px);
    // outside the slide's specimen area: plain glass
    octx.fillStyle = '#f7f7f4'; octx.fillRect(v.x0, v.y0, FOV[S.obj], FOV[S.obj]);
    octx.save(); octx.beginPath(); octx.rect(0, 0, sp.W, sp.H); octx.clip(); sp.draw(octx, v, S.stain, px, t); octx.restore();
    // to screen: focus blur, light and contrast
    const L = S.light / 100, b = blur();
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, N, N);
    const unst = (SLIDES[S.slide].stainName && S.stain < .5) ? 1 : 0;
    const bright = .25 + L * 1.05, contrast = 1 + (1 - L) * (unst ? 1.6 : .7);
    ctx.filter = `blur(${(b * N / 600).toFixed(2)}px) brightness(${bright.toFixed(2)}) contrast(${contrast.toFixed(2)})${L > .85 && unst ? ' saturate(.6)' : ''}`;
    ctx.save(); if (S.invert) { ctx.translate(N, N); ctx.scale(-1, -1); } ctx.drawImage(off, 0, 0); ctx.restore(); ctx.filter = 'none';
    // circular field + vignette
    const g = ctx.createRadialGradient(N / 2, N / 2, N * .36, N / 2, N / 2, N * .5);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.82, 'rgba(0,0,0,.25)'); g.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, N, N);
    if (S.light < 8) { ctx.fillStyle = `rgba(0,0,0,${1 - S.light / 8})`; ctx.fillRect(0, 0, N, N); }
    paintOverlay();
  }
  function paintOverlay() {
    vctx.clearRect(0, 0, N, N); const px = N / FOV[S.obj];
    if (S.pointer) { vctx.strokeStyle = 'rgba(0,0,0,.55)'; vctx.lineWidth = N / 300; vctx.beginPath(); vctx.moveTo(N / 2, N / 2); vctx.lineTo(N * .78, N * .3); vctx.stroke(); }
    if (S.cracked) { vctx.strokeStyle = 'rgba(255,255,255,.85)'; vctx.lineWidth = N / 260; vctx.beginPath(); [[.5, .5, .1, .2], [.5, .5, .9, .35], [.5, .5, .62, .95], [.5, .5, .2, .8], [.5, .5, .85, .78]].forEach(([a, b, c, d]) => { vctx.moveTo(a * N, b * N); vctx.lineTo((a + c) / 2 * N + N * .04, (b + d) / 2 * N - N * .03); vctx.lineTo(c * N, d * N); }); vctx.stroke(); }
    // scale bar
    const nice = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find(u => u * px > N * .14) || 1000;
    vctx.fillStyle = 'rgba(255,255,255,.9)'; vctx.fillRect(N * .5 - nice * px / 2, N * .9, nice * px, N * .012);
    vctx.font = `800 ${Math.round(N / 30)}px system-ui,sans-serif`; vctx.textAlign = 'center'; vctx.lineWidth = N / 150; vctx.strokeStyle = 'rgba(0,0,0,.8)';
    const txt = (nice >= 1000 ? nice / 1000 + ' mm' : nice + ' µm'); vctx.strokeText(txt, N / 2, N * .885); vctx.fillText(txt, N / 2, N * .885);
    if (S.m) { const [a, b] = S.m; vctx.strokeStyle = '#FFD200'; vctx.lineWidth = N / 160; vctx.beginPath(); vctx.moveTo(a[0], a[1]); vctx.lineTo(b[0], b[1]); vctx.stroke();
      [a, b].forEach(p => { vctx.beginPath(); vctx.arc(p[0], p[1], N / 120, 0, 6.283); vctx.fillStyle = '#FFD200'; vctx.fill(); });
      const um = Math.hypot(b[0] - a[0], b[1] - a[1]) / px; vctx.font = `900 ${Math.round(N / 22)}px system-ui,sans-serif`; vctx.strokeStyle = 'rgba(0,0,0,.85)'; vctx.fillStyle = '#FFD200';
      const t = Math.round(um) + ' µm'; vctx.strokeText(t, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - N / 40); vctx.fillText(t, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - N / 40); }
  }
  function loop(now) {
    requestAnimationFrame(loop); const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (!visible || document.hidden) return;
    if (S.staining) { S.stain = Math.min(1, S.stain + dt / 1.6); dirty = true; if (S.stain >= 1) { S.staining = false; emit('stained'); } }
    if (sp.animated) { sp.step(dt); if (FOV[S.obj] <= 1800) dirty = true; }
    if (dirty) { dirty = false; render(now / 1000); }
  }
  requestAnimationFrame(loop);

  /* drag = move the slide; in measure mode drag = measuring line */
  let drag = null;
  host.addEventListener('pointerdown', e => { const r = host.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * N, y = (e.clientY - r.top) / r.height * N;
    host.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, cx: S.cx, cy: S.cy, mx: x, my: y };
    if (S.measure) { S.m = [[x, y], [x, y]]; paintOverlay(); } });
  host.addEventListener('pointermove', e => { if (!drag) return; const r = host.getBoundingClientRect();
    if (S.measure) { S.m[1] = [(e.clientX - r.left) / r.width * N, (e.clientY - r.top) / r.height * N]; paintOverlay(); return; }
    const k = FOV[S.obj] / r.width * (S.invert ? -1 : 1); S.cx = Math.max(0, Math.min(sp.W, drag.cx - (e.clientX - drag.x) * k)); S.cy = Math.max(0, Math.min(sp.H, drag.cy - (e.clientY - drag.y) * k)); dirty = true; });
  host.addEventListener('pointerup', () => { if (!drag) return; drag = null; if (S.measure && S.m) { const px = N / FOV[S.obj]; const um = Math.hypot(S.m[1][0] - S.m[0][0], S.m[1][1] - S.m[0][1]) / px; emit('measure', { um }); } else emit('move'); });

  const api = {
    setSlide(k) { S.slide = k; sp = specimen(k); S.stain = SLIDES[k].stainName ? 0 : 1; S.staining = false; S.cracked = false; S.m = null; centre(); dirty = true; emit('slide'); },
    setObj(m) { if (S.obj === m) return; S.obj = m; S.coarseAtSwitch = S.coarse; S.m = null; dirty = true; emit('obj'); },
    coarse(v) { if (S.obj >= 40 && S.coarseAtSwitch != null && Math.abs(v - S.coarseAtSwitch) > 4 && !S.cracked) { S.cracked = true; emit('crack'); } S.coarse = v; dirty = true; emit('focus'); },
    fine(v) { S.fine = v; dirty = true; emit('focus'); },
    light(v) { S.light = v; dirty = true; emit('light'); },
    stain() { if (!SLIDES[S.slide].stainName || S.stain >= 1 || S.staining) return false; S.staining = true; return true; },
    measure(on) { S.measure = on; S.m = null; host.style.cursor = on ? 'crosshair' : 'grab'; paintOverlay(); },
    invert(on) { S.invert = on; dirty = true; },
    newSlide() { S.cracked = false; S.coarseAtSwitch = S.coarse; dirty = true; emit('slide'); },
    autofocus() { S.fine = 0; S.coarse = sp.focus + OFFS[S.obj]; dirty = true; emit('focus'); },
    move(x, y) { S.cx = x; S.cy = y; dirty = true; },
    state() {
      const r = FOV[S.obj] * .12; let near = Infinity, nn = null;
      sp.nuclei.forEach(n => { const d = Math.hypot(n.x - S.cx, n.y - S.cy); if (d < near) { near = d; nn = n; } });
      return { slide: S.slide, obj: S.obj, mag: S.obj * 10, fov: FOV[S.obj], blur: blur(), err: focusErr(), sharp: blur() < 1.6, stained: S.stain >= 1, light: S.light, cracked: S.cracked, nucleusCentred: near < Math.max(r, 12), coarse: S.coarse, fine: S.fine };
    },
    S, get specimen() { return sp; }
  };
  api.setSlide(S.slide);
  return api;
}
