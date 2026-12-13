// Keep the entry format tied to the puzzle date, including archived puzzles.
window.integrleAnswerFormat = {
  usesAntiderivative(day) { return day >= '2026-12-13'; },
  expressions(day, expressions, integrand) {
    const result = expressions.filter(expression => expression && typeof expression === 'object').map((expression, index) => ({
      ...expression,
      id: typeof expression.id === 'string' ? expression.id : `restored-${index}`,
      type: expression.type || 'expression'
    }));
    const put = expression => {
      const index = result.findIndex(item => item.id === expression.id);
      if (index < 0) result.push({ type: 'expression', ...expression });
      else result[index] = { ...result[index], ...expression };
    };
    const modern = this.usesAntiderivative(day);
    put({ type: 'text', id: 'instructions', text: modern
      ? 'Enter your antiderivative after F(x)= below.'
      : 'Enter your answer within the () below to check if you are correct.' });
    put({ id: 'actual', latex: 'f(x)=' + integrand, secret: true, hidden: false,
      color: '#2d70b3', lineStyle: Desmos.Styles.SOLID, lineWidth: '2.5' });
    const user = result.find(item => item.id === 'user');
    if (modern) {
      // Preserve answers saved before the new entry format was introduced.
      const old = user?.latex?.match(/^g(?:\(x\)|\\left\(x\\right\))=\\frac\{d\}\{dx\}\\left\(([\s\S]*)\\right\)$/);
      put({ id: 'user', latex: old ? 'F(x)=' + old[1] : (user?.latex || 'F(x)='), hidden: true });
      put({ id: 'answer-derivative', latex: "g(x)=F'(x)", secret: true, hidden: false,
        color: '#388c46', lineStyle: Desmos.Styles.SOLID, lineWidth: '2.5' });
    } else {
      put({ id: 'user', latex: user?.latex || String.raw`g(x)=\frac{d}{dx}\left(\right)`,
        color: '#388c46', lineStyle: Desmos.Styles.SOLID, lineWidth: '2.5' });
    }
    return result;
  }
};
