(() => {
  const ids = ['home', 'articles', 'about', 'join', 'editor'];
  const links = [...document.querySelectorAll('.nav a')];
  let current = 0;
  let initial = true;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let dustReady = false;
  function syncDust() {
    window.runInkFlow?.(dustReady && current === 0 && !reducedMotion.matches && !document.hidden);
  }
  document.addEventListener('visibilitychange', syncDust);
  reducedMotion.addEventListener('change', event => {
    if (event.matches) {
      window.tkayIntro.stop();
      dustReady = current === 0;
    }
    syncDust();
  });
  function route() {
    if (location.hash === '#product') history.replaceState(null,'','#articles');
    const next = Math.max(0, ids.indexOf(location.hash.slice(1)));
    if (!initial && next === current) return;
    window.tkayIntro.stop();
    current = next;
    ids.forEach((id, i) => { document.getElementById(id).hidden = i !== current; });
    links.forEach(a => a.hash === '#' + ids[current] ? a.setAttribute('aria-current','page') : a.removeAttribute('aria-current'));
    dustReady = false;
    syncDust();
    if (["articles", "about", "join", "editor"].includes(ids[current])) { initial = false; document.getElementById(ids[current]).focus({preventScroll:true}); return; }
    window.tkayIntro.play(ids[current], initial, () => {
      dustReady = current === 0;
      syncDust();
    });
    initial = false;
  }
  const move = delta => { location.hash = ids[(current + delta + ids.length) % ids.length]; };
  window.addEventListener('hashchange', route);
  document.addEventListener('keydown', e => {
    if (["articles", "about", "join", "editor"].includes(ids[current]) || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault(); move(e.key === 'ArrowUp' ? -1 : 1);
  });
  route();
})();
