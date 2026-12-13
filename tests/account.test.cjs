const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const tick = () => new Promise(resolve => setImmediate(resolve));

function setup() {
  const stored = new Map();
  const elements = {};
  const events = {};
  const records = {};
  const writes = [];
  let authChanged;
  let pendingRead;
  const day = new Date().toLocaleDateString('en-CA');
  const context = {
    console, Date, Event, Object, JSON,
    setTimeout: fn => { queueMicrotask(fn); return 1; }, clearTimeout() {},
    localStorage: {
      getItem: key => stored.get(key) ?? null,
      setItem: (key, value) => stored.set(key, value)
    },
    document: {
      visibilityState: 'visible',
      addEventListener() {},
      getElementById: id => elements[id] ||= { addEventListener(name, fn) { this[name] = fn; } }
    },
    initializeApp: () => ({}), getAuth: () => ({}), getDatabase: () => ({}),
    GoogleAuthProvider: class {},
    onAuthStateChanged: (_, fn) => { authChanged = fn; },
    signInWithPopup: async () => {}, signOut: async () => authChanged(null),
    ref: (_, location) => location,
    get: async location => {
      if (pendingRead) { const wait = pendingRead; pendingRead = null; await wait; }
      return { val: () => {
        if (records[location]) return records[location];
        const result = {};
        for (const [path, value] of Object.entries(records)) {
          if (!path.startsWith(location + '/')) continue;
          const parts = path.slice(location.length + 1).split('/');
          let target = result;
          for (const part of parts.slice(0, -1)) target = target[part] ||= {};
          target[parts.at(-1)] = value;
        }
        return result;
      } };
    },
    update: async (location, value) => {
      writes.push({ location, value });
      records[location] = { ...records[location], ...value };
    },
    runTransaction: async (location, fn) => {
      records[location] = fn(records[location] || null);
      return { snapshot: { val: () => records[location] } };
    },
    applyDarkTheme() {},
    getStatisticsArray() {}, loadDay() {}, integrleActiveDay: () => day,
    addEventListener: (name, fn) => { events[name] = fn; },
    dispatchEvent: event => events[event.type]?.(event)
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(read('progress.js'), context);
  vm.runInContext(read('account.js').replace(/^import .*;\r?\n/gm, ''), context);
  return {
    context, day, records, writes, stored, elements,
    select: uid => authChanged(uid ? { uid, displayName: uid } : null),
    pause: () => { let resume; pendingRead = new Promise(resolve => { resume = resolve; }); return resume; }
  };
}

test('a cloud read finishing during input cannot reset the live editor', async () => {
  const h = setup();
  const resume = h.pause();
  h.records['integrle/users/alice/expressionsByDay/' + h.day] = {
    value: JSON.stringify([{ id: 'user', latex: 'F(x)=x' }]), updatedAt: 1
  };
  h.select('alice');
  let resets = 0;
  h.context.loadDay = () => { resets++; };
  h.context.integrleEditingDay = () => h.day;
  resume();
  await tick();
  assert.equal(resets, 0);
  assert.equal(h.context.integrleProgress.read('expressionsByDay')[h.day][0].latex, 'F(x)=x');
});

test('guest progress merges automatically on sign-in', async () => {
  const h = setup();
  const progress = h.context.integrleProgress;
  progress.write('daysCompleted', { [h.day]: true });
  h.select('alice'); await tick();
  assert.equal(progress.read('daysCompleted')[h.day], true);
  assert.equal(h.records['integrle/users/alice/daysCompleted'][h.day], true);
  h.select('bob'); await tick();
  assert.equal(progress.read('daysCompleted')[h.day], true);
  assert.equal(h.records['integrle/users/bob/daysCompleted'][h.day], true);
  h.select(null);
  assert.equal(progress.read('daysCompleted')[h.day], true);
});

test('an older cached progress script does not break restored sign-in', async () => {
  const h = setup();
  delete h.context.integrleProgress.currentUser;
  h.records['integrle/users/alice/daysCompleted'] = { [h.day]: true };
  h.select('alice'); await tick();
  assert.equal(h.elements.googleSignIn.disabled, false);
  assert.equal(h.elements.googleSignIn.textContent, 'Sign out');
  assert.equal(h.context.integrleProgress.read('daysCompleted')[h.day], true);
});

test('remote and local completions merge, with only missing days uploaded', async () => {
  const h = setup();
  const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
  const previous = yesterday.toLocaleDateString('en-CA');
  h.stored.set('integrle:alice:daysCompleted', JSON.stringify({ [h.day]: true }));
  h.records['integrle/users/alice/daysCompleted'] = { [previous]: true };
  h.select('alice'); await tick();
  assert.equal(h.context.integrleProgress.read('daysCompleted')[previous], true);
  assert.deepEqual(Object.keys(h.writes[0].value), [h.day]);
  const count = h.writes.length;
  h.context.integrleProgress.write('daysCompleted', h.context.integrleProgress.read('daysCompleted'));
  await tick();
  assert.equal(h.writes.length, count);
});

test('a delayed read from a previous account cannot leak into the next account', async () => {
  const h = setup();
  h.records['integrle/users/alice/daysCompleted'] = { [h.day]: true };
  const resume = h.pause();
  h.select('alice');
  h.select('bob');
  resume(); await tick(); await tick();
  assert.equal(h.context.integrleProgress.read('daysCompleted')[h.day], undefined);
  assert.equal(h.writes.length, 0);
});

test('How to Play opens automatically only once, while the manual button remains', () => {
  const html = read('index.html');
  const block = html.match(/    if \(isTodayInLocalStorage\(\)\) \{[\s\S]*?\n    \}\r?$/m)[0];
  const stored = new Map();
  let shown = 0;
  const context = {
    isTodayInLocalStorage: () => false,
    $: () => ({ modal: () => shown++ }),
    localStorage: { getItem: key => stored.get(key), setItem: (key, value) => stored.set(key, value) }
  };
  context.integrleProgress = { saveRecord() {} };
  vm.runInNewContext(block, context);
  vm.runInNewContext(block, context);
  assert.equal(shown, 1);
  assert.match(html, /data-target="#howToPlayModalScrollable"/);
});

test('inline application scripts parse', () => {
  for (const [, attributes, source] of read('index.html').matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (!attributes.includes('application/ld+json')) new vm.Script(source);
  }
});

test('draft calculator state and preferences sync and restore on another device', async () => {
  const first = setup();
  first.select('alice'); await tick();
  const state = { version: 11, expressions: { list: [{ id: 'user', latex: 'x^2' }] }, graph: { viewport: { xmin: -5, xmax: 5, ymin: -5, ymax: 5 } } };
  first.context.integrleProgress.saveRecord(`expressionsByDay/${first.day}`, state);
  first.context.integrleProgress.saveRecord('preferences/darkTheme', true);
  first.context.integrleProgress.saveRecord('preferences/howToPlaySeen', true);
  await tick(); await tick();
  const second = setup();
  Object.assign(second.records, first.records);
  second.select('alice'); await tick();
  assert.deepEqual(JSON.parse(JSON.stringify(second.context.integrleProgress.read('expressionsByDay')[first.day])), state);
  assert.equal(second.stored.get('integrle:alice:darkTheme'), 'true');
  assert.equal(second.stored.get('integrle:howToPlaySeen'), 'true');
  second.select('bob'); await tick();
  assert.equal(second.context.integrleProgress.read('expressionsByDay')[first.day], undefined);
  assert.equal(second.stored.get('integrle:bob:darkTheme'), undefined);
});

test('an older cached draft cannot overwrite a newer remote edit', async () => {
  const h = setup();
  const path = `expressionsByDay/${h.day}`;
  const old = { value: JSON.stringify([{ id: 'user', latex: 'x' }]), updatedAt: 10 };
  const latest = { value: JSON.stringify([{ id: 'user', latex: 'x^2' }]), updatedAt: 20 };
  h.stored.set('integrle:alice:syncRecords', JSON.stringify({ [path]: old }));
  h.records[`integrle/users/alice/${path}`] = latest;
  h.select('alice'); await tick();
  assert.equal(h.context.integrleProgress.read('syncRecords')[path].value, latest.value);
  assert.equal(h.records[`integrle/users/alice/${path}`].value, latest.value);
});

test('completed answers beat newer drafts in either merge direction', async () => {
  for (const guestCompleted of [true, false]) {
    const h = setup();
    const path = `expressionsByDay/${h.day}`;
    const completed = { value: JSON.stringify([{ id: 'user', latex: 'F(x)=x^2' }]), updatedAt: 10 };
    const draft = { value: JSON.stringify([{ id: 'user', latex: 'F(x)=x' }]), updatedAt: 20 };
    h.stored.set('syncRecords', JSON.stringify({ [path]: guestCompleted ? completed : draft }));
    h.stored.set('daysCompleted', JSON.stringify({ [h.day]: guestCompleted }));
    h.records[`integrle/users/alice/${path}`] = guestCompleted ? draft : completed;
    h.records['integrle/users/alice/daysCompleted'] = { [h.day]: !guestCompleted };
    h.select('alice'); await tick(); await tick();
    assert.equal(h.context.integrleProgress.read('daysCompleted')[h.day], true);
    assert.equal(h.context.integrleProgress.read('syncRecords')[path].value, completed.value);
    assert.equal(h.records[`integrle/users/alice/${path}`].value, completed.value);
    assert.equal(h.elements.importGuestProgress, undefined);
  }
});
