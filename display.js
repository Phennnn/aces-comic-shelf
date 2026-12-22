// The display spot on top of the shelf: real 3D models (.glb) listed in display.json, e.g.
//   [{ "src": "models/infinity-gauntlet.glb", "name": "Infinity Gauntlet", "note": "Marvel Legends", "height": 0.45 }]
// Each model is scaled to `height` (scene units: a comic is 0.96 tall), stood on the shelf top and
// lit by its own display light. Hovered, it turns slowly like it's on a turntable.
// "base": true stands it on a small round base. "tap" is what a click does: "web" hops and spins it; "snap" powers
// up, snaps, and turns half of the "web" figures to dust for a few seconds. The page plays the sound of that name.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
// the figures' meshes are Draco-compressed (about a tenth of the size); the decoder comes from the same CDN as three
const draco = new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/');

const TOP = 2.045, Z = 0.14;                             // the top of the shelf cap (build_room.py: cap at y 2.02, 0.05 thick)

const BASE = 0.05;                                       // height of the round base
const SNAP_AT = 1.0, GONE = 2.9, BACK = 5.4, DONE = 6.8; // seconds; sounds/snap.mp3 has its snap at 1.0
const STONES = ['#8b3dff', '#2f7bff', '#ff2b2b', '#ff9a1f', '#2fe06a', '#ffd83d'].map(c => new THREE.Color(c));
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// lets a figure crumble: uDust 0 = whole, 1 = gone, eaten away grain by grain from one side with a glowing edge
function dusty(mat, uDust) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uDust = uDust;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW; uniform float uDust;
      float grain(vec3 p) { return fract(sin(dot(floor(p * 170.), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }`)
      .replace('#include <opaque_fragment>', `if (uDust > 0.) {
        float left = grain(vW) * .6 + (.5 - .5 * sin(vW.y * 9. + vW.x * 5.)) * .4 - uDust * 1.02;
        if (left < 0.) discard;
        outgoingLight = mix(vec3(.9, .35, .08), outgoingLight, smoothstep(0., .08, left));
      }
      #include <opaque_fragment>`);
  };
}

export function makeDisplay(scene, items) {
  const out = { hovered: null, hit: () => null, tap: () => null, update: () => {} };
  if (!items.length) return out;

  // the room was baked without anything lighting the cap's top, so give it a live surface and a light
  const top = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 0.8), new THREE.MeshStandardMaterial({ color: '#2a2a2e', roughness: 0.55, metalness: 0.2 }));
  top.rotation.x = -Math.PI / 2; top.position.set(0, TOP + 0.0005, 0); scene.add(top);
  const key = new THREE.RectAreaLight('#fff1dd', 9, 3.2, 0.25);
  key.position.set(0, 3.05, 0.9); key.lookAt(0, TOP + 0.2, 0.05); scene.add(key);
  const [sc, sx] = (c => [c, c.getContext('2d')])(Object.assign(document.createElement('canvas'), { width: 128, height: 128 }));
  const gr = sx.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  sx.fillStyle = gr; sx.fillRect(0, 0, 128, 128);
  const shadowMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false });

  const baseGeo = new THREE.CylinderGeometry(0.94, 1, BASE, 48), baseMat = new THREE.MeshStandardMaterial({ color: '#17171b', roughness: 0.35, metalness: 0.6 });
  const stone = new THREE.PointLight('#fff', 0, 2.5, 1.6); scene.add(stone); // the stones' light; always there, so no recompile mid-snap
  const flash = Object.assign(document.createElement('div'), { id: 'flash' });
  flash.style.cssText = 'position:fixed;inset:0;background:#fff3dc;opacity:0;pointer-events:none;z-index:5'; document.body.append(flash);

  const groups = [], boxes = [], loader = new GLTFLoader().setDRACOLoader(draco);
  items.forEach((it, i) => {
    const x = it.x ?? (items.length === 1 ? 0.2 : -1.1 + i * 2.2 / (items.length - 1));
    loader.load(it.src, gltf => {
      const model = gltf.scene, size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
      model.scale.setScalar((it.height ?? 0.45) / size.y);
      const b = new THREE.Box3().setFromObject(model), c = b.getCenter(new THREE.Vector3()), lift = it.base ? BASE : 0;
      model.position.set(-c.x, lift - b.min.y, -c.z);    // feet on the shelf, turning about its own middle
      const g = new THREE.Group(), body = new THREE.Group(), w = Math.max(b.max.x - b.min.x, b.max.z - b.min.z); body.add(model); g.add(body);
      if (it.base) { const d = new THREE.Mesh(baseGeo, baseMat); d.scale.set(w * 0.52, 1, w * 0.52); d.position.y = BASE / 2; g.add(d); }
      const uDust = { value: 0 }, mats = new Set();
      model.traverse(o => { if (o.isMesh) mats.add(o.material); });
      for (const m of mats) { if (it.tap === 'web') dusty(m, uDust); else if (it.tap === 'snap') { m.emissive.set('#fff'); m.emissiveMap = m.map; m.emissiveIntensity = 0; } }
      g.position.set(x, TOP, Z); g.rotation.y = it.turn ?? 0;
      const u = g.userData = { name: it.name ?? 'On display', note: it.note, tap: it.tap, base: it.turn ?? 0, spin: 0, t: -1, h: size.y * model.scale.y, body, mats: [...mats], uDust, dust: null };
      if (it.tap === 'web') u.dust = dustOf(g, u);
      // hover and clicks use a plain box, so a turning arm doesn't lose the pointer
      const box = new THREE.Mesh(new THREE.BoxGeometry(w * 0.95, u.h + lift, w * 0.8)); box.position.set(x, TOP + (u.h + lift) / 2, Z); box.visible = false;
      box.userData.display = g; box.updateMatrixWorld(); boxes.push(box);
      const s = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shadowMat);
      s.scale.set(w * 1.4, w, 1); s.rotation.x = -Math.PI / 2; s.position.set(x, TOP + 0.001, Z); scene.add(s);
      scene.add(g); groups.push(g);
    }, undefined, err => console.warn('display model failed to load:', it.src, err));
  });

  function dustOf(g, u) {                                // grains start on the figure's own surface
    const from = [], v = new THREE.Vector3(); g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert();
    u.body.traverse(o => {
      if (!o.isMesh) return;
      const pos = o.geometry.attributes.position, step = Math.max(1, Math.floor(pos.count / 260));
      for (let i = 0; i < pos.count && from.length < 2700; i += step) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).applyMatrix4(inv); from.push(v.x, v.y, v.z); }
    });
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(from), 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#c2a184', size: 0.016, transparent: true, opacity: 0, depthWrite: false }));
    pts.visible = false; pts.frustumCulled = false; g.add(pts);
    return { pts, from, rnd: from.map(() => Math.random()) };
  }
  function blow({ pts, from, rnd }, k, turn) {           // k 0..1: drift off to the right and up; turn = the group's angle
    const p = pts.geometry.attributes.position, cx = Math.cos(turn), sz = Math.sin(turn);
    for (let i = 0; i < from.length; i += 3) {
      const t = Math.max(0, k * 1.5 - rnd[i] * 0.5), wind = t * t * (0.5 + rnd[i + 1] * 0.7);
      p.array[i] = from[i] + wind * cx + (rnd[i + 2] - 0.5) * t * 0.15;
      p.array[i + 1] = from[i + 1] + t * (rnd[i + 2] * 0.35 - 0.05) + Math.sin(t * 6 + rnd[i] * 6) * 0.015;
      p.array[i + 2] = from[i + 2] + wind * sz + (rnd[i] - 0.5) * t * 0.15;
    }
    p.needsUpdate = true; pts.material.opacity = Math.min(1, k * 6) * (1 - k) ** 0.8; pts.visible = k > 0 && k < 1;
  }

  let snap = null;                                       // { g, t, gone: [figures] } while a snap plays
  out.hit = ray => ray.intersectObjects(boxes)[0]?.object.userData.display ?? null;
  out.tap = g => {                                       // returns the sound to play, or null if it's already busy
    const u = g.userData;
    if (u.tap === 'snap' && !snap) {
      const all = groups.filter(o => o.userData.dust).sort(() => Math.random() - 0.5);
      snap = { g, t: 0, gone: all.slice(0, Math.ceil(all.length / 2)) }; return 'snap';
    }
    if (u.tap === 'web' && u.t < 0 && !u.uDust.value) { u.t = 0; return 'web'; }
    return null;
  };
  const ramp = (t, a, b) => THREE.MathUtils.clamp((t - a) / (b - a), 0, 1);
  function runSnap(dt) {
    const { g, gone } = snap, u = g.userData, t = snap.t += dt, power = t < SNAP_AT ? ramp(t, 0, SNAP_AT) ** 2 : 1 - ramp(t, SNAP_AT + 0.1, 2.4);
    for (const m of u.mats) m.emissiveIntensity = power * 0.55;
    const n = t * 6, i = Math.floor(n) % 6;              // through the six stones in the second before the snap, then gold
    if (t < SNAP_AT) stone.color.lerpColors(STONES[i], STONES[(i + 1) % 6], n % 1); else stone.color.copy(STONES[5]);
    stone.intensity = power * 4; stone.position.set(g.position.x, TOP + u.h * 0.75, Z + 0.45);
    u.body.position.x = t < SNAP_AT && !calm.matches ? Math.sin(t * 90) * 0.004 * power : 0;
    flash.style.opacity = t < SNAP_AT || calm.matches ? 0 : 0.6 * (1 - ramp(t, SNAP_AT, SNAP_AT + 0.7)) ** 2;
    for (const f of gone) {
      const k = ramp(t, SNAP_AT + 0.25, GONE), d = f.userData;
      d.uDust.value = t < BACK ? k : 1 - ramp(t, BACK, DONE); blow(d.dust, k, f.rotation.y);
    }
    if (t >= DONE) { snap = null; stone.intensity = 0; flash.style.opacity = 0; }
  }
  out.update = dt => {
    if (snap) runSnap(dt);
    for (const g of groups) {
      const u = g.userData; let extra = 0;
      if (u.t >= 0) {                                    // a tapped Spider-Man: hop, with one full turn
        u.t += dt; const k = ramp(u.t, 0, 0.75);
        u.body.position.y = calm.matches ? 0 : Math.sin(k * Math.PI) * 0.14; extra = calm.matches ? 0 : (1 - (1 - k) ** 3) * Math.PI * 2;
        if (k === 1) { u.t = -1; extra = 0; }
      }
      if (g === out.hovered && !u.uDust.value && g !== snap?.g) u.spin += dt * 0.9;
      else u.spin = THREE.MathUtils.damp(u.spin, Math.round(u.spin / (Math.PI * 2)) * Math.PI * 2, 3, dt); // settle facing front
      g.rotation.y = u.base + u.spin + extra;
    }
  };
  return out;
}
