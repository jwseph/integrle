const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
function setup() {
  const nodes = {};
  const frames = [];
  const timers = new Map();
  let timerId = 0;
  const context = {
    document: {
      getElementById: id => nodes[id] ||= {
        setAttribute() {}, addEventListener() {},
        classList: { add() { nodes[id].hidden = false; }, remove() { nodes[id].hidden = true; } }
      },
      body: { setAttribute() {} }
    },
    setTimeout: fn => { timers.set(++timerId, fn); return timerId; },
    clearTimeout: id => timers.delete(id),
    requestAnimationFrame: fn => frames.push(fn),
    addEventListener() {}, location: { reload() {} }
  };
  context.window = context;
  vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname, '../loading.js'), 'utf8'), context);
  return { loading: context.integrleLoading, nodes, timers, paint() { while (frames.length) frames.shift()(); } };
}
test('loading waits only for the graph, ignoring stale completions', () => {
  const h = setup();
  const old = h.loading.begin();
  const current = h.loading.begin();
  h.loading.finish(current);
  h.paint();
  assert.equal(h.nodes.problemLoading.hidden, true);
  h.loading.finish(old);
  h.loading.accountReady();
  h.paint();
  assert.equal(h.nodes.problemLoading.hidden, true);
  const next = h.loading.begin();
  h.loading.finish(current);
  h.paint();
  assert.equal(h.nodes.problemLoading.hidden, false);
  h.loading.finish(next);
  h.paint();
  assert.equal(h.nodes.problemLoading.hidden, true);
});
test('a stalled load offers retry instead of spinning forever', () => {
  const h = setup();
  for (const fn of [...h.timers.values()]) fn();
  assert.equal(h.nodes.loadingIcon.hidden, true);
  assert.equal(h.nodes.loadingRetry.hidden, false);
  h.loading.begin();
  assert.equal(h.nodes.loadingIcon.hidden, false);
  assert.equal(h.nodes.loadingRetry.hidden, true);
});

test('slow account sync does not turn a ready calculator into a load failure', () => {
  const h = setup();
  const token = h.loading.begin();
  h.loading.finish(token);
  for (const fn of [...h.timers.values()]) fn();
  h.paint();
  assert.equal(h.nodes.problemLoading.hidden, true);
  assert.equal(h.nodes.loadingRetry.hidden, true);
});
