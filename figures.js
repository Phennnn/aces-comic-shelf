// Ace's action figures, built from simple shapes + drawn textures (no model files).
// Each figure is a Group with its feet at y = 0, facing +z. Two body types:
// 'real' (ZD Toys style, ~7in) and 'chibi' (Blokees Champion Class: big head, chunky limbs).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
function paint(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const plastic = (o = {}) => new THREE.MeshPhysicalMaterial({ roughness: 0.48, clearcoat: 0.25, clearcoatRoughness: 0.4, ...o });

// ---------- drawn details ----------
// web: lines along the part (u) plus strands that sag between them, like the real suit
function web(x, w, h, cols, rows, sag, lw = 2) {
  x.strokeStyle = 'rgba(10,10,12,.9)'; x.lineWidth = lw;
  for (let i = 0; i <= cols; i++) { const u = i * w / cols; x.beginPath(); x.moveTo(u, 0); x.lineTo(u, h); x.stroke(); }
  for (let j = 1; j < rows; j++) for (let i = 0; i < cols; i++) {
    const y = j * h / rows, u0 = i * w / cols, u1 = (i + 1) * w / cols;
    x.beginPath(); x.moveTo(u0, y); x.quadraticCurveTo((u0 + u1) / 2, y + sag, u1, y); x.stroke();
  }
}
function spider(x, cx, cy, s, col) { // body, head, eight legs
  x.fillStyle = x.strokeStyle = col; x.lineCap = 'round'; x.lineWidth = s * 0.09;
  x.beginPath(); x.ellipse(cx, cy + s * 0.12, s * 0.13, s * 0.3, 0, 0, 7); x.fill();
  x.beginPath(); x.ellipse(cx, cy - s * 0.22, s * 0.09, s * 0.11, 0, 0, 7); x.fill();
  for (const k of [-1, 1]) for (const [ax, ay, bx, by, ex, ey] of [
    [0.1, -0.12, 0.45, -0.5, 0.42, -0.95], [0.1, -0.02, 0.6, -0.2, 0.75, -0.55],
    [0.1, 0.12, 0.6, 0.25, 0.75, 0.6], [0.1, 0.25, 0.45, 0.55, 0.4, 0.98]]) {
    x.beginPath(); x.moveTo(cx + k * ax * s, cy + ay * s); x.lineTo(cx + k * bx * s, cy + by * s); x.lineTo(cx + k * ex * s, cy + ey * s); x.stroke();
  }
}
function bat(x, cx, cy, s, col) { // a stylised bat: wings with scalloped trailing edge, ears
  x.fillStyle = col; x.beginPath();
  const p = [[0, -0.18], [0.06, -0.32], [0.09, -0.2], [0.3, -0.28], [0.62, -0.3], [1, -0.05], [0.8, 0.02], [0.72, 0.2], [0.55, 0.08],
             [0.45, 0.25], [0.3, 0.1], [0.12, 0.4], [0, 0.55]];
  x.moveTo(cx, cy + p[0][1] * s);
  for (const [px, py] of p) x.lineTo(cx + px * s, cy + py * s);
  for (const [px, py] of [...p].reverse()) x.lineTo(cx - px * s, cy + py * s);
  x.fill();
}

// ---------- geometry helpers ----------
function limb(g, a, b, r, mat) { // a capsule from joint a to joint b
  const d = b.clone().sub(a), m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(d.length() - r, 0.001), 6, 20), mat);
  m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(UP, d.normalize()); g.add(m); return m;
}
function blob(g, mat, [x, y, z], [sx, sy, sz], rot = [0, 0, 0]) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), mat);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(...rot); g.add(m); return m;
}
// lathe torso: profile of [radius, y] pairs, turned so the texture's middle (u = .5) faces front
function lathe(g, mat, prof, flatZ) {
  const geo = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 40).rotateY(Math.PI);
  const m = new THREE.Mesh(geo, mat); m.scale.z = flatZ; g.add(m); return m;
}
function cape(g, mat, top, bottom, rTop, rBot, flat = 0.7, z = -0.01) { // half a flared tube behind the shoulders
  const geo = new THREE.CylinderGeometry(rTop, rBot, top - bottom, 28, 1, true, Math.PI / 2, Math.PI);
  const m = new THREE.Mesh(geo, mat); m.position.set(0, (top + bottom) / 2, z); m.scale.z = flat; g.add(m); return m;
}
// a lens or slit stuck onto an ellipsoid head (radii a, b, c, centre hc): finds the surface point and faces outward
function onHead(g, mat, hc, [a, b, c], x, y, [sx, sy, sz], tilt, out = 0) {
  const z = c * Math.sqrt(Math.max(0, 1 - (x / a) ** 2 - (y / b) ** 2));
  const m = blob(g, mat, [hc.x + x, hc.y + y, hc.z + z + out], [sx, sy, sz]);
  m.quaternion.setFromUnitVectors(V(0, 0, 1), V(x / a / a, y / b / b, z / c / c).normalize());
  m.rotateZ(tilt); return m;
}

// ---------- bodies ----------
function body(type, H, M, pose = {}) {
  const g = new THREE.Group(), real = type === 'real', k = H;
  const J = real ? {
    sh: 0.8, shX: 0.118, el: [0.165, 0.635], wr: [0.18, 0.5], hip: [0.056, 0.5], kn: [0.068, 0.28], an: [0.074, 0.05],
    rUA: 0.034, rFA: 0.03, rTh: 0.05, rSh: 0.038, rHand: 0.028,
  } : {
    sh: 0.6, shX: 0.17, el: [0.215, 0.47], wr: [0.225, 0.35], hip: [0.075, 0.37], kn: [0.085, 0.2], an: [0.088, 0.05],
    rUA: 0.05, rFA: 0.052, rTh: 0.066, rSh: 0.06, rHand: 0.055,
  };
  Object.assign(J, pose);
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'R' : 'L', P = (p, z = 0) => V(s * p[0] * k, p[1] * k, z * k);
    const sh = V(s * J.shX * k, J.sh * k, 0), el = P(J['el' + side] ?? J.el), wr = P(J['wr' + side] ?? J.wr);
    limb(g, sh, el, J.rUA * k, M.upperArm); limb(g, el, wr, J.rFA * k, M.forearm);
    blob(g, M.hand, [wr.x + s * 0.004 * k, wr.y - J.rHand * 0.8 * k, wr.z], [J.rHand * k, J.rHand * 1.25 * k, J.rHand * 0.9 * k]);
    blob(g, M.shoulder ?? M.upperArm, [sh.x, sh.y, 0], Array(3).fill((real ? 0.036 : 0.06) * k));
    const hp = P(J.hip), kn = P(J['kn' + side] ?? J.kn), an = P(J['an' + side] ?? J.an);
    limb(g, hp, kn, J.rTh * k, M.thigh); limb(g, kn, an, J.rSh * k, M.shin);
    if (real) blob(g, M.foot, [an.x, 0.022 * k, an.z + 0.03 * k], [0.03 * k, 0.024 * k, 0.07 * k]);
    else { const f = new THREE.Mesh(new RoundedBoxGeometry(0.13 * k, 0.07 * k, 0.2 * k, 3, 0.025 * k), M.foot); f.position.set(an.x, 0.035 * k, an.z + 0.03 * k); g.add(f); }
  }
  const prof = real
    ? [[0, 0.555], [0.075, 0.56], [0.08, 0.6], [0.09, 0.65], [0.108, 0.7], [0.12, 0.75], [0.12, 0.79], [0.095, 0.82], [0.045, 0.84], [0, 0.845]]
    : [[0, 0.36], [0.12, 0.365], [0.13, 0.42], [0.145, 0.5], [0.155, 0.57], [0.15, 0.62], [0.1, 0.66], [0, 0.67]];
  lathe(g, M.torso, prof.map(([r, y]) => [r * k, y * k]), real ? 0.62 : 0.7);
  blob(g, M.pelvis ?? M.thigh, [0, (real ? 0.53 : 0.375) * k, 0], real ? [0.075 * k, 0.055 * k, 0.05 * k] : [0.13 * k, 0.07 * k, 0.095 * k]);
  limb(g, V(0, (real ? 0.82 : 0.64) * k, 0), V(0, (real ? 0.87 : 0.7) * k, 0), (real ? 0.022 : 0.05) * k, M.neck ?? M.torso);
  return g;
}

// ---------- the four figures ----------
function spiderMan(kind) { // 'bnd': classic red and blue (ZD Toys Brand New Day); 'symbiote': the black suit
  const H = 0.66, sym = kind === 'symbiote';
  const red = '#c8202c', blue = '#1f3f9e';
  // canvas top = the capsule's far end (elbow, wrist, ankle); `far` covers the top `split` of it
  const limbTex = (far, near, split, webbed) => paint(256, 256, (x, w, h) => {
    x.fillStyle = far; x.fillRect(0, 0, w, h * split); x.fillStyle = near; x.fillRect(0, h * split, w, h);
    const clip = { all: [0, h], far: [0, h * split], near: [h * split, h] }[webbed];
    if (clip) { x.save(); x.beginPath(); x.rect(0, clip[0], w, clip[1] - clip[0]); x.clip(); web(x, w, h, 10, 7, 6); x.restore(); }
  });
  const suit = sym ? { roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.15 } : {};
  const mat = (map, color = '#fff') => plastic({ map, color, ...suit });
  let M;
  if (sym) {
    const black = mat(null, '#0c0d12');
    const torso = mat(paint(512, 256, (x, w, h) => {
      x.fillStyle = '#0c0d12'; x.fillRect(0, 0, w, h);
      spider(x, w / 2, h * 0.36, h * 0.55, '#f2f2f2');                   // the big white spider, front
      spider(x, 0, h * 0.4, h * 0.45, '#f2f2f2'); spider(x, w, h * 0.4, h * 0.45, '#f2f2f2'); // and on the back (across the seam)
    }));
    M = { torso, upperArm: black, forearm: black, hand: black, thigh: black, shin: black, foot: black, pelvis: black, neck: black };
  } else {
    const torso = mat(paint(512, 256, (x, w, h) => {
      x.fillStyle = blue; x.fillRect(0, 0, w, h);
      x.save(); x.beginPath(); x.rect(w * 0.33, 0, w * 0.34, h); x.rect(0, 0, w * 0.13, h); x.rect(w * 0.87, 0, w * 0.13, h); x.rect(0, 0, w, h * 0.32); x.clip();
      x.fillStyle = red; x.fillRect(0, 0, w, h); web(x, w, h, 26, 9, 5); x.restore();
      spider(x, w / 2, h * 0.42, h * 0.32, '#0a0a0c');
      spider(x, 0, h * 0.5, h * 0.45, red); spider(x, w, h * 0.5, h * 0.45, red); // the red spider on the back
    }));
    const redWeb = mat(limbTex(red, red, 1, 'all'));
    M = { torso, upperArm: mat(limbTex(blue, red, 0.6, 'near')), shoulder: redWeb, forearm: mat(limbTex(red, blue, 0.7, 'far')), hand: redWeb,
          thigh: mat(null, blue), shin: mat(limbTex(red, blue, 0.75, 'far')), foot: redWeb, pelvis: mat(null, blue), neck: redWeb };
  }
  const pose = sym ? { anR: [0.1, 0.05], anL: [0.095, 0.05], knR: [0.085, 0.28] }        // wider stance
                   : { elL: [0.2, 0.78], wrL: [0.24, 0.92] };                            // left hand up: thwip
  const g = body('real', H, M, pose);
  // head: an ellipsoid whose pole points forward, so web lines radiate from the face
  const A = [0.05 * H, 0.066 * H, 0.057 * H], hc = V(0, 0.93 * H, 0.004 * H);
  const headTex = paint(512, 256, (x, w, h) => { x.fillStyle = sym ? '#0c0d12' : red; x.fillRect(0, 0, w, h); if (!sym) web(x, w, h, 22, 9, -4, 1.6); });
  const head = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32).rotateX(Math.PI / 2), mat(headTex));
  head.position.copy(hc); head.scale.set(...A); g.add(head);
  const white = plastic({ color: '#f4f4f0', roughness: 0.25, clearcoat: 1 }), rim = plastic({ color: '#0a0a0c' });
  for (const s of [-1, 1]) { // eyes: big teardrop lenses, outlined in black on the classic suit
    if (!sym) onHead(g, rim, hc, A, s * 0.022 * H, 0.012 * H, [0.019 * H, 0.026 * H, 0.004 * H], s * 0.55, 0.0005 * H);
    onHead(g, white, hc, A, s * 0.022 * H, 0.012 * H, sym ? [0.019 * H, 0.025 * H, 0.004 * H] : [0.0155 * H, 0.022 * H, 0.004 * H], s * (sym ? 0.75 : 0.55), 0.0012 * H);
  }
  return g;
}

function doctorDoom() { // Blokees Champion Class: green hood and tunic, steel armour and mask
  const H = 0.42, steel = plastic({ color: '#a9adb3', metalness: 0.75, roughness: 0.32 }), green = plastic({ color: '#1f5a33', roughness: 0.7, clearcoat: 0 });
  const dark = plastic({ color: '#4d5257', metalness: 0.6, roughness: 0.4 });
  const tunic = plastic({ color: '#1f5a33', roughness: 0.7, clearcoat: 0 });
  const g = body('chibi', H, { torso: tunic, upperArm: steel, forearm: steel, hand: dark, thigh: steel, shin: steel, foot: dark, pelvis: tunic, shoulder: steel });
  lathe(g, tunic, [[0.13, 0.4], [0.14, 0.33], [0.155, 0.25], [0.15, 0.24]].map(([r, y]) => [r * H, y * H]), 0.75); // tunic skirt
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.135 * H, 0.014 * H, 8, 40), plastic({ color: '#6b4a24' })); belt.rotation.x = Math.PI / 2; belt.scale.y = 0.72; belt.position.y = 0.4 * H; g.add(belt);
  blob(g, plastic({ color: '#c9a14a', metalness: 0.8, roughness: 0.3 }), [0, 0.4 * H, 0.105 * H], [0.03 * H, 0.03 * H, 0.012 * H]); // clasp
  cape(g, green, 0.64 * H, 0.05 * H, 0.16 * H, 0.24 * H, 0.75, -0.012 * H);
  blob(g, green, [0, 0.83 * H, -0.02 * H], [0.165 * H, 0.17 * H, 0.155 * H]);                          // hood
  const maskTex = paint(256, 256, (x, w, h) => {
    x.fillStyle = '#b4b8bd'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#16181b'; x.fillRect(w * 0.18, h * 0.34, w * 0.24, h * 0.07); x.fillRect(w * 0.58, h * 0.34, w * 0.24, h * 0.07); // eye slits
    x.strokeStyle = '#3a3e43'; x.lineWidth = 5; x.beginPath(); x.moveTo(w * 0.15, h * 0.27); x.lineTo(w * 0.85, h * 0.27); x.stroke(); // brow
    x.beginPath(); x.moveTo(w * 0.5, h * 0.42); x.lineTo(w * 0.5, h * 0.62); x.stroke();                                               // nose
    for (let i = 0; i < 7; i++) { const u = w * (0.3 + i * 0.067); x.beginPath(); x.moveTo(u, h * 0.7); x.lineTo(u, h * 0.86); x.stroke(); } // mouth grille
    x.strokeRect(w * 0.27, h * 0.68, w * 0.46, h * 0.2);
  });
  const plain = plastic({ color: '#b4b8bd', metalness: 0.75, roughness: 0.3 }), face = plastic({ map: maskTex, metalness: 0.75, roughness: 0.3 });
  const mask = new THREE.Mesh(new RoundedBoxGeometry(0.2 * H, 0.22 * H, 0.16 * H, 4, 0.03 * H), [plain, plain, plain, plain, face, plain]);
  mask.position.set(0, 0.81 * H, 0.06 * H); g.add(mask);
  return g;
}

function batman() { // Blokees Champion Class: grey suit, black cowl, cape, gloves and boots, yellow belt
  const H = 0.42, grey = '#6f747c', black = plastic({ color: '#121317', roughness: 0.5 });
  const torso = plastic({ map: paint(512, 256, (x, w, h) => { x.fillStyle = grey; x.fillRect(0, 0, w, h); bat(x, w / 2, h * 0.42, h * 0.34, '#101114'); }) });
  const greyM = plastic({ color: grey });
  const g = body('chibi', H, { torso, upperArm: greyM, forearm: black, hand: black, thigh: greyM, shin: black, foot: black, pelvis: greyM, shoulder: greyM });
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.135 * H, 0.016 * H, 8, 40), plastic({ color: '#e0b52a', metalness: 0.3 })); belt.rotation.x = Math.PI / 2; belt.scale.y = 0.72; belt.position.y = 0.39 * H; g.add(belt);
  for (const a of [-0.9, -0.45, 0.45, 0.9]) { // utility pouches
    const p = new THREE.Mesh(new RoundedBoxGeometry(0.04 * H, 0.045 * H, 0.025 * H, 2, 0.006 * H), plastic({ color: '#e0b52a', metalness: 0.3 }));
    p.position.set(Math.sin(a) * 0.135 * H, 0.385 * H, Math.cos(a) * 0.1 * H); p.rotation.y = a; g.add(p);
  }
  cape(g, black, 0.64 * H, 0.04 * H, 0.17 * H, 0.27 * H, 0.75, -0.015 * H);
  const hc = V(0, 0.83 * H, 0), A = [0.15 * H, 0.155 * H, 0.14 * H];
  blob(g, black, [hc.x, hc.y, hc.z], A);                                                                 // cowl
  blob(g, plastic({ color: '#e2b594', roughness: 0.6 }), [0, 0.77 * H, 0.035 * H], [0.095 * H, 0.06 * H, 0.1 * H]); // jaw
  const white = plastic({ color: '#f4f4f0', roughness: 0.3 });
  for (const s of [-1, 1]) {
    onHead(g, white, hc, A, s * 0.055 * H, 0.015 * H, [0.035 * H, 0.012 * H, 0.004 * H], s * -0.25);   // eye slits
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.03 * H, 0.09 * H, 16), black);
    ear.position.set(s * 0.085 * H, hc.y + 0.15 * H, 0); ear.rotation.z = -s * 0.12; g.add(ear);
  }
  return g;
}

// ---------- the display: four figures on top of the shelf ----------
export function makeFigures(scene) {
  const shadowTex = paint(128, 128, (x, w) => {
    const gr = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gr.addColorStop(0, 'rgba(0,0,0,.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, w, w);
  });
  const TOP = 2.045, list = [
    { make: () => spiderMan('symbiote'), x: -1.18, turn: 0.28, name: 'Symbiote Spider-Man', line: 'Black suit' },
    { make: doctorDoom, x: -0.42, turn: 0.12, name: 'Doctor Doom', line: 'Blokees · Champion Class' },
    { make: batman, x: 0.16, turn: -0.08, name: 'Batman', line: 'Blokees · Champion Class' },
    { make: () => spiderMan('bnd'), x: 0.95, turn: -0.28, name: 'Spider-Man: Brand New Day', line: 'ZD Toys' },
  ];
  // the shelf top, live-lit: the baked room never lit it, so without this the figures stand on pure black
  const top = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 0.8), new THREE.MeshStandardMaterial({ color: '#2a2a2e', roughness: 0.55, metalness: 0.2 }));
  top.rotation.x = -Math.PI / 2; top.position.set(0, TOP + 0.0005, 0); scene.add(top);
  const figures = [], meshes = [];
  for (const f of list) {
    const g = f.make();
    g.position.set(f.x, TOP, 0.06); g.rotation.y = f.turn;
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.3), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.set(f.x, TOP + 0.001, 0.06); scene.add(sh);
    g.userData = { name: f.name, line: f.line, base: f.turn, spin: 0 };
    g.traverse(o => { if (o.isMesh) { o.userData.fig = g; meshes.push(o); } });
    scene.add(g); figures.push(g);
  }
  // a display light just for them: the room's lights are all under the shelves
  const key = new THREE.RectAreaLight('#fff1dd', 9, 3.2, 0.25);
  key.position.set(0, 3.05, 0.9); key.lookAt(0, TOP + 0.2, 0.05); scene.add(key);
  // hovered figure turns slowly, like it's on a turntable; the others settle back
  const update = (dt, hovered) => {
    for (const g of figures) {
      const u = g.userData;
      if (g === hovered) u.spin += dt * 0.9;
      else u.spin = THREE.MathUtils.damp(u.spin, Math.round(u.spin / (Math.PI * 2)) * Math.PI * 2, 3, dt);
      g.rotation.y = u.base + u.spin;
    }
  };
  return { figures, meshes, update };
}
