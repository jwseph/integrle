const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(require('node:path').join(__dirname, '../index.html'), 'utf8');

test('restoring the same integral rechecks matching samples and ignores old observers', () => {
  const setup = html.slice(html.indexOf('    var elt ='), html.indexOf('    function addDayToLocalStorage'));
  const check = html.slice(html.indexOf('    function checkEquivalency()'), html.indexOf("    $('#statisticsContent').on"));
  const helpers = [];
  let accepted = 0;
  let popups = 0;
  let correct = true;
  const calculator = {
    setBlank() {},
    setExpressions(expressions) {
      for (const expression of expressions) {
        assert.equal(typeof expression.id, 'string');
        assert.equal(typeof expression.type, 'string');
      }
    },
    setState(state) {
      assert.equal(state.version, 11);
      assert.equal(state.graph.xAxisArrows, 'NONE');
      assert.equal(state.expressions.list.length, 0, 'API expressions must not be passed through setState');
      for (const expression of state.expressions.list) {
        if (expression.lineWidth !== undefined) assert.equal(typeof expression.lineWidth, 'string');
      }
    },
    setExpression() {}, observeEvent() {},
    getState() { return { version: 11, graph: { xAxisArrows: 'NONE' }, expressions: { list: [] } }; }, getExpressions() { return []; },
    HelperExpression({ latex }) {
      const helper = {
        listValue: latex.startsWith('f') || correct ? [1, 2, 3] : [2, 3, 4],
        observe(_, callback) { this.callback = callback; },
        unobserve() { this.detached = true; }
      };
      helpers.push(helper);
      return helper;
    }
  };
  const context = {
    document: { getElementById() { return { addEventListener() {} }; } }, Desmos: { GraphingCalculator: () => calculator, Styles: { DASHED: 'DASHED', SOLID: 'SOLID' } },
    today: '2026-12-13', activeDay: '2026-12-13', suppressModalOnMatch: false,
    integrleLoading: { begin() {}, finish() {}, fail() {} },
    getTodaysIntegrand: () => 'x', getSafeExpression: value => value,
    getExpressionsForDay: () => ({ expressions: { list: [] } }), isDayInLocalStorage: () => false,
    saveExpressionsForDay() {}, addDayToLocalStorage() { accepted++; },
    $: () => ({ html() {}, modal() { popups++; } }), setTimeout() {}, console: { log() {} }
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(require('node:path').join(__dirname, '../answer-format.js'), 'utf8'), context);
  vm.runInContext(check + setup, context);
  assert.equal(accepted, 1);
  context.loadDay('2026-12-13');
  assert.equal(accepted, 2, 'unchanged restored answers are accepted');
  assert.equal(popups, 0, 'restoring the answer does not celebrate');
  assert.equal(helpers[0].detached, true);
  correct = false;
  context.loadDay('2026-12-13');
  assert.equal(accepted, 2, 'wrong answers remain rejected');
  helpers[0].callback();
  assert.equal(accepted, 2, 'callbacks from previous loads cannot accept a stale answer');
  vm.runInContext('editingDay = activeDay', context);
  const derivative = helpers.at(-1);
  for (let attempt = 1; attempt <= 2; attempt++) {
    derivative.listValue = [];
    derivative.callback();
    derivative.listValue = [1, 2, 3];
    derivative.callback();
    derivative.callback();
    assert.equal(popups, attempt, 'each new match celebrates exactly once');
  }
});

function format() {
  const context = { window: {}, Desmos: { Styles: { DASHED: 'DASHED', SOLID: 'SOLID' } } };
  vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname, '../answer-format.js'), 'utf8'), context);
  return context.window.integrleAnswerFormat;
}

test('new puzzles take F(x), while plotting only the integrand and derivative', () => {
  for (const day of ['2026-12-13', '2027-01-01']) {
    const expressions = format().expressions(day, [], '2x');
    const user = expressions.find(item => item.id === 'user');
    assert.equal(user.latex, 'F(x)=');
    assert.equal(user.hidden, true);
    const derivative = expressions.find(item => item.id === 'answer-derivative');
    assert.equal(derivative.latex, "g(x)=F'(x)");
    assert.equal(derivative.hidden, false);
    assert.equal(derivative.secret, true);
    assert.equal(expressions.find(item => item.id === 'actual').hidden, false);
  }
});

test('archives retain the old entry format and saved answers', () => {
  const legacy = String.raw`g(x)=\frac{d}{dx}\left(x^2\right)`;
  const expressions = format().expressions('2026-12-12', [{ id: 'user', latex: legacy }], '2x');
  assert.equal(expressions.find(item => item.id === 'user').latex, legacy);
  assert.equal(expressions.some(item => item.id === 'answer-derivative'), false);
  assert.match(expressions.find(item => item.id === 'instructions').text, /within the/);
});

test('saved answers for new dates migrate without losing nested expressions', () => {
  for (const name of ['g(x)', String.raw`g\left(x\right)`]) {
    const answer = String.raw`e^{\tan\left(x\right)}`;
    const input = [{ id: 'user', latex: name + String.raw`=\frac{d}{dx}\left(` + answer + String.raw`\right)` }];
    const expressions = format().expressions('2026-12-13', input, 'x');
    assert.equal(expressions.find(item => item.id === 'user').latex, 'F(x)=' + answer);
    assert.equal(format().expressions('2026-12-13', expressions, 'x').find(item => item.id === 'user').latex, 'F(x)=' + answer);
    assert.equal(input[0].latex.startsWith(name), true);
  }
});
