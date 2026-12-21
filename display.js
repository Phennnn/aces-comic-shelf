// The display spot on top of the shelf: real 3D models (.glb) listed in display.json, e.g.
//   [{ "src": "models/infinity-gauntlet.glb", "name": "Infinity Gauntlet", "note": "Marvel Legends", "height": 0.45 }]
// Each model is scaled to `height` (scene units: a comic is 0.96 tall), stood on the shelf top and
// lit by its own display light. Hovered, it turns slowly like it's on a turntable.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
// the figures' meshes are Draco-compressed (about a tenth of the size); the decoder comes from the same CDN as three
const draco = new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/');

const TOP = 2.045, Z = 0.06;                             // the top of the shelf cap (build_room.py: cap at y 2.02, 0.05 thick)

export function makeDisplay(scene, items) {
  const out = { hovered: null, hit: () => null, update: () => {} };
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

  const groups = [], meshes = [], loader = new GLTFLoader().setDRACOLoader(draco);
  items.forEach((it, i) => {
    const x = it.x ?? (items.length === 1 ? 0.2 : -1.1 + i * 2.2 / (items.length - 1));
    loader.load(it.src, gltf => {
      const model = gltf.scene, size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
      model.scale.setScalar((it.height ?? 0.45) / size.y);
      const b = new THREE.Box3().setFromObject(model), c = b.getCenter(new THREE.Vector3());
      model.position.set(-c.x, -b.min.y, -c.z);          // feet on the shelf, turning about its own middle
      const g = new THREE.Group(); g.add(model);
      g.position.set(x, TOP, Z); g.rotation.y = it.turn ?? 0;
      g.userData = { name: it.name ?? 'On display', note: it.note, base: it.turn ?? 0, spin: 0 };
      g.traverse(o => { if (o.isMesh) { o.userData.display = g; meshes.push(o); } });
      const s = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shadowMat);
      const w = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) * 1.4;
      s.scale.set(w, w * 0.7, 1); s.rotation.x = -Math.PI / 2; s.position.set(x, TOP + 0.001, Z); scene.add(s);
      scene.add(g); groups.push(g);
    }, undefined, err => console.warn('display model failed to load:', it.src, err));
  });

  out.hit = ray => ray.intersectObjects(meshes)[0]?.object.userData.display ?? null;
  out.update = dt => {
    for (const g of groups) {
      const u = g.userData;
      if (g === out.hovered) u.spin += dt * 0.9;
      else u.spin = THREE.MathUtils.damp(u.spin, Math.round(u.spin / (Math.PI * 2)) * Math.PI * 2, 3, dt); // settle facing front
      g.rotation.y = u.base + u.spin;
    }
  };
  return out;
}
