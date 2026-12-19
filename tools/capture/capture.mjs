// Film the real app frame by frame on a virtual clock, so footage is smooth however slow the GPU is.
// node capture.mjs <outDir> [probeFrames...]   (probe: only save those frames, to read coordinates)
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const OUT = process.argv[2], PROBE = process.argv.slice(3).map(Number);
const FPS = 30, W = 1920, H = 1080;
fs.mkdirSync(OUT, { recursive: true });

// time is virtual: performance.now, rAF and setTimeout only move when we step
const CLOCK = `(() => {
  let now = 0, id = 0; const raf = [], timers = [];
  performance.now = () => now;
  window.requestAnimationFrame = cb => { raf.push(cb); return ++id; };
  window.cancelAnimationFrame = () => {};
  window.setTimeout = (cb, ms = 0, ...a) => { timers.push({ id: ++id, at: now + ms, cb: () => cb(...a) }); return id; };
  window.clearTimeout = i => { const k = timers.findIndex(t => t.id === i); if (k >= 0) timers.splice(k, 1); };
  window.__step = ms => {
    now += ms; timers.sort((a, b) => a.at - b.at);
    while (timers.length && timers[0].at <= now) timers.shift().cb();
    raf.splice(0).forEach(cb => cb(now));
  };
  // a visible cursor, since screenshots don't include the real one
  addEventListener('DOMContentLoaded', () => {
    const c = document.createElement('div'); c.id = '__cursor';
    c.innerHTML = '<svg width="44" height="44" viewBox="0 0 24 24"><path d="M4 2l15 11-6.5 1.2L16 21l-3 1.4-3.4-6.6L4 20z" fill="#fff" stroke="#111" stroke-width="1.3" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: 'fixed', left: 0, top: 0, zIndex: 99, pointerEvents: 'none', opacity: 0, transition: 'none', filter: 'drop-shadow(0 3px 6px rgba(0,0,0,.5))' });
    document.body.append(c);
  });
  window.__ev = (type, x, y, o = {}) => {
    const cv = document.querySelector('canvas'), E = type === 'click' ? MouseEvent : PointerEvent;
    cv.dispatchEvent(new E(type, { clientX: x, clientY: y, bubbles: true, buttons: o.buttons ?? 0, movementX: o.mx ?? 0, movementY: o.my ?? 0 }));
  };
  // page controls (tracker, search, menu): where they are, click them, type into them
  window.__at = sel => { const b = document.querySelector(sel).getBoundingClientRect(); return { x: b.left + Math.min(b.width / 2, 14), y: b.top + b.height / 2 }; };
  window.__dom = sel => document.querySelector(sel).click();
  window.__type = (sel, s) => { const e = document.querySelector(sel); e.focus(); e.value = s; e.dispatchEvent(new Event('input', { bubbles: true })); };
  window.__cursor = (x, y, a, down) => { const c = document.getElementById('__cursor'); c.style.transform = 'translate(' + (x - 6) + 'px,' + (y - 4) + 'px) scale(' + (down ? 0.88 : 1) + ')'; c.style.opacity = a; };
})();`;

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME, // path to a local Chrome / Chromium
  headless: true, dumpio: !!process.env.DUMP, defaultViewport: { width: W, height: H },
  args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-angle=d3d11', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage();
page.on('console', m => m.type() === 'error' && console.log('page error:', m.text()));
page.on('pageerror', e => console.log('page exception:', e.message));
await page.evaluateOnNewDocument(CLOCK);
await page.goto('http://localhost:5174/', { waitUntil: 'networkidle0' });
await new Promise(r => setTimeout(r, 4000));            // real time: room.glb, covers, sounds arrive

// ---- the shot, as actions on frames. cursor eases between points; drags send movementX/Y.
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
const P = JSON.parse(fs.readFileSync(new URL('./points.json', import.meta.url)));   // screen coordinates
let cur = { x: W + 60, y: H * 0.7 }, alpha = 0, down = false;
const plan = [];                                         // [frame, fn(frameInSeg, len)]
let f = 0;
const hold = n => { f += n; };
const show = (a, n = 8) => { const s = f, a0 = alpha; plan.push([s, n, k => { alpha = a0 + (a - a0) * k; }]); f += n; };
const move = (to, n, drag = false) => {
  const s = f; let from, last;
  plan.push([s, n, async (k, i) => {
    if (i === 0) { from = { ...cur }; last = { ...cur }; if (typeof to === 'string') to = await page.evaluate(sel => __at(sel), to); }
    const e = ease(k); cur = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e };
    return ['pointermove', cur.x, cur.y, { buttons: drag ? 1 : 0, mx: cur.x - last.x, my: cur.y - last.y }, (last = { ...cur })];
  }]); f += n;
};
const press = () => plan.push([f, 1, () => { down = true; return ['pointerdown', cur.x, cur.y, { buttons: 1 }]; }]);
const release = (click) => { plan.push([f, 1, () => { down = false; return ['pointerup', cur.x, cur.y]; }]); if (click) plan.push([f, 1, () => ['click', cur.x, cur.y]]); };
const click = () => { press(); hold(3); release(true); hold(1); };
const key = k => plan.push([f, 1, () => ({ key: k })]);
const tap = sel => { plan.push([f, 1, () => { down = true; }]); hold(3); plan.push([f, 1, () => { down = false; return { dom: sel }; }]); hold(1); };
const type = (sel, text, per = 3) => { for (let i = 1; i <= text.length; i++) { plan.push([f, 1, () => ({ type: [sel, text.slice(0, i)] })]); hold(per); } };

hold(140);                                               // intro dolly
show(1); move(P.orbitA, 24);                             // look around the shelf
press(); move(P.orbitB, 40, true); move(P.orbitA, 34, true); release(false); hold(24);
move(P.wolverine, 30); hold(36);                         // hover: it slides out
click(); hold(30);                                       // take it
move(P.spinA, 14); press(); move(P.spinB, 60, true); move(P.spinC, 40, true); release(false); hold(18);
move(P.held, 16); click(); hold(100);                    // open: the cover turns
move(P.rightPage, 18); click(); hold(80);                // flip to the issues
move('#now', 26); tap('#now'); hold(14);                 // reading it: the ribbon bookmark
for (const k of [1, 2, 3]) { move(`#issueList li:nth-child(${k}) input`, 12); tap(`#issueList li:nth-child(${k}) input`); hold(10); } // ticks on the issue pages
hold(30); show(0, 10); key('Escape'); hold(50);          // put it back: ribbon down the spine
show(1, 8); move('#q', 28); tap('#q'); type('#q', 'batman'); hold(56);  // search: the Batman books step forward
plan.push([f, 1, () => ({ type: ['#q', ''] })]); hold(16);
move('#lights', 30); tap('#lights'); hold(10);           // lights off: the cursor is a torch
move(P.orbitB, 40); move(P.wolverine, 34); move(P.gauntlet, 36); hold(14);
move('#lights', 26); tap('#lights'); hold(20);
move(P.plaque, 34); hold(26); click(); hold(70);         // the plaque opens your stats
move('#stats .go', 24); tap('#stats .go'); hold(16);
move(P.gauntlet, 30); hold(64);                          // the wishlist, locked
const TOTAL = PROBE.length ? Math.max(...PROBE) + 1 : f;
console.log('frames', TOTAL, 'seconds', (TOTAL / FPS).toFixed(1));

const events = [];
for (let n = 0; n < TOTAL; n++) {
  for (const [s, len, fn] of plan) {
    if (n < s || n >= s + len) continue;
    const r = await fn(len === 1 ? 1 : (n - s + 1) / len, n - s);
    if (r?.dom) { await page.evaluate(sel => __dom(sel), r.dom); events.push([n, 'click']); }
    else if (r?.type) await page.evaluate((sel, t) => __type(sel, t), ...r.type);
    else if (r?.key) { await page.evaluate(k => dispatchEvent(new KeyboardEvent('keydown', { key: k })), r.key); events.push([n, 'key']); }
    else if (r) { await page.evaluate((t, x, y, o) => __ev(t, x, y, o), r[0], r[1], r[2], r[3] ?? {}); if (r[0] === 'click') { events.push([n, 'click']); console.log('click', n, r[1].toFixed(0), r[2].toFixed(0), await page.evaluate(() => document.body.className + '/' + document.querySelector('#caption h3').textContent + '/' + getComputedStyle(document.querySelector('#caption')).opacity)); } }
  }
  await page.evaluate((x, y, a, d) => { __cursor(x, y, a, d); __step(1000 / 30); }, cur.x, cur.y, alpha, down);
  if (!PROBE.length || PROBE.includes(n)) await page.screenshot({ path: `${OUT}/${String(n).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 92 });
  if (n % 60 === 0) console.log('frame', n);
}
fs.writeFileSync(`${OUT}/events.json`, JSON.stringify(events));
await browser.close();
