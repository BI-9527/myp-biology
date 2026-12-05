/* =====================================================================
   Cell Hunters · realistic 3D cells (three.js r160)
   animalCell(o) / plantCell(o)  → { group, clip, plane, setCut(v), keys,
                                     glow(key,on), pickKey(hits), anchor(key), labels, update(dt,t) }
   closeup(key)                  → large detailed model of one organelle
   Every organelle mesh carries userData.org = key (see window.ORG).
   ===================================================================== */
import { THREE, label, reduce } from './scene3d.js';

const ORG = window.ORG;
let SEED = 7;
export const rnd = () => (SEED = (SEED * 16807) % 2147483647, (SEED - 1) / 2147483646);
const R = (a, b) => a + (b - a) * rnd();

/* ---------- materials, registered by organelle so a whole type can glow ---------- */
function mk(reg, key, color, o = {}) {
  const m = new THREE.MeshPhysicalMaterial({
    color, roughness: o.rough ?? .45, metalness: 0, clearcoat: o.clear ?? .5, clearcoatRoughness: .3,
    transparent: o.opacity != null && o.opacity < 1, opacity: o.opacity ?? 1,
    side: o.side || THREE.FrontSide, depthWrite: o.depthWrite ?? !(o.opacity < 1),
    clippingPlanes: reg.clip, clipShadows: true, map: o.map || null,
    emissive: new THREE.Color(o.emissive || '#000'), emissiveIntensity: o.ei || 0,
    sheen: o.sheen || 0, sheenColor: new THREE.Color(o.sheenColor || '#fff'), transmission: 0
  });
  m.userData.e0 = m.emissive.clone(); m.userData.ei0 = m.emissiveIntensity;
  (reg.mats[key] = reg.mats[key] || []).push(m); return m;
}
function inst(geo, m, mats) { const im = new THREE.InstancedMesh(geo, m, mats.length); mats.forEach((M, i) => im.setMatrixAt(i, M)); return im; }
const _o = new THREE.Object3D();
function T(pos, rot, scl) { _o.position.copy(pos); _o.rotation.set(0, 0, 0); if (rot) { if (rot.isQuaternion) _o.quaternion.copy(rot); else _o.rotation.copy(rot); } _o.scale.set(1, 1, 1); if (scl) _o.scale.copy(scl); _o.updateMatrix(); return _o.matrix.clone(); }
function tag(obj, key) { obj.traverse(n => { n.userData.org = key; }); return obj; }

/* irregular blob: icosphere displaced by smooth noise */
function blobGeo(r, amp = .08, detail = 5, seed = 1, sx = 1, sy = 1, sz = 1) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const n = Math.sin(v.x * 3.1 + seed) * Math.cos(v.y * 2.7 + seed * 1.3) + .6 * Math.sin(v.z * 4.3 + seed * .7 + v.x * 2) + .35 * Math.sin((v.x + v.y) * 6.1 + seed);
    const k = r * (1 + amp * n);
    p.setXYZ(i, v.x * k * sx, v.y * k * sy, v.z * k * sz);
  }
  g.computeVertexNormals(); return g;
}
/* superellipsoid: a box with soft rounded corners (plant cells) */
function boxyGeo(a, b, c, e = .28, seg = 64, wob = 0, seed = 3) {
  const g = new THREE.SphereGeometry(1, seg, seg / 2), p = g.attributes.position, v = new THREE.Vector3();
  const f = (x) => Math.sign(x) * Math.pow(Math.abs(x), e);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const w = 1 + wob * (Math.sin(v.x * 5 + seed) * Math.sin(v.y * 4 + seed * 2) + Math.sin(v.z * 6 + seed));
    p.setXYZ(i, f(v.x) * a * w, f(v.y) * b * w, f(v.z) * c * w);
  }
  g.computeVertexNormals(); return g;
}
function fib(n, i) { const y = 1 - (i + .5) / n * 2, r = Math.sqrt(1 - y * y), t = i * 2.39996; return new THREE.Vector3(Math.cos(t) * r, y, Math.sin(t) * r); }

/* cellulose texture for the wall */
function celluloseTex() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
  x.fillStyle = '#b9c98a'; x.fillRect(0, 0, 512, 512);
  for (let L = 0; L < 3; L++) {
    x.save(); x.translate(256, 256); x.rotate(L * Math.PI / 3 + .3); x.translate(-400, -400);
    for (let i = 0; i < 90; i++) { x.strokeStyle = `rgba(${90 + L * 20},${110 + L * 10},50,${.18 + rnd() * .2})`; x.lineWidth = 2 + rnd() * 3; x.beginPath(); const y = i * 9 + rnd() * 4; x.moveTo(0, y); x.bezierCurveTo(260, y + R(-8, 8), 540, y + R(-8, 8), 800, y + R(-6, 6)); x.stroke(); }
    x.restore();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/* ---------- organelle builders (all accept reg for materials + clipping) ---------- */
export function nucleus(reg, r = 1.9, o = {}) {
  const g = new THREE.Group();
  const env = new THREE.Mesh(blobGeo(r, .03, 5, 2), mk(reg, 'nucleus', '#8C6BBF', { opacity: .5, side: THREE.DoubleSide, rough: .3, clear: .8 }));
  env.renderOrder = 4; g.add(env);
  const inner = new THREE.Mesh(blobGeo(r * .955, .03, 4, 2), mk(reg, 'nucleus', '#B49AE0', { opacity: .22, side: THREE.DoubleSide }));
  inner.renderOrder = 3; g.add(inner);
  // nuclear pores: small rings sitting in the envelope
  const poreGeo = new THREE.TorusGeometry(r * .055, r * .018, 8, 16), pm = mk(reg, 'nucleus', '#4E2F86', { rough: .4 });
  const n = o.pores || 70;
  const pms = []; for (let i = 0; i < n; i++) { const d = fib(n, i); _o.position.copy(d).multiplyScalar(r); _o.lookAt(d.clone().multiplyScalar(r * 3)); _o.scale.set(1, 1, 1); _o.updateMatrix(); pms.push(_o.matrix.clone()); }
  g.add(inst(poreGeo, pm, pms));
  // nucleolus
  const nl = new THREE.Mesh(blobGeo(r * .32, .12, 3, 9), mk(reg, 'nucleus', '#3B1E6B', { rough: .6, clear: .2 }));
  nl.position.set(r * .25, r * .15, -r * .1); g.add(nl);
  // chromatin threads
  const cm = mk(reg, 'nucleus', '#9A6FD0', { rough: .5, clear: .2 });
  for (let k = 0; k < (o.threads || 9); k++) {
    const pts = []; let p = fib(9, k).multiplyScalar(r * .6);
    for (let j = 0; j < 9; j++) { pts.push(p.clone()); p.add(new THREE.Vector3(R(-1, 1), R(-1, 1), R(-1, 1)).multiplyScalar(r * .28)); if (p.length() > r * .82) p.setLength(r * .7); }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, r * .022, 5), cm));
  }
  return tag(g, 'nucleus');
}

const SPH16 = new THREE.SphereGeometry(1, 16, 10);
export function mitochondrion(reg, len = 1.3, rad = .38) {
  const g = new THREE.Group();
  const outer = new THREE.Mesh(new THREE.CapsuleGeometry(rad, len, 10, 24), mk(reg, 'mito', '#F28C4A', { opacity: .62, side: THREE.DoubleSide, clear: .9, rough: .25 }));
  outer.rotation.z = Math.PI / 2; outer.renderOrder = 3; g.add(outer);
  const im = mk(reg, 'mito', '#C9471E', { rough: .45 });
  const nF = Math.max(4, Math.round(len * 5));
  const fm = [];
  for (let i = 0; i < nF; i++) { const x = -len * .55 + i * (len * 1.1 / (nF - 1)), up = i % 2 ? 1 : -1; fm.push(T(new THREE.Vector3(x, up * rad * .3, 0), null, new THREE.Vector3(.045, rad * .62, rad * .82))); }
  g.add(inst(SPH16, im, fm));
  const mx = new THREE.Mesh(new THREE.CapsuleGeometry(rad * .86, len * .96, 8, 20), mk(reg, 'mito', '#FFC37A', { opacity: .35, side: THREE.DoubleSide }));
  mx.rotation.z = Math.PI / 2; mx.renderOrder = 2; g.add(mx);
  return tag(g, 'mito');
}

export function chloroplast(reg, len = 1.6, rad = .55) {
  const g = new THREE.Group();
  const env = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), mk(reg, 'chloro', '#4DB04A', { opacity: .72, side: THREE.DoubleSide, clear: .9, rough: .25 }));
  env.scale.set(len * .62, rad * .62, rad); env.renderOrder = 3; g.add(env);
  const st = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 14), mk(reg, 'chloro', '#BDE8A9', { opacity: .3, side: THREE.DoubleSide }));
  st.scale.set(len * .58, rad * .55, rad * .93); st.renderOrder = 2; g.add(st);
  const disc = new THREE.CylinderGeometry(rad * .26, rad * .26, rad * .055, 20), dm = mk(reg, 'chloro', '#17752C', { rough: .5 });
  const lam = mk(reg, 'chloro', '#2F9A43', { rough: .5 });
  const n = Math.max(3, Math.round(len * 3.2));
  const dms = [], lms = [], lgeo = new THREE.BoxGeometry(len * .84 / (n - 1), rad * .02, rad * .12);
  for (let i = 0; i < n; i++) {
    const x = -len * .42 + i * (len * .84 / (n - 1)), z = (i % 2 ? .35 : -.35) * rad, h = 5 + (i % 3);
    for (let k = 0; k < h; k++) dms.push(T(new THREE.Vector3(x, -rad * .2 + k * rad * .075, z)));
    if (i < n - 1) lms.push(T(new THREE.Vector3(x + len * .42 / (n - 1), 0, 0), new THREE.Euler(0, (i % 2 ? 1 : -1) * .5, 0)));
  }
  g.add(inst(disc, dm, dms), inst(lgeo, lam, lms));
  return tag(g, 'chloro');
}

export function golgi(reg, s = 1) {
  const g = new THREE.Group(), cols = ['#F5C24D', '#F0B53A', '#E9A62B', '#E0981F', '#D68A17'];
  for (let i = 0; i < 5; i++) {
    const r = (1.05 - i * .07) * s;
    const geo = new THREE.SphereGeometry(r, 40, 10, 0, Math.PI * 2, 0, .62);
    const m = new THREE.Mesh(geo, mk(reg, 'golgi', cols[i], { side: THREE.DoubleSide, rough: .35, clear: .7 }));
    m.scale.set(1, .38, .55); m.position.y = i * .13 * s - .3 * s; g.add(m);
  }
  const vm = mk(reg, 'golgi', '#F4C95D', { opacity: .85, clear: .9 });
  for (let i = 0; i < 9; i++) { const v = new THREE.Mesh(new THREE.SphereGeometry(R(.07, .12) * s, 14, 10), vm); const a = R(-.5, .5) + (i % 2 ? 0 : Math.PI); v.position.set(Math.cos(a) * 1.05 * s, R(-.2, .5) * s, Math.sin(a) * .5 * s); g.add(v); }
  return tag(g, 'golgi');
}

/* rough ER: wavy partial shells around the nucleus, studded with ribosomes */
export function rer(reg, rIn, sheets = 4, phi0 = 0, span = 2.2, ribos, thetaSpan = 1.4) {
  const g = new THREE.Group(), m = mk(reg, 'rer', '#5BA8EE', { opacity: .78, side: THREE.DoubleSide, rough: .4 });
  const pts = [];
  for (let k = 0; k < sheets; k++) {
    const r = rIn + k * .28;
    const geo = new THREE.SphereGeometry(r, 56, 22, phi0 + k * .08, span - k * .12, Math.PI / 2 - thetaSpan / 2, thetaSpan);
    const p = geo.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const w = 1 + .045 * Math.sin(v.y * 7 + k) * Math.cos(Math.atan2(v.z, v.x) * 9); v.multiplyScalar(w); p.setXYZ(i, v.x, v.y, v.z); if (rnd() < .16) pts.push(v.clone().add(new THREE.Vector3(R(-.03, .03), R(-.03, .03), R(-.03, .03)))); }
    geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, m));
  }
  tag(g, 'rer');
  if (ribos) pts.forEach(p => ribos.push(p.clone().multiplyScalar(1.012)));
  return g;
}

export function lysosome(reg, r = .26) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), mk(reg, 'lyso', '#D2508C', { opacity: .7, clear: .9 })));
  const em = mk(reg, 'lyso', '#7A1546');
  for (let i = 0; i < 8; i++) { const e = new THREE.Mesh(new THREE.SphereGeometry(r * .14, 8, 6), em); e.position.copy(fib(8, i)).multiplyScalar(r * .5); g.add(e); }
  return tag(g, 'lyso');
}

export function centrioles(reg, s = .35) {
  const g = new THREE.Group(), m = mk(reg, 'centriole', '#2BA7A0', { rough: .4 });
  const tube = new THREE.CylinderGeometry(s * .06, s * .06, s * 2, 8);
  function one() {
    const c = new THREE.Group();
    for (let i = 0; i < 9; i++) for (let k = 0; k < 3; k++) {
      const a = i / 9 * Math.PI * 2 + k * .1, rr = s * (.5 + k * .1);
      const t = new THREE.Mesh(tube, m); t.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr); c.add(t);
    }
    return c;
  }
  const a = one(), b = one(); b.rotation.x = Math.PI / 2; b.position.set(s * 1.4, s * .3, 0); g.add(a, b);
  return tag(g, 'centriole');
}

function instanced(reg, key, positions, r, color) {
  const geo = new THREE.SphereGeometry(r, 6, 4), m = mk(reg, key, color, { rough: .6, clear: .1 });
  const im = new THREE.InstancedMesh(geo, m, positions.length), M = new THREE.Matrix4();
  positions.forEach((p, i) => { M.makeTranslation(p.x, p.y, p.z); im.setMatrixAt(i, M); });
  im.userData.org = key; return im;
}

/* ---------- registry helpers ---------- */
function makeReg() {
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 99);
  return { plane, clip: [plane], mats: {}, anchors: {}, labels: new THREE.Group(), movers: [] };
}
function finish(reg, group, keys, shells) {
  group.add(reg.labels);
  keys.forEach(k => {
    const a = reg.anchors[k]; if (!a) return;
    const l = label(ORG[k].name, { bg: 'rgba(16,38,63,.86)', size: .42 });
    l.position.copy(a.lab || a.pos); l.userData.org = k; l.userData.isLabel = true; reg.labels.add(l);
  });
  reg.labels.visible = false;
  let pulse = null;
  const api = {
    group, plane: reg.plane, clip: reg.clip, keys, labels: reg.labels, mats: reg.mats,
    setCut(v) { reg.plane.constant = v; },
    glow(key, on) {
      Object.entries(reg.mats).forEach(([k, ms]) => ms.forEach(m => { m.emissive.copy(m.userData.e0); m.emissiveIntensity = m.userData.ei0; }));
      pulse = on ? key : null;
    },
    anchor(key) { return reg.anchors[key]; },
    /* choose the most specific organelle under the pointer, ignoring what is cut away */
    pickKey(hits) {
      const ok = hits.filter(h => h.object.userData.org && !h.object.userData.isLabel && reg.plane.distanceToPoint(h.point) >= -0.001);
      const inner = ok.find(h => !shells.includes(h.object.userData.org));
      return (inner || ok[0] || {}).object?.userData.org || null;
    },
    hitKeys(hits) {
      const out = []; hits.forEach(h => { const k = h.object.userData.org; if (k && !h.object.userData.isLabel && reg.plane.distanceToPoint(h.point) >= -0.001 && !out.includes(k)) out.push(k); });
      return out;
    },
    update(dt, t) {
      reg.movers.forEach(f => f(dt, t));
      if (pulse && reg.mats[pulse]) { const k = .55 + .45 * Math.sin(t * 5); reg.mats[pulse].forEach(m => { m.emissive.copy(m.color); m.emissiveIntensity = .25 + .55 * k; }); }
    }
  };
  return api;
}
function spotFree(placed, lim, r, tries = 200) {
  for (let i = 0; i < tries; i++) {
    const p = lim();
    if (!p) continue;
    if (placed.every(q => q.p.distanceTo(p) > q.r + r)) { placed.push({ p, r }); return p; }
  }
  return null;
}

/* ===================================================================== ANIMAL */
export function animalCell(o = {}) {
  SEED = o.seed || 11;
  const reg = makeReg(), g = new THREE.Group(), RC = o.r || 6;
  const placed = [];
  // membrane: outer translucent skin + darker rim from inside
  const memGeo = blobGeo(RC, .07, 6, 4);
  const mem = new THREE.Mesh(memGeo, mk(reg, 'membrane', '#F3A2C0', { opacity: .28, side: THREE.DoubleSide, clear: 1, rough: .15, sheen: 1, sheenColor: '#ffd1e4' }));
  mem.renderOrder = 6; g.add(tag(mem, 'membrane'));
  const mem2 = new THREE.Mesh(blobGeo(RC * .985, .07, 5, 4), mk(reg, 'membrane', '#D9578C', { opacity: .16, side: THREE.BackSide }));
  g.add(tag(mem2, 'membrane'));
  // cytoplasm
  const cyto = new THREE.Mesh(blobGeo(RC * .95, .07, 4, 4), mk(reg, 'cytoplasm', '#FFE3C8', { opacity: .1, side: THREE.BackSide }));
  g.add(tag(cyto, 'cytoplasm'));
  const inside = (m = .82) => { const p = new THREE.Vector3(R(-1, 1), R(-1, 1), R(-1, 1)); return p.length() < 1 ? p.multiplyScalar(RC * m) : null; };
  // cytoplasm granules (visible "jelly")
  { const n = 900, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { let p; do { p = inside(.92); } while (!p); pos.set([p.x, p.y, p.z], i * 3); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#E7A86A', size: .045, transparent: true, opacity: .55, depthWrite: false, clippingPlanes: reg.clip }));
    pts.userData.org = 'cytoplasm'; g.add(pts); reg.movers.push(dt => { pts.rotation.y += dt * .015; }); }
  reg.anchors.cytoplasm = { pos: new THREE.Vector3(-RC * .45, -RC * .5, RC * .25), lab: new THREE.Vector3(-RC * .5, -RC * .62, RC * .3) };
  reg.anchors.membrane = { pos: new THREE.Vector3(RC * .72, RC * .55, RC * .35), lab: new THREE.Vector3(RC * .78, RC * .72, RC * .3) };
  // nucleus
  const nr = RC * .3, nPos = new THREE.Vector3(RC * .08, RC * .06, -RC * .05);
  const nu = nucleus(reg, nr); nu.position.copy(nPos); g.add(nu); placed.push({ p: nPos.clone(), r: nr * 1.9 });
  reg.anchors.nucleus = { pos: nPos.clone(), lab: nPos.clone().add(new THREE.Vector3(0, nr * 1.25, 0)) };
  // rough ER wrapped around the nucleus + ribosomes on it
  const rib = [];
  const er = rer(reg, nr * 1.2, 4, 3.4, 2.6, rib, 1.5); er.position.copy(nPos); g.add(er);
  const er2 = rer(reg, nr * 1.2, 3, 2.3, 1.0, rib, 1.1); er2.position.copy(nPos); g.add(er2);
  reg.anchors.rer = { pos: nPos.clone().add(new THREE.Vector3(-nr * 1.25, -nr * .3, nr * .45)), lab: nPos.clone().add(new THREE.Vector3(-nr * 1.7, -nr * .2, nr * .9)) };
  const ribAbs = rib.map(p => p.add(nPos));
  // free ribosomes
  for (let i = 0; i < 700; i++) { const p = inside(.9); if (p && p.distanceTo(nPos) > nr * 1.15) ribAbs.push(p); }
  const ribo = instanced(reg, 'ribosome', ribAbs, .045, '#26335E'); g.add(ribo);
  reg.anchors.ribosome = { pos: new THREE.Vector3(RC * .45, -RC * .25, RC * .45), lab: new THREE.Vector3(RC * .55, -RC * .18, RC * .58) };
  // golgi
  const gPos = new THREE.Vector3(-RC * .42, -RC * .3, RC * .2); const go = golgi(reg, RC * .15); go.position.copy(gPos); go.rotation.set(.3, .6, -.5); g.add(go); placed.push({ p: gPos, r: RC * .25 });
  reg.anchors.golgi = { pos: gPos.clone(), lab: gPos.clone().add(new THREE.Vector3(0, RC * .2, 0)) };
  // centrioles
  const cPos = new THREE.Vector3(-RC * .16, RC * .36, RC * .24); const ce = centrioles(reg, RC * .05); ce.position.copy(cPos); ce.rotation.set(.4, .3, .2); g.add(ce); placed.push({ p: cPos, r: RC * .12 });
  reg.anchors.centriole = { pos: cPos.clone(), lab: cPos.clone().add(new THREE.Vector3(0, RC * .1, 0)) };
  // mitochondria
  const mitos = [];
  for (let i = 0; i < (o.mito || 9); i++) {
    const p = spotFree(placed, () => inside(.74), RC * .14); if (!p) continue;
    const m = mitochondrion(reg, RC * R(.15, .24), RC * .06); m.position.copy(p); m.rotation.set(R(0, 3), R(0, 3), R(0, 3)); g.add(m); mitos.push(m);
    if (!reg.anchors.mito || p.z > reg.anchors.mito.pos.z) reg.anchors.mito = { pos: p.clone(), lab: p.clone().add(new THREE.Vector3(0, RC * .1, 0)) };
  }
  // lysosomes
  for (let i = 0; i < 6; i++) { const p = spotFree(placed, () => inside(.78), RC * .06); if (!p) continue; const l = lysosome(reg, RC * .045); l.position.copy(p); g.add(l); if (!reg.anchors.lyso || p.z > reg.anchors.lyso.pos.z) reg.anchors.lyso = { pos: p.clone(), lab: p.clone().add(new THREE.Vector3(0, RC * .07, 0)) }; }
  // vesicles travelling from Golgi to the membrane (cell is alive!)
  const vm = mk(reg, 'golgi', '#F4C95D', { opacity: .9 });
  const ves = [];
  for (let i = 0; i < 5; i++) { const v = new THREE.Mesh(new THREE.SphereGeometry(RC * .022, 12, 8), vm); v.userData.org = 'golgi'; v.userData.u = i / 5; v.userData.dir = new THREE.Vector3(R(-1, 0), R(-1, .2), R(0, 1)).normalize(); g.add(v); ves.push(v); }
  reg.movers.push((dt, t) => {
    ves.forEach(v => { v.userData.u = (v.userData.u + dt * .12) % 1; const u = v.userData.u; v.position.copy(gPos).addScaledVector(v.userData.dir, RC * (.2 + u * .62)); v.scale.setScalar(u > .9 ? (1 - u) * 10 : 1); });
    if (!reduce) mitos.forEach((m, i) => { m.rotation.y += dt * .05 * (i % 2 ? 1 : -1); });
  });
  // gentle wobble of the whole membrane: the cell is soft
  return finish(reg, g, ['nucleus', 'membrane', 'cytoplasm', 'mito', 'ribosome', 'rer', 'golgi', 'lyso', 'centriole'], ['membrane', 'cytoplasm']);
}

/* ===================================================================== PLANT */
export function plantCell(o = {}) {
  SEED = o.seed || 21;
  const reg = makeReg(), g = new THREE.Group();
  const A = o.a || 7.2, B = o.b || 4.6, C = o.c || 4.6, T = .32;   // half sizes + wall thickness
  // cell wall: outer + inner surfaces with cellulose texture
  const tex = celluloseTex();
  const wOut = new THREE.Mesh(boxyGeo(A, B, C, .22, 72, .012, 2), mk(reg, 'cellwall', '#A9BE6A', { opacity: .34, side: THREE.DoubleSide, map: tex, rough: .75, clear: .1 }));
  wOut.renderOrder = 7; g.add(tag(wOut, 'cellwall'));
  const wIn = new THREE.Mesh(boxyGeo(A - T, B - T, C - T, .22, 64, .012, 2), mk(reg, 'cellwall', '#7F9A3C', { opacity: .2, side: THREE.DoubleSide, map: tex, rough: .8, clear: .1 }));
  wIn.renderOrder = 6; g.add(tag(wIn, 'cellwall'));
  // plasmodesmata: channels through the wall
  const pdm = mk(reg, 'cellwall', '#56702A');
  [[A - T / 2, .8, 1.2], [A - T / 2, -1.6, -.4], [-(A - T / 2), .3, -1.4], [-(A - T / 2), -1.2, 1.5], [A - T / 2, 2.2, -1.9]].forEach(([x, y, z]) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, T * 1.2, 10), pdm); c.rotation.z = Math.PI / 2; c.position.set(x, y, z); c.userData.org = 'cellwall'; g.add(c); });
  reg.anchors.cellwall = { pos: new THREE.Vector3(A * .2, B, C * .6), lab: new THREE.Vector3(A * .25, B + .55, C * .5) };
  // membrane pressed against the wall
  const mem = new THREE.Mesh(boxyGeo(A - T - .06, B - T - .06, C - T - .06, .22, 64), mk(reg, 'membrane', '#F3A2C0', { opacity: .3, side: THREE.DoubleSide, clear: 1, rough: .15 }));
  mem.renderOrder = 5; g.add(tag(mem, 'membrane'));
  reg.anchors.membrane = { pos: new THREE.Vector3(-A * .7, B - T - .1, C * .5), lab: new THREE.Vector3(-A * .78, B + .1, C * .2) };
  // cytoplasm: thin layer
  const cy = new THREE.Mesh(boxyGeo(A - T - .12, B - T - .12, C - T - .12, .22, 48), mk(reg, 'cytoplasm', '#FFE3C8', { opacity: .1, side: THREE.BackSide }));
  g.add(tag(cy, 'cytoplasm'));
  // big central vacuole (slightly off-centre)
  const VA = A - T - 1.6, VB = B - T - 1.35, VC = C - T - 1.35, vC = new THREE.Vector3(.45, -.15, 0);
  const vac = new THREE.Mesh(boxyGeo(VA, VB, VC, .38, 72, .03, 5), mk(reg, 'vacuole', '#3E9AD6', { opacity: .36, side: THREE.DoubleSide, clear: 1, rough: .1 }));
  vac.position.copy(vC); vac.renderOrder = 4; g.add(tag(vac, 'vacuole'));
  const sap = new THREE.Mesh(boxyGeo(VA * .97, VB * .97, VC * .97, .38, 48, .03, 5), mk(reg, 'vacuole', '#9ED4F2', { opacity: .2, side: THREE.BackSide }));
  sap.position.copy(vC); g.add(tag(sap, 'vacuole'));
  reg.anchors.vacuole = { pos: vC.clone().add(new THREE.Vector3(1, .6, 0)), lab: vC.clone().add(new THREE.Vector3(1.2, .9, 0)) };
  const inVac = p => { const q = p.clone().sub(vC); return Math.pow(Math.abs(q.x / (VA + .25)), 4) + Math.pow(Math.abs(q.y / (VB + .25)), 4) + Math.pow(Math.abs(q.z / (VC + .25)), 4) < 1; };
  const inCell = (p, m = .45) => Math.pow(Math.abs(p.x / (A - T - m)), 4) + Math.pow(Math.abs(p.y / (B - T - m)), 4) + Math.pow(Math.abs(p.z / (C - T - m)), 4) < 1;
  const ring = (m = .5) => { const p = new THREE.Vector3(R(-A, A), R(-B, B), R(-C, C)); return inCell(p, m) && !inVac(p) ? p : null; };
  // nucleus squeezed against the side, in the cytoplasm
  const nr = 1.05, nPos = new THREE.Vector3(-A + T + nr + .35, .35, .4);
  const nu = nucleus(reg, nr, { pores: 46, threads: 7 }); nu.position.copy(nPos); nu.scale.set(.9, 1, 1); g.add(nu);
  reg.anchors.nucleus = { pos: nPos.clone(), lab: nPos.clone().add(new THREE.Vector3(.2, nr + .45, 0)) };
  const placed = [{ p: nPos.clone(), r: nr * 1.5 }];
  const rib = [];
  const er = rer(reg, nr * 1.22, 3, -.9, 1.8, rib, 1.3); er.position.copy(nPos); g.add(er);
  reg.anchors.rer = { pos: nPos.clone().add(new THREE.Vector3(nr * .9, -nr * .8, nr * .3)), lab: nPos.clone().add(new THREE.Vector3(nr * 1.3, -nr * 1.25, nr * .6)) };
  const ribAbs = rib.map(p => p.add(nPos));
  for (let i = 0; i < 1400; i++) { const p = ring(.4); if (p && p.distanceTo(nPos) > nr * 1.1) ribAbs.push(p); }
  g.add(instanced(reg, 'ribosome', ribAbs, .035, '#26335E'));
  reg.anchors.ribosome = { pos: new THREE.Vector3(A * .55, -B + T + .4, C * .6), lab: new THREE.Vector3(A * .6, -B - .2, C * .7) };
  // golgi
  const gPos = new THREE.Vector3(-A * .45, -B + T + .65, C * .35); const go = golgi(reg, .55); go.position.copy(gPos); go.rotation.set(.2, .4, .1); g.add(go); placed.push({ p: gPos, r: .9 });
  reg.anchors.golgi = { pos: gPos.clone(), lab: gPos.clone().add(new THREE.Vector3(-.4, -.55, .3)) };
  // chloroplasts around the edge, slowly streaming (cytoplasmic streaming)
  const chl = [];
  for (let i = 0; i < (o.chloro || 30); i++) {
    const p = spotFree(placed, () => ring(.75), 1.0); if (!p) continue;
    const c = chloroplast(reg, R(1.7, 2.2), R(.62, .78)); c.position.copy(p); c.rotation.set(R(0, 3), R(0, 3), R(0, 3)); g.add(c); chl.push(c);
    if (!reg.anchors.chloro || p.z > reg.anchors.chloro.pos.z + (p.y > 0 ? .5 : 0)) reg.anchors.chloro = { pos: p.clone(), lab: p.clone().add(new THREE.Vector3(0, .8, 0)) };
  }
  // mitochondria
  for (let i = 0; i < 6; i++) { const p = spotFree(placed, () => ring(.45), .5); if (!p) continue; const m = mitochondrion(reg, R(.55, .8), .22); m.position.copy(p); m.rotation.set(R(0, 3), R(0, 3), R(0, 3)); g.add(m); if (!reg.anchors.mito || p.z > reg.anchors.mito.pos.z) reg.anchors.mito = { pos: p.clone(), lab: p.clone().add(new THREE.Vector3(0, .55, 0)) }; }
  reg.anchors.cytoplasm = { pos: new THREE.Vector3(A * .2, -B + T + .3, C - T - .3), lab: new THREE.Vector3(A * .05, -B - .35, C * .6) };
  // streaming: chloroplasts creep along the edge around the vacuole
  const base = chl.map(c => ({ c, a: Math.atan2(c.position.y - vC.y, c.position.x - vC.x), rx: Math.hypot(c.position.x - vC.x, c.position.y - vC.y) }));
  reg.movers.push((dt) => { if (reduce || o.stream === false) return; base.forEach(b => { b.a += dt * .05; const k = Math.cos(b.a), s = Math.sin(b.a); const sx = (VA + .7) * Math.sign(k) * Math.pow(Math.abs(k), .45), sy = (VB + .65) * Math.sign(s) * Math.pow(Math.abs(s), .45); b.c.position.x = vC.x + sx; b.c.position.y = vC.y + sy; b.c.rotation.z = b.a + Math.PI / 2; }); });
  return finish(reg, g, ['cellwall', 'membrane', 'cytoplasm', 'vacuole', 'nucleus', 'chloro', 'mito', 'ribosome', 'rer', 'golgi'], ['cellwall', 'membrane', 'cytoplasm', 'vacuole']);
}

/* ===================================================================== CLOSE-UPS */
export function closeup(key) {
  SEED = 99;
  const reg = makeReg(), g = new THREE.Group();
  if (key === 'nucleus') { g.add(nucleus(reg, 2.4, { pores: 140, threads: 14 })); const e = rer(reg, 2.85, 2, 3.2, 2.2, null, 1.3); g.add(e); }
  else if (key === 'mito') { const m = mitochondrion(reg, 3.2, 1.25); g.add(m); }
  else if (key === 'chloro') { const c = chloroplast(reg, 4, 1.5); g.add(c); }
  else if (key === 'golgi') { g.add(golgi(reg, 2.2)); }
  else if (key === 'rer') { const rib = []; const e = rer(reg, 2.2, 4, 0, 2.6, rib, 1.7); g.add(e); g.add(instanced(reg, 'ribosome', rib, .055, '#26335E')); e.rotation.y = -1.2; g.children[1].rotation.y = -1.2; }
  else if (key === 'lyso') { const l = lysosome(reg, 1.8); g.add(l); for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.CapsuleGeometry(.18, .55, 6, 12), mk(reg, 'lyso', '#7BA05B')); b.position.set(R(-.6, .6), R(-.6, .6), R(-.4, .4)); b.rotation.set(R(0, 3), R(0, 3), 0); g.add(b); } }
  else if (key === 'centriole') { g.add(centrioles(reg, 1.4)); }
  else if (key === 'ribosome') {
    const big = new THREE.Mesh(blobGeo(1.2, .18, 4, 5, 1.2, .8, 1), mk(reg, 'ribosome', '#3A4F8F', { rough: .6 })); big.position.y = -.5;
    const small = new THREE.Mesh(blobGeo(.85, .2, 4, 8, 1.3, .55, .9), mk(reg, 'ribosome', '#6E86C8', { rough: .6 })); small.position.y = .75;
    const pts = []; for (let i = 0; i < 40; i++) pts.push(new THREE.Vector3(-3 + i * .15, .15 + .12 * Math.sin(i * .9), .9 * Math.sin(i * .3)));
    const rna = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, .06, 6), mk(reg, 'nucleus', '#E36A2E'));
    const aa = []; for (let i = 0; i < 7; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(.16, 14, 10), mk(reg, 'ribosome', ['#F5B700', '#E0679A', '#3FA34D', '#2BA7A0'][i % 4])); s.position.set(.2 + Math.sin(i * .9) * .4, 1.4 + i * .3, Math.cos(i * .9) * .4); aa.push(s); }
    g.add(tag(big, 'ribosome'), tag(small, 'ribosome'), rna, ...aa);
    reg.movers.push((dt, t) => { rna.position.x = ((t * .25) % .6); });
  }
  else if (key === 'membrane') {
    const hm = mk(reg, 'membrane', '#E0679A', { rough: .4 }), tm = mk(reg, 'membrane', '#F6D27A', { rough: .7, clear: 0 });
    const head = new THREE.SphereGeometry(.17, 14, 10), tail = new THREE.CylinderGeometry(.035, .035, .62, 6);
    const prot = [[-1.2, .6], [1.5, -.9], [.3, 1.6]];
    for (let x = -2.6; x <= 2.6; x += .38) for (let z = -2.2; z <= 2.2; z += .38) {
      if (prot.some(([px, pz]) => Math.hypot(px - x, pz - z) < .62)) continue;
      [1, -1].forEach(sd => { const h = new THREE.Mesh(head, hm); h.position.set(x, sd * .78, z); g.add(h);
        [-.06, .06].forEach(dx => { const t = new THREE.Mesh(tail, tm); t.position.set(x + dx, sd * .4, z); g.add(t); }); });
    }
    prot.forEach(([x, z], i) => { const p = new THREE.Mesh(blobGeo(.55, .15, 3, i + 2, 1, 2.1, 1), mk(reg, 'membrane', ['#7B5EA7', '#2BA7A0', '#3E8EDE'][i], { rough: .35 })); p.position.set(x, 0, z); g.add(p);
      if (i === 0) { const hole = new THREE.Mesh(new THREE.CylinderGeometry(.17, .17, 2.5, 16), new THREE.MeshBasicMaterial({ color: '#10263F' })); hole.position.set(x, 0, z); g.add(hole); } });
    const ms = []; for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(.12, 10, 8), mk(reg, 'cytoplasm', '#1F9E97')); g.add(m); ms.push(m); }
    reg.movers.push((dt, t) => ms.forEach((m, i) => { const u = ((t * .25 + i / 6) % 1); m.position.set(-1.2 + Math.sin(i) * .05, 2.2 - u * 4.4, .6 + Math.cos(i) * .05); }));
    tag(g, 'membrane');
  }
  else if (key === 'cellwall') {
    const tex = celluloseTex();
    for (let L = 0; L < 4; L++) { const fibers = new THREE.Group(), fm = mk(reg, 'cellwall', ['#B8CA7E', '#9FB862', '#8DA34A', '#C7D695'][L], { rough: .7, clear: 0 });
      for (let i = 0; i < 13; i++) { const f = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, 6, 8), fm); f.rotation.z = Math.PI / 2; f.position.set(0, 0, -2.6 + i * .43); fibers.add(f); }
      fibers.rotation.y = L * Math.PI / 3; fibers.position.y = -.6 + L * .32; g.add(fibers); }
    const mem = new THREE.Mesh(new THREE.BoxGeometry(6, .12, 6), mk(reg, 'membrane', '#F3A2C0', { opacity: .7 })); mem.position.y = -1.05; g.add(tag(mem, 'membrane'));
    tag(g, 'cellwall'); g.children.forEach(c => { if (c !== mem) tag(c, 'cellwall'); }); void tex;
  }
  else if (key === 'vacuole') {
    const v = new THREE.Mesh(blobGeo(2.4, .06, 5, 3), mk(reg, 'vacuole', '#63B6E6', { opacity: .35, side: THREE.DoubleSide, clear: 1 })); g.add(tag(v, 'vacuole'));
    const w = []; for (let i = 0; i < 40; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(.07, 8, 6), mk(reg, 'vacuole', i % 5 ? '#1F9ED8' : '#F5B700')); d.position.copy(fib(40, i)).multiplyScalar(R(.4, 2)); g.add(d); w.push(d); }
    reg.movers.push((dt, t) => { v.scale.setScalar(1 + .02 * Math.sin(t * 1.5)); });
  }
  else if (key === 'cytoplasm') {
    for (let i = 0; i < 300; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(R(.03, .09), 8, 6), mk(reg, 'cytoplasm', ['#E7A86A', '#26335E', '#1F9ED8'][i % 3])); d.position.set(R(-3, 3), R(-2, 2), R(-2, 2)); g.add(d); }
    const m = mitochondrion(reg, 1.2, .4); m.position.set(-1, .3, 0); g.add(m);
    reg.movers.push((dt, t) => { g.children.forEach((c, i) => { c.position.y += Math.sin(t + i) * dt * .05; }); });
  }
  return finish(reg, g, [], []);
}
