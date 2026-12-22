// Checks api/scan.js without spending anything: the AI Gateway is faked. Run: node tools/scan.test.mjs
import assert from 'node:assert/strict';
const calls = []; let reply = [];
globalThis.fetch = async (url, o) => { calls.push({ url: String(url), headers: new Headers(o.headers), body: JSON.parse(o.body) }); const [status, body] = reply.shift(); return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }); };
console.error = () => {};
const { POST } = await import('../api/scan.js');
const image = 'data:image/jpeg;base64,/9j/4AAQ', post = (body, pass = 'a long passcode', h = {}) => POST(new Request('http://x/api/scan', { method: 'POST', body: JSON.stringify(body), headers: { 'x-passcode': encodeURIComponent(pass), 'x-vercel-oidc-token': 'tok', ...h } }));
const answer = { isComic: true, title: 'Saga', edition: 'Vol. 1', publisher: 'Image', year: '2012', writer: 'Brian K. Vaughan', artist: 'Fiona Staples', sure: 'sure', otherGuesses: [], verdict: 'get it', why: 'w', about: 'a', price: 'p', startHere: 's', fit: 'f', owned: null, sources: ['https://real.example/saga', 'https://invented.example/'] };
const msg = (content, stop_reason) => [200, { id: 'm', type: 'message', role: 'assistant', model: 'x', content, stop_reason, usage: { input_tokens: 1, output_tokens: 1 } }];
const found = { type: 'web_search_tool_result', tool_use_id: 't', content: [{ type: 'web_search_result', url: 'https://real.example/saga', title: 'Saga', encrypted_content: 'x' }] };

assert.equal((await post({ image })).status, 503, 'off until a passcode is set');
process.env.SCAN_PASSCODE = 'a long passcode';
assert.equal((await post({ image }, 'nope')).status, 401);
assert.equal((await post({ image }, '')).status, 401);
for (const bad of [{}, { image: 'https://x/a.jpg' }, { image: 'data:image/png;base64,AAAA' }, { image: 'data:image/jpeg;base64,' + 'A'.repeat(3e6 + 4) }]) assert.equal((await post(bad)).status, 400);
assert.equal(calls.length, 0, 'nothing refused above may reach the paid AI');

reply = [msg([found], 'pause_turn'), msg([{ type: 'text', text: 'Let me check.' }, { type: 'text', text: JSON.stringify(answer) }], 'end_turn')];
const r = await post({ image, price: 500, was: 1000, question: 'good?', shelf: '- Batman: Hush' }), a = await r.json();
assert.equal(r.status, 200); assert.equal(a.title, 'Saga');
assert.deepEqual(a.sources, ['https://real.example/saga'], 'links the search never returned are dropped');
assert.equal(calls.length, 2, 'a paused search is resumed'); assert.equal(calls[1].body.messages.length, 2);
assert.equal(calls[0].url, 'https://ai-gateway.vercel.sh/v1/messages'); assert.equal(calls[0].headers.get('authorization'), 'Bearer tok');
const sent = calls[0].body.messages[0].content[1].text; for (const t of ['₱500', '₱1000', 'good?', 'Batman: Hush']) assert.ok(sent.includes(t), t);

reply = [[402, { type: 'error', error: { type: 'x', message: 'no credit' } }]]; assert.equal((await post({ image })).status, 402);
reply = [msg([], 'refusal')]; assert.equal((await post({ image })).status, 502);
reply = [msg([{ type: 'text', text: '{"half' }], 'end_turn')]; assert.equal((await post({ image })).status, 502);
console.log('scan.js: all checks passed');
