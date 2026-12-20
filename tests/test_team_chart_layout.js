// The team chart works out where every card goes. This checks the layout itself, on teams of
// several shapes: everyone is placed exactly once, no two cards share space, a folded team is
// hidden (not scattered as loose cards), a reporting loop cannot hang it, and the phone layout
// stays narrow enough to read at full size.
//
// Run:  node tests/test_team_chart_layout.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'plugins', 'suburban-orchestration', 'dashboard', 'dist', 'index.js'), 'utf8');
const a = src.indexOf('    var NW = 188'), b = src.indexOf('    function OrgChart(props) {');
assert(a > 0 && b > a, 'layout code not found in the page bundle');
const part = src.slice(a, b).replace(/\n {4}function Droid\(props\)[\s\S]*?\n {4}}\n/, '\n');
const { chartLayout, NW, NH } = new Function('h', part + '\nreturn { chartLayout: chartLayout, NW: NW, NH: NH };')(() => null);

const A = (id, boss) => ({ id, name: 'Agent ' + id, role: 'general', status: 'idle', reports_to: boss || null });
function overlaps(nodes) {
  let n = 0;
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
    const p = nodes[i], q = nodes[j];
    if (p.x < q.x + NW && q.x < p.x + NW && p.y < q.y + NH && q.y < p.y + NH) n++;
  }
  return n;
}
function check(label, list, closed, narrow, expectShown) {
  const L = chartLayout(list, closed || {}, !!narrow), ids = L.nodes.map(n => n.a.id);
  assert.strictEqual(new Set(ids).size, ids.length, label + ': an agent was placed twice');
  assert.strictEqual(ids.length, expectShown === undefined ? list.length : expectShown, label + ': wrong number of cards (' + ids.length + ')');
  assert.strictEqual(overlaps(L.nodes), 0, label + ': cards overlap');
  L.nodes.forEach(n => assert(n.x >= 0 && n.y >= 0 && n.x + NW <= L.w + 0.5 && n.y + NH <= L.h + 0.5, label + ': a card is outside the chart'));
  assert(L.lines.every(d => /^M[-\d.]+ [-\d.]+[HV][-\d.]+$/.test(d)), label + ': a connector is malformed');
  return L;
}

// A company shaped like a real one: a lead, three managers, one of them with a manager under them.
const team = [A('ceo'), A('cto', 'ceo'), A('gc', 'ceo'), A('cfo', 'ceo'), A('solo1', 'ceo'), A('solo2', 'ceo'),
  A('it', 'cto'), A('social', 'cto')];
for (let i = 0; i < 8; i++) team.push(A('eng' + i, 'it'));
for (let i = 0; i < 3; i++) team.push(A('law' + i, 'gc'));
for (let i = 0; i < 4; i++) team.push(A('fin' + i, 'cfo'));
let L = check('1 whole team', team);
console.log('1 a 23-agent team: every card placed once, none overlapping (' + Math.round(L.w) + ' x ' + Math.round(L.h) + ')');
assert(L.w < 23 * NW / 2, 'the chart is not compact: ' + L.w);
console.log('2 it is less than half as wide as 23 cards in a row');

L = check('3 folded', team, { it: 1 }, false, 15);
assert.strictEqual(L.at.it.closed, true); assert.strictEqual(L.at.it.n, 8);
L = check('3 folded twice', team, { cto: 1, gc: 1 }, false, 10);
console.log('3 folding a team hides it and its sub-teams, and nothing is left as a loose card');

L = check('4 phone', team, {}, true);
assert(L.w <= NW + 4 * 30, 'phone layout too wide: ' + L.w);
check('4 phone folded', team, { cto: 1 }, true, 13);
console.log('4 phone layout: one indented list, ' + Math.round(L.w) + ' wide');

// Odd shapes that must not break it.
check('5 one agent', [A('only')]);
check('5 flat', [A('a'), A('b'), A('c'), A('d')]);
check('5 unknown manager', [A('a', 'gone'), A('b', 'a')]);
check('5 self', [A('a', 'a'), A('b', 'a')]);
check('5 loop', [A('a', 'b'), A('b', 'a'), A('c', 'a')]);
check('5 loop phone', [A('a', 'b'), A('b', 'a'), A('c', 'a')], {}, true);
check('5 loop + team', team.concat([A('x', 'y'), A('y', 'x')]));
const big = [A('r')]; for (let i = 0; i < 199; i++) big.push(A('n' + i, i < 9 ? 'r' : 'n' + (i % 9)));
check('5 200 agents', big); check('5 200 agents phone', big, {}, true);
const deep = [A('d0')]; for (let i = 1; i < 40; i++) deep.push(A('d' + i, 'd' + (i - 1)));
check('5 chain of 40', deep);
console.log('5 one agent, no managers, a missing manager, reporting loops, 200 agents, a chain of 40: all drawn');
console.log('ALL OK');
