(() => {
  let stopGrains = () => {};
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const defs = document.querySelector('#grain-filters defs');
  const svg = (name, attrs, parent) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', name);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    parent.append(node);
    return node;
  };
  function animateGrains(page, includeNav, onComplete) {
    if (reducedMotion.matches) { onComplete(); return; }
    const jobs = [];
    // Match the tails in the artwork: TKAY drifts down-left, STUDIO down-right, and the pill left.
    const directions = {left: [.62, .245], downLeft: [.49, .02], downRight: [.14, .02]};
    function add(selector, delay, direction, distance) {
      document.querySelectorAll(selector).forEach((element, index) => {
        const id = 'grain-' + jobs.length;
        const [red, green] = directions[direction];
        const filter = svg('filter', {id, x: '-75%', y: '-150%', width: '250%', height: '400%', 'color-interpolation-filters': 'sRGB'}, defs);
        svg('feTurbulence', {type: 'fractalNoise', baseFrequency: '.39', numOctaves: 2, seed: jobs.length + 3, result: 'noise'}, filter);
        svg('feColorMatrix', {in: 'noise', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0', result: 'coverage'}, filter);
        const mask = svg('feComponentTransfer', {in: 'coverage', result: 'stipple'}, filter);
        const cutoff = svg('feFuncA', {type: 'linear', slope: 10, intercept: -7}, mask);
        svg('feComposite', {in: 'SourceGraphic', in2: 'stipple', operator: 'in', result: 'specks'}, filter);
        const vector = svg('feComponentTransfer', {in: 'noise', result: 'vector'}, filter);
        svg('feFuncR', {type: 'linear', slope: .51, intercept: red}, vector);
        svg('feFuncG', {type: 'linear', slope: .51, intercept: green}, vector);
        const scatter = svg('feDisplacementMap', {in: 'specks', in2: 'vector', scale: distance, xChannelSelector: 'R', yChannelSelector: 'G'}, filter);
        const base = getComputedStyle(element).filter;
        const oldFilter = element.style.filter;
        const oldOpacity = element.style.opacity;
        jobs.push({element, filter, cutoff, scatter, oldFilter, oldOpacity, baseOpacity: Number(getComputedStyle(element).opacity), start: delay + 44 * index, distance, active: false, done: false});
        element.style.opacity = '0';
        jobs.at(-1).startFilter = (base === 'none' ? '' : base + ' ') + 'url(#' + id + ')';
      });
    }
    if (includeNav) {
      add('.brand', 0, 'left', 36);
      add('.nav a', 45, 'left', 24);
    }
    if (page === 'home') {
      add('.welcome', 85, 'downLeft', 49);
      add('.art img.sand', 180, 'downLeft', 135);
      add('.art img.studio', 270, 'downRight', 106);
      // Reveal the intact pill, never displace its border or rasterize its text.
      document.querySelector('.entry-hit').animate?.([{opacity:0},{opacity:1}],
        {delay:380,duration:520,easing:'ease-out',fill:'backwards'});
    } else if(page !== "articles"){
      const section = '#' + page;
      add(section + ' > :not(.tags)', 0, 'downLeft', 54);
      add(section + ' .tags span', 160, 'downLeft', 32);
    }
    function restore(job) {
      job.element.style.filter = job.oldFilter;
      job.element.style.opacity = job.oldOpacity;
      job.filter.remove();
      job.done = true;
    }
    let frame;
    let begun;
    function step(now) {
      begun ??= now;
      let pending = false;
      for (const job of jobs) {
        if (job.done) continue;
        const t = (now - begun - job.start) / 980;
        if (t >= 1) { restore(job); continue; }
        pending = true;
        if (t < 0) continue;
        if (!job.active) { job.element.style.filter = job.startFilter; job.active = true; }
        job.cutoff.setAttribute('intercept', -6.2 + 7.2 * t);
        job.scatter.setAttribute('scale', job.distance * Math.pow(1 - t, 1.55));
        job.element.style.opacity = job.baseOpacity * Math.min(1, t * 5);
      }
      if (pending) frame = requestAnimationFrame(step);
      else onComplete();
    }
    frame = requestAnimationFrame(step);
    stopGrains = () => {
      cancelAnimationFrame(frame);
      jobs.forEach(job => { if (!job.done) restore(job); });
    };
  }
  window.tkayIntro = {play: animateGrains, stop: () => stopGrains()};
})();
