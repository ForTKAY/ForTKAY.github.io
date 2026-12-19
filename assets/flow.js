// Material-space animation. Each canvas replaces one foreground bitmap on its own grid.
(() => {
  'use strict';
  // Root, midpoint, tip, half-width, and speed (source pixels/s) of each sand trail.
  const tracks = {
    'mark-sand': [
      [284,108, 175,269, 81,445, 106,53],
      [316,181, 228,306, 112,434, 92,52],
      [371,70, 329,164, 242,303, 69,42],
      [205,78, 125,81, 40,84, 62,26],
      [540,179, 474,289, 371,407, 101,49],
      [602,215, 541,305, 423,398, 87,46],
      [687,175, 617,279, 545,365, 63,39],
      [582,80, 552,125, 517,181, 39,25],
      [820,226, 767,280, 684,351, 56,36],
      [836,49, 872,133, 889,236, 54,28],
      [921,158, 902,257, 881,369, 64,38]
    ],
    'mark-studio': [
      [94,185, 74,231, 27,278, 48,26],
      [277,255, 282,342, 271,432, 52,40],
      [367,174, 361,139, 355,97, 23,20],
      [435,225, 451,160, 459,83, 42,30],
      [630,53, 620,125, 649,211, 40,23],
      [744,239, 744,310, 740,393, 44,36],
      [950,178, 987,236, 1064,317, 51,36],
      [868,231, 946,267, 1038,337, 52,35]
    ],
    'entry-reference': [
      [102,57, 65,72, 12,106, 48,19],
      [153,101, 100,123, 42,144, 25,16],
      [219,115, 166,128, 104,147, 19,14],
      [142,30, 110,21, 79,8, 17,12]
    ]
  };
  const clamp = x => Math.min(1, Math.max(0, x));
  function smooth(x) { x = clamp(x); return x * x * (3 - 2 * x); }

  // A moving texture in (length, transverse offset) coordinates. No particles are
  // deposited outside the original opacity envelope. The two scales travel together.
  const stride = 512;
  const noise = new Float32Array(stride * stride);
  let seed = 41563;
  for (let i = 0; i < noise.length; ++i) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    noise[i] = seed / 4294967296;
  }
  function grain(row, u) {
    const i = Math.floor(u), f = u - i;
    const a = noise[row | (i & 511)], b = noise[row | ((i + 1) & 511)];
    return a + (b - a) * f;
  }
  // Mean and color are measured on premultiplied texels so low-alpha violet edges
  // keep the original tint. The local variance distinguishes diffuse grit from ink.
  function blur(src, w, h, r) {
    const tmp = new Float32Array(src.length), dst = new Float32Array(src.length);
    const span = 2*r + 1;
    for (let y = 0; y < h; ++y) {
      const start = y*w;
      let sum = 0;
      for (let x = -r; x < w; ++x) {
        if (x+r < w) sum += src[start+x+r];
        if (x > r) sum -= src[start+x-r-1];
        if (x >= 0) tmp[start+x] = sum / span;
      }
    }
    for (let x = 0; x < w; ++x) {
      let sum = 0;
      for (let y = -r; y < h; ++y) {
        if (y+r < h) sum += tmp[(y+r)*w+x];
        if (y > r) sum -= tmp[(y-r-1)*w+x];
        if (y >= 0) dst[y*w+x] = sum / span;
      }
    }
    return dst;
  }
  function makeTrack([x,y,mx,my,tx,ty,r,speed], index) {
    const length = Math.hypot(tx-x,ty-y), dx = (tx-x)/length, dy = (ty-y)/length;
    const bend = (my-y)*dx - (mx-x)*dy;
    return {x,y,dx,dy,length,bend,r,speed,offset: index*79};
  }
  async function prepare(key, element) {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.src = window.flowTextures[key];
    await image.decode();
    const w = image.naturalWidth, h = image.naturalHeight, n = w*h;
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden','true');
    canvas.width = w; canvas.height = h;
    const context = canvas.getContext('2d');
    context.drawImage(image,0,0);
    const frame = context.getImageData(0,0,w,h), out = frame.data;
    const original = out.slice();
    const a = new Float32Array(n);
    for (let i=0;i<n;i++) a[i] = out[4*i+3]/255;
    const avg = src => blur(blur(src,w,h,3),w,h,3);
    const mean = avg(a), near = blur(a,w,h,1);
    const texture = avg(a.map((v,i) => (v-near[i])**2));
    const colors = [0,1,2].map(c => avg(a.map((v,i) => v * out[4*i+c])));
    const paths = tracks[key].map(makeTrack);
    const slot = new Int32Array(n), row = new Int32Array(n), base = new Float32Array(n);
    const velocity = new Float32Array(n), mix = new Float32Array(n), density = new Float32Array(n);
    const contrast = new Float32Array(n);
    let count = 0;
    for (let i=0; i<n; ++i) {
      const m = mean[i];
      if (m < .002 || m > .997 || texture[i] < .00009) continue;
      const x = i%w, y = Math.floor(i/w);
      let best = 0, along, across, path;
      for (const p of paths) {
        const u = (x-p.x)*p.dx + (y-p.y)*p.dy, t = clamp(u / p.length);
        const v = (y-p.y)*p.dx - (x-p.x)*p.dy - 4*p.bend*t*(1-t);
        const edge = 1 - (v*v + (u-p.length*t)**2)/(p.r*p.r);
        if (edge > best) { best=edge; along=u; across=v; path=p; }
      }
      if (!path) continue;
      const strength = smooth(best*1.6) * smooth((Math.sqrt(texture[i])-.012)/.085) * smooth((1-m)/.18);
      if (strength < .01) continue;
      // Keep narrow, opaque stems and the face of the button stable.
      const solid = key === 'mark-studio' && a[i]>.92 && near[i]>.68;
      if (solid || (key === 'entry-reference' && a[i]>.95)) continue;
      const id = count++;
      slot[id] = i*4;
      row[id] = ((Math.floor(across/1.34) + path.offset) & 511) << 9;
      base[id] = along/1.48 + path.offset;
      velocity[id] = path.speed*.62/1.48 * (1+.082*Math.sin(across*.077));
      density[id] = m;
      mix[id] = .94*strength;
      contrast[id] = Math.min(1, 1.3*Math.sqrt(texture[i]/(m*(1-m))));
      for (let c=0;c<3;c++) {
        const tint = colors[c][i]/m;
        out[4*i+c] = key === 'entry-reference' ? 255 : tint + (original[4*i+c]-tint)*a[i]*(1-mix[id]);
      }
    }
    const button = key === 'entry-reference';
    if (button) {
      canvas.className = 'flow-entry';
      element.querySelector('.entry-ink').append(canvas);
    } else {
      canvas.className = element.className + ' flow-ink';
      element.after(canvas);
    }
    canvas.hidden = true;
    function paint(time) {
      const fade = smooth(time/.55);
      for (let k=0;k<count;k++) {
        const pos = slot[k]+3, m = density[k], u = base[k]-velocity[k]*time;
        const z = grain(row[k],u);
        const fine = grain(row[k]^0x15200, u*1.38+7);
        // CDF of linear interpolation of two uniform samples. Keeps the local
        // coverage constant even when a trail is moving by a fraction of a texel.
        const frac = u-Math.floor(u), low = Math.min(frac,1-frac), high = 1-low;
        const d = z < .5 ? z : 1-z;
        const q = d < low ? d*d/(2*low*high) : (d-low*.5)/high;
        const rank = z < .5 ? q : 1-q;
        const soft = Math.max(.003,Math.min(.12,m*.68,(1-m)*.68));
        const speck = clamp(.5+(m-rank)/soft + (fine-.5)*.6);
        const flowing = m+(speck-m)*contrast[k];
        out[pos] = original[pos]+(255*flowing-original[pos])*mix[k]*fade;
      }
      context.putImageData(frame,0,0);
    }
    function show(on) {
      canvas.hidden = !on;
      if (button) element.classList.toggle('flow-live',on);
      else element.style.visibility = on ? 'hidden' : '';
    }
    return {paint,show};
  }
  let materials, raf = 0, revision = 0;
  window.runInkFlow = function (on) {
    const version = ++revision;
    cancelAnimationFrame(raf);
    if (!on) {
      materials?.then(items => items.forEach(item => item.show(false))).catch(()=>{});
      return;
    }
    materials ??= Promise.all([
      prepare('mark-sand',document.querySelector('img.sand')),
      prepare('mark-studio',document.querySelector('img.studio')),
      prepare('entry-reference',document.querySelector('.entry-hit'))
    ]);
    materials.then(items => {
      if (revision !== version) return;
      let begin, previous = -100;
      function tick(now) {
        if (revision !== version) return;
        if (now-previous >= 1000/30-1) {
          const first = begin === undefined;
          begin ??= now;
          previous = now;
          for (const item of items) {
            item.paint((now-begin)*.001);
            if (first) item.show(true);
          }
        }
        raf = requestAnimationFrame(tick);
      }
      raf = requestAnimationFrame(tick);
    }).catch(error => console.warn('Static artwork retained:',error));
  };
})();
