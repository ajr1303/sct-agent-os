// The Live page works out where the lead, the three source boxes and every agent card go.
// This checks that picture for teams of several sizes and screen shapes: nothing overlaps,
// nothing falls outside it, every agent has a line, and the column count adapts to the space.
//
// Run:  node tests/test_live_layout.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'plugins', 'suburban-live', 'dashboard', 'dist', 'index.js'), 'utf8');
const a = src.indexOf('    var CW = 214'), b = src.indexOf('    function Live() {');
assert(a > 0 && b > a, 'layout code not found in the page bundle');
const { liveLayout, CW, CH, HUB } = new Function('ACCENT', 'AMBER', src.slice(a, b) + '\nreturn { liveLayout: liveLayout, CW: CW, CH: CH, HUB: HUB };')('#0ff', '#fa0');

const team = (n, states) => Array.from({ length: n }, (_, i) => ({ id: 'a' + i, name: 'Agent ' + i, state: (states && states[i]) || 'idle' }));
function boxes(L) {
  const out = L.cards.map(c => ({ n: c.a.id, x: c.x, y: c.y, w: CW, h: CH }));
  out.push({ n: 'hub', x: L.hub.x, y: L.hub.y, w: HUB, h: HUB });
  Object.keys(L.at).forEach(k => out.push({ n: k, x: L.at[k].x, y: L.at[k].y, w: L.at[k].w, h: L.at[k].h }));
  return out;
}
function check(label, d, t, vw, vh) {
  const L = liveLayout(d, t, vw, vh), bs = boxes(L);
  for (let i = 0; i < bs.length; i++) {
    const p = bs[i];
    assert(p.x >= -0.5 && p.y >= -0.5 && p.x + p.w <= L.w + 0.5 && p.y + p.h <= L.h + 0.5, label + ': ' + p.n + ' is outside the picture');
    for (let j = i + 1; j < bs.length; j++) { const q = bs[j];
      assert(!(p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h), label + ': ' + p.n + ' overlaps ' + q.n); }
  }
  assert.strictEqual(L.cards.length, t.length, label + ': a card is missing');
  const agentLines = L.lit.concat(L.faint).filter(l => / H[-\d.]+ V[-\d.]+$/.test(l.d)).length;
  assert.strictEqual(agentLines, t.length, label + ': not every agent has a line from the lead (' + agentLines + ')');
  L.lit.concat(L.faint).forEach(l => assert(!/NaN|undefined/.test(l.d), label + ': a line is malformed'));
  // No line into a card crosses another card: it runs in the gap above the row, then drops in.
  L.cards.forEach(c => L.cards.forEach(o => assert(!(c.above > o.y && c.above < o.y + CH), label + ': a line runs through a card')));
  return L;
}
const full = { automations: { active: 3, recent: true }, needs: { count: 2 }, inbound: { title: 'x' } };
const bare = { needs: { count: 0 } };

let wide = check('1 22 on a wide screen', full, team(22, { 0: 'waiting', 4: 'working', 9: 'stuck' }), 1900, 600);
let tall = check('1 22 on a tall window', full, team(22), 900, 1200);
assert(wide.cols > tall.cols, 'columns do not adapt: ' + wide.cols + ' vs ' + tall.cols);
console.log('1 22 agents: ' + wide.cols + ' columns on a wide screen, ' + tall.cols + ' in a tall window; nothing overlaps');

assert.strictEqual(wide.lit.filter(l => l.c === '#fa0').length, 1, 'the waiting agent has no amber line');
assert.strictEqual(wide.lit.filter(l => l.c === '#0ff' && / V[-\d.]+$/.test(l.d)).length, 1, 'the working agent has no lit line');
assert.strictEqual(check('2 quiet', bare, team(22), 1900, 600).lit.length, 0);
console.log('2 a working agent lights one line, a waiting one sends amber back, a quiet team lights none');

[0, 1, 2, 5, 13, 60, 200].forEach(n => { check('3 ' + n + ' agents', full, team(n), 1700, 620); check('3 ' + n + ' agents, bare', bare, team(n), 1300, 500); });
console.log('3 teams of 0, 1, 2, 5, 13, 60 and 200: all drawn, with and without the source boxes');
console.log('ALL OK');
