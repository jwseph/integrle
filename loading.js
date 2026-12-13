window.integrleLoading = (() => {
  const overlay = document.getElementById('problemLoading');
  const icon = document.getElementById('loadingIcon');
  const retry = document.getElementById('loadingRetry');
  let generation = 0;
  let timer;
  let pending = false;
  let graphToken = 0;
  function fail(token) {
    if (token !== generation || !pending) return;
    clearTimeout(timer);
    icon.hidden = true;
    retry.hidden = false;
    overlay.setAttribute('aria-label', 'Problem could not load. Retry.');
  }
  function begin() {
    const token = ++generation;
    pending = true;
    clearTimeout(timer);
    void overlay.offsetWidth;
    overlay.classList.add('show');
    icon.hidden = false;
    retry.hidden = true;
    overlay.setAttribute('aria-label', 'Loading problem');
    document.body.setAttribute('aria-busy', 'true');
    timer = setTimeout(() => {
      if (token !== generation) return;
      if (graphToken === token) {
        finish(token);
      } else fail(token);
    }, 20000);
    return token;
  }
  function finish(token) {
    if (token !== generation) return;
    graphToken = token;
    // Allow the updated equation and graph to paint before lifting the overlay.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (token !== generation) return;
      clearTimeout(timer);
      pending = false;
      overlay.classList.remove('show');
      document.body.setAttribute('aria-busy', 'false');
    }));
  }
  retry.addEventListener('click', () => location.reload());
  window.addEventListener('error', event => {
    if (event.target?.tagName === 'SCRIPT' && /jquery|mathjax|desmos/i.test(event.target.src || '')) fail(generation);
  }, true);
  begin();
  return { begin, finish, fail, accountReady() {} };
})();
