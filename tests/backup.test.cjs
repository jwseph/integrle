const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
function setup() {
  const stored = new Map();
  const context = {
    localStorage: { getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value) },
    document: { getElementById: () => ({ addEventListener() {} }) },
    Event, dispatchEvent() {}, applyDarkTheme() {}, getStatisticsArray() {}, loadDay() {},
    integrleActiveDay: () => '2026-12-13'
  };
  context.window = context;
  vm.createContext(context);
  for (const file of ['progress.js', 'data-backup.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context);
  return context;
}
test('backup round trip includes completion, calculator state, and preferences', () => {
  const source = setup();
  source.integrleProgress.write('daysCompleted', { '2026-12-13': true });
  source.integrleProgress.saveRecord('expressionsByDay/2026-12-13', [{ id: 'user', latex: 'F(x)=x^2' }]);
  source.integrleProgress.saveRecord('preferences/darkTheme', true);
  const target = setup();
  target.integrleBackup.importData(JSON.parse(JSON.stringify(source.integrleBackup.exportData())));
  assert.equal(target.integrleProgress.read('daysCompleted')['2026-12-13'], true);
  assert.equal(target.integrleProgress.read('expressionsByDay')['2026-12-13'][0].latex, 'F(x)=x^2');
  assert.equal(target.localStorage.getItem('darkTheme'), 'true');
});
test('import preserves completed work against a newer incomplete backup', () => {
  const target = setup();
  target.integrleProgress.write('daysCompleted', { '2026-12-13': true });
  target.integrleProgress.saveRecord('expressionsByDay/2026-12-13', [{ id: 'user', latex: 'F(x)=x^2' }]);
  target.integrleBackup.importData({ app: 'integrle', version: 1, daysCompleted: { '2026-12-13': false }, records: {
    'expressionsByDay/2026-12-13': { value: JSON.stringify([{ id: 'user', latex: 'F(x)=' }]), updatedAt: Date.now() + 1000 }
  } });
  assert.equal(target.integrleProgress.read('daysCompleted')['2026-12-13'], true);
  assert.equal(target.integrleProgress.read('expressionsByDay')['2026-12-13'][0].latex, 'F(x)=x^2');
});
test('invalid backup is rejected before any changes', () => {
  const target = setup();
  const before = JSON.stringify(target.integrleBackup.exportData());
  assert.throws(() => target.integrleBackup.importData({ app: 'integrle', version: 1, daysCompleted: { '2026-12-13': true }, records: {
    'preferences/darkTheme': { value: '"wrong"', updatedAt: 1 }
  } }));
  assert.equal(JSON.stringify(target.integrleBackup.exportData()), before);
});
