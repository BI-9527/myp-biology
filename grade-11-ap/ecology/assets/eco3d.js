/* Grade 11 Ecology · 3D builders (three.js r160) */
import * as THREE from 'three';
import { label, pill, mat } from './scene3d.js';
export { THREE };

const std = (color, o = {}) => new THREE.MeshPhysicalMaterial(Object.assign({ color, roughness: .5, metalness: 0, clearcoat: .3 }, o));

/* ===================================================================== fermentation flask */
export function flask() {
  const g = new THREE.Group();
  const glass = new THREE.MeshPhysicalMaterial({ color: '#dff3ff', roughness: .05, transmission: .9, thickness: .3, transparent: true, opacity: .35, side: THREE.DoubleSide, depthWrite: false });
  const pts = [[0, 0], [1.6, 0], [1.7, .1], [1.7, 2.2], [1.2, 3.0], [.45, 3.4], [.45, 4.1]].map(([x, y]) => new THREE.Vector2(x, y));
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 48), glass); body.renderOrder = 3; g.add(body);
  const liq = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 1.9, 48), std('#E8B04A', { transparent: true, opacity: .78, roughness: .2 })); liq.position.y = 1.05; g.add(liq);
  const foam = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, .12, 48), std('#FFF4D6', { roughness: .9 })); foam.position.y = 2.04; g.add(foam);
  // balloon
  const bal = new THREE.Group(); bal.position.y = 4.1; g.add(bal);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.5, .42, .45, 24), std('#E11D48', { roughness: .35, clearcoat: .8 })); neck.position.y = .2; bal.add(neck);
  const skin = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), std('#F43F5E', { roughness: .25, clearcoat: 1, transparent: true, opacity: .92 })); bal.add(skin);
  // yeast cells
  const yeast = []; const ym = std('#F5E6C8', { roughness: .8 });
  for (let i = 0; i < 70; i++) { const y = new THREE.Mesh(new THREE.SphereGeometry(.07 + Math.random() * .05, 10, 8), ym); const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 1.45; y.position.set(Math.cos(a) * r, .15 + Math.random() * 1.75, Math.sin(a) * r); g.add(y); yeast.push(y); }
  // bubbles (CO2)
  const bub = []; const bm = new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: .7, roughness: .1 });
  for (let i = 0; i < 60; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(.05 + Math.random() * .04, 10, 8), bm); b.userData.v = .5 + Math.random(); reset(b, true); g.add(b); bub.push(b); }
  function reset(b, rand) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 1.4; b.position.set(Math.cos(a) * r, rand ? Math.random() * 2 : .1, Math.sin(a) * r); }
  let size = 0, target = 0, rate = 0;
  const co2 = pill('CO₂', '#64748B', .5); co2.position.set(1.6, 5.2, 0); g.add(co2);
  const eth = pill('ethanol', '#B45309', .5); eth.position.set(-2.1, 1.2, 0); g.add(eth);
  const api = {
    group: g,
    setRate(r) { rate = r; },
    setBalloon(cm) { target = cm; },          // circumference in cm (model)
    resetBalloon() { size = 0; target = 0; },
    update(dt, t) {
      size += (target - size) * Math.min(1, dt * 2.5);
      const s = .25 + size / 26; skin.scale.set(s, s * 1.12, s); skin.position.y = .35 + s * 1.05;
      bub.forEach(b => { if (rate <= .01) { b.visible = false; return; } b.visible = true; b.position.y += dt * b.userData.v * (.6 + rate * 2.2); if (b.position.y > 2.0) reset(b, false); });
      yeast.forEach((y, i) => { y.position.x += Math.sin(t * 2 + i) * .0015 * (1 + rate * 4); });
      co2.visible = rate > .05;
    }
  };
  return api;
}

/* ===================================================================== energy pyramid */
export const CHAIN = [
  { name: 'Grass', role: 'Producer', col: '#16A34A' }, { name: 'Grasshopper', role: 'Primary consumer', col: '#84CC16' },
  { name: 'Frog', role: 'Secondary consumer', col: '#0EA5E9' }, { name: 'Snake', role: 'Tertiary consumer', col: '#F59E0B' },
  { name: 'Hawk', role: 'Quaternary consumer', col: '#DC2626' }];
export function pyramid() {
  const g = new THREE.Group(), slabs = [], labels = [];
  const H = .95;
  CHAIN.forEach((c, i) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, H * .92, 1), std(c.col, { roughness: .45, clearcoat: .6 }));
    m.position.y = i * H + H / 2; g.add(m); slabs.push(m);
    const l = label(c.name + ' · ' + c.role, { bg: 'rgba(16,38,63,.88)', size: .4 }); l.position.set(0, i * H + H / 2, 0); g.add(l); labels.push(l);
  });
  // heat-loss particles
  const heat = []; const hm = new THREE.MeshBasicMaterial({ color: '#EF4444', transparent: true, opacity: .8 });
  for (let i = 0; i < 90; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(.06, 8, 6), hm); p.userData = { lvl: i % 5, t: Math.random(), a: Math.random() * 6.28 }; g.add(p); heat.push(p); }
  let widths = [5, 3, 2, 1.3, .8];
  const api = {
    group: g,
    set(energies) {
      const mx = Math.log10(Math.max(energies[0], 10));
      widths = energies.map(e => e <= 0 ? .05 : Math.max(.12, 6.2 * Math.max(.02, (Math.log10(Math.max(e, .001)) + 3) / (mx + 3))));
      slabs.forEach((s, i) => { s.scale.set(widths[i], 1, widths[i]); s.visible = energies[i] > 0.0001; });
      labels.forEach((l, i) => { const e = energies[i]; const txt = `${CHAIN[i].name}: ${e >= 1 ? Math.round(e).toLocaleString('en-US') : e.toFixed(e >= .01 ? 2 : 4)} kJ`;
        const nl = label(txt, { bg: 'rgba(16,38,63,.88)', size: .42 }); nl.position.set(widths[i] / 2 + 1.9, i * H + H / 2, widths[i] / 2); g.remove(l); g.add(nl); labels[i] = nl; });
    },
    update(dt) {
      heat.forEach(p => { const d = p.userData; d.t += dt * .45; if (d.t > 1) { d.t = 0; d.a = Math.random() * 6.28; }
        const w = widths[d.lvl] / 2; p.position.set(Math.cos(d.a) * (w + d.t * 1.6), d.lvl * H + H * .5 + d.t * .9, Math.sin(d.a) * (w + d.t * 1.6)); p.material.opacity = .8 * (1 - d.t); p.visible = slabs[d.lvl].visible; });
    }
  };
  return api;
}

/* ===================================================================== carbon cycle landscape */
export const PROC = {
  photosynthesis: { name: 'Photosynthesis', col: '#16A34A', text: 'Plants, algae and some bacteria absorb <b>CO₂</b> from the atmosphere. Using sunlight, they convert CO₂ and water into <b>glucose</b> and oxygen. Carbon becomes stored in plant tissues.' },
  consumption: { name: 'Consumption', col: '#A16207', text: 'Animals obtain carbon by <b>eating</b> plants or other animals. Carbon moves through food chains and food webs.' },
  respiration: { name: 'Respiration', col: '#EA580C', text: 'Plants, animals and decomposers break down glucose to release energy. <b>Carbon dioxide</b> is released back into the atmosphere.' },
  decomposition: { name: 'Decomposition', col: '#7C3AED', text: 'When organisms die, <b>decomposers</b> (bacteria and fungi) break down their remains. Carbon returns to the soil and atmosphere as CO₂.' },
  fossil: { name: 'Fossil fuel formation', col: '#44403C', text: 'Some dead organisms are buried and compressed over <b>millions of years</b>. They form coal, oil and natural gas, which store carbon underground.' },
  combustion: { name: 'Combustion', col: '#DC2626', text: '<b>Burning</b> fossil fuels or biomass releases stored carbon back into the atmosphere as CO₂.' },
  ocean: { name: 'Ocean exchange', col: '#0284C7', text: 'Oceans <b>absorb</b> CO₂ from the atmosphere. Marine organisms use carbon to build shells and skeletons. Carbon can be stored in ocean sediments for long periods.' }
};
function tree(scale = 1) {
  const t = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.18 * scale, .28 * scale, 2 * scale, 12), std('#7C4A21', { roughness: .9 })); trunk.position.y = scale; t.add(trunk);
  const lm = std('#2F9E44', { roughness: .8 });
  [[0, 2.4, 0, 1.15], [.6, 2.1, .3, .8], [-.55, 2.15, -.2, .85], [.1, 2.9, -.1, .8]].forEach(([x, y, z, r]) => { const s = new THREE.Mesh(new THREE.IcosahedronGeometry(r * scale, 1), lm); s.position.set(x * scale, y * scale, z * scale); t.add(s); });
  return t;
}
function cow() {
  const c = new THREE.Group(), w = std('#F8FAFC', { roughness: .7 }), b = std('#1F2937', { roughness: .7 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(.42, 1.0, 6, 16), w); body.rotation.z = Math.PI / 2; body.position.y = 1; c.add(body);
  const head = new THREE.Mesh(new THREE.BoxGeometry(.45, .42, .42), w); head.position.set(.95, 1.25, 0); c.add(head);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(.18, .26, .38), std('#F9A8D4')); nose.position.set(1.22, 1.17, 0); c.add(nose);
  [[-.45, .45], [.45, .45], [-.45, -.45], [.45, -.45]].forEach(([x, z]) => { const l = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, .7, 8), w); l.position.set(x * .9, .38, z * .55); c.add(l); });
  [[0, .2], [-.4, -.1], [.3, -.25]].forEach(([x, z]) => { const s = new THREE.Mesh(new THREE.SphereGeometry(.2, 10, 8), b); s.scale.set(1, .7, .3); s.position.set(x, 1.15, .4 * (z > 0 ? 1 : -1)); c.add(s); });
  return c;
}
function factory() {
  const f = new THREE.Group(), wall = std('#94A3B8', { roughness: .8 }), dark = std('#475569');
  const b = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.4, 1.6), wall); b.position.y = .7; f.add(b);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.2, .2, 1.6), dark); roof.position.y = 1.5; f.add(roof);
  [-.5, .5].forEach(x => { const c = new THREE.Mesh(new THREE.CylinderGeometry(.2, .26, 2, 12), std('#B91C1C')); c.position.set(x, 2.2, 0); f.add(c); });
  return f;
}
function mushroom(s = 1) {
  const m = new THREE.Group();
  const st = new THREE.Mesh(new THREE.CylinderGeometry(.06 * s, .09 * s, .35 * s, 10), std('#F5F5F4')); st.position.y = .17 * s; m.add(st);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(.22 * s, 16, 10, 0, 6.29, 0, 1.6), std('#B45309', { roughness: .6 })); cap.position.y = .34 * s; m.add(cap);
  return m;
}
export function carbonScene() {
  const g = new THREE.Group(), clickables = [];
  const tag = (o, k) => { o.traverse(n => { n.userData.proc = k; }); clickables.push(o); return o; };
  // ground, soil layers, ocean
  const ground = new THREE.Mesh(new THREE.BoxGeometry(14, .4, 9), std('#65A30D', { roughness: .95 })); ground.position.set(-2, -.2, 0); g.add(ground);
  const soil = new THREE.Mesh(new THREE.BoxGeometry(14, 1.4, 9), std('#78350F', { roughness: 1 })); soil.position.set(-2, -1.1, 0); g.add(soil);
  const rock = new THREE.Mesh(new THREE.BoxGeometry(20, 1.2, 9), std('#57534E', { roughness: 1 })); rock.position.set(1, -2.4, 0); g.add(rock);
  const sea = new THREE.Mesh(new THREE.BoxGeometry(6, 1.9, 9), std('#0EA5E9', { transparent: true, opacity: .78, roughness: .1, clearcoat: 1 })); sea.position.set(8, -.85, 0); g.add(tag(sea, 'ocean'));
  // fossil fuels underground
  const ff = new THREE.Group(); for (let i = 0; i < 14; i++) { const b = new THREE.Mesh(new THREE.DodecahedronGeometry(.25 + Math.random() * .2, 0), std('#111827', { roughness: .4, clearcoat: .8 })); b.position.set(-6 + i * .75, -2.4 + (Math.random() - .5) * .5, (Math.random() - .5) * 5); ff.add(b); } g.add(tag(ff, 'fossil'));
  const fl = label('fossil fuels (coal, oil, gas)', { bg: 'rgba(17,24,39,.9)', size: .58 }); fl.position.set(-3, -2.0, 3.6); g.add(fl);
  // trees (photosynthesis)
  const forest = new THREE.Group(); [[-7, 0, -1.5, 1], [-5.6, 0, -2.6, .85], [-6.2, 0, 1.4, .9], [-4.6, 0, .2, .75]].forEach(([x, y, z, s]) => { const t = tree(s); t.position.set(x, y, z); forest.add(t); }); g.add(tag(forest, 'photosynthesis'));
  // cow (consumption + respiration)
  const c = cow(); c.position.set(-2.2, 0, 1.2); c.rotation.y = -.4; g.add(tag(c, 'respiration'));
  // dead log + mushrooms (decomposition)
  const dec = new THREE.Group(); const log = new THREE.Mesh(new THREE.CylinderGeometry(.25, .25, 2, 12), std('#5B3A1E', { roughness: 1 })); log.rotation.z = Math.PI / 2; log.position.y = .25; dec.add(log);
  [[-.6, .45, .2, 1], [.1, .45, -.25, .8], [.6, .45, .15, 1.1]].forEach(([x, y, z, s]) => { const m = mushroom(s); m.position.set(x, y, z); dec.add(m); }); dec.position.set(-3.3, 0, -2.5); g.add(tag(dec, 'decomposition'));
  // factory (combustion)
  const fac = factory(); fac.position.set(2.4, 0, -1.6); g.add(tag(fac, 'combustion'));
  // atmosphere cloud
  const cloud = new THREE.Group(), cm = std('#E2E8F0', { roughness: .9, transparent: true, opacity: .95 });
  [[0, 0, 0, 1.1], [1, .2, 0, .9], [-1, .1, .2, .85], [.4, .6, -.2, .8], [-.5, .55, .1, .75]].forEach(([x, y, z, r]) => { const s = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), cm); s.position.set(x, y, z); cloud.add(s); });
  cloud.position.set(0, 6.2, 0); g.add(cloud);
  const cl = label('CO₂ in the atmosphere', { bg: 'rgba(16,38,63,.9)', size: .7 }); cl.position.set(0, 7.6, 0); g.add(cl);
  const sun = new THREE.Mesh(new THREE.SphereGeometry(.7, 24, 16), new THREE.MeshBasicMaterial({ color: '#FACC15' })); sun.position.set(-7.5, 7.2, -2); g.add(sun);
  // flows: curved tubes with moving carbon "atoms"
  const flows = [];
  function flow(key, pts, n = 9, lab) {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 60, .07, 8), new THREE.MeshBasicMaterial({ color: PROC[key].col, transparent: true, opacity: .55 }));
    g.add(tag(tube, key));
    const head = new THREE.Mesh(new THREE.ConeGeometry(.22, .5, 14), new THREE.MeshBasicMaterial({ color: PROC[key].col }));
    const end = curve.getPoint(1), dir = curve.getTangent(1); head.position.copy(end); head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()); g.add(tag(head, key));
    const atoms = []; for (let i = 0; i < n; i++) { const a = new THREE.Mesh(new THREE.SphereGeometry(.12, 10, 8), std('#111827', { roughness: .3, clearcoat: 1 })); a.userData.u = i / n; g.add(a); atoms.push(a); }
    const l = label(PROC[key].name, { bg: PROC[key].col, color: '#fff', size: .62 }); l.position.copy(curve.getPoint(lab ?? .5)).add(new THREE.Vector3(0, .45, 0)); g.add(tag(l, key));
    flows.push({ key, curve, atoms, tube, rate: 1 });
  }
  flow('photosynthesis', [[-.9, 5.6, 0], [-3.5, 5.2, -.5], [-5.6, 3.6, -.6]]);
  flow('respiration', [[-2, 1.8, 1.2], [-1.6, 3.8, .8], [-.5, 5.4, .3]], 8, .45);
  flow('consumption', [[-4.8, 1.6, .3], [-3.8, 1.9, .9], [-2.9, 1.5, 1.1]], 6);
  flow('decomposition', [[-3.3, .9, -2.5], [-2.2, 3.2, -1.8], [-.7, 5.4, -.6]], 8, .45);
  flow('fossil', [[-4.5, -.5, -2.3], [-4.6, -1.3, -1.6], [-4, -2.1, -.6]], 6, .4);
  flow('combustion', [[2.4, -1.9, -1.6], [2.1, 3.4, -1.6], [.9, 5.6, -.6]], 10, .55);
  flow('ocean', [[1.1, 5.6, .4], [5.6, 4.3, 1.2], [8, .3, 1.2]], 9, .45);
  const api = {
    group: g, clickables, flows,
    highlight(key) { flows.forEach(f => { f.tube.material.opacity = !key || f.key === key ? .7 : .12; f.atoms.forEach(a => a.visible = !key || f.key === key); }); },
    setRate(key, r) { flows.filter(f => f.key === key).forEach(f => f.rate = r); },
    update(dt) { flows.forEach(f => f.atoms.forEach(a => { a.userData.u = (a.userData.u + dt * .12 * f.rate) % 1; a.position.copy(f.curve.getPoint(a.userData.u)); })); }
  };
  return api;
}
