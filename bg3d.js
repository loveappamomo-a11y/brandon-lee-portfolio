// Reactive 3D background: a perspective wave field of points and lines.
// Follows the pointer (tilt + ripple), sends a shockwave on click/tap, drifts with scroll.
// No libraries. Pauses when the tab is hidden; draws one still frame for reduced motion.
(() => {
  const canvas = document.createElement('canvas');
  canvas.className = 'bg3d';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);
  const ctx = canvas.getContext('2d');

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const small = () => innerWidth < 700;

  let W = 0, H = 0, DPR = 1, cols = 0, rows = 0;
  const SPACING = 1;          // grid spacing in world units
  let accent = '#2563EB', fg = '#09090B', dark = false;

  function readTheme() {
    const s = getComputedStyle(document.documentElement);
    accent = s.getPropertyValue('--accent').trim() || accent;
    fg = s.getPropertyValue('--fg').trim() || fg;
    dark = document.documentElement.dataset.theme === 'dark';
  }

  function resize() {
    DPR = Math.min(devicePixelRatio || 1, 1.5);
    W = innerWidth; H = innerHeight;
    canvas.width = W * DPR; canvas.height = H * DPR;
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    cols = small() ? 34 : 64;
    rows = small() ? 26 : 40;
  }

  // Pointer state (normalized -1..1), eased toward target
  const ptr = { x: 0, y: 0, tx: 0, ty: 0, active: 0, activeT: 0, lastMove: -1e9 };
  const pg = { x: 0, z: 8, tx: 0, tz: 8, ok: false }; // eased pointer position on the grid
  const waves = []; // click shockwaves: {gx, gz, t}

  function onMove(clientX, clientY) {
    ptr.tx = (clientX / W) * 2 - 1;
    ptr.ty = (clientY / H) * 2 - 1;
    ptr.lastMove = performance.now();
  }
  // Touch drags are scrolling, not aiming: only mouse/pen move the camera and the bump
  addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') onMove(e.clientX, e.clientY); }, { passive: true });
  addEventListener('pointerdown', (e) => {
    onMove(e.clientX, e.clientY);
    const g = screenToGrid(e.clientX, e.clientY);
    if (g) { waves.push({ gx: g.x, gz: g.z, t: 0 }); if (waves.length > 5) waves.shift(); }
    if (reduce.matches) draw(0);
  }, { passive: true });

  // Camera
  const cam = { tilt: 0.30, yaw: 0, height: 3.2, dist: 6, fov: 1.0 };

  function project(x, y, z) {
    // yaw around Y, move camera back, then pitch down by tilt, then perspective
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    const rx = x * cy - z * sy;
    const z0 = x * sy + z * cy + cam.dist;
    const ct = Math.cos(cam.tilt), st = Math.sin(cam.tilt);
    const yr = y - cam.height;
    const ry = yr * ct + z0 * st;
    const rz = -yr * st + z0 * ct;
    if (rz <= 0.2) return null;
    const f = (Math.min(W, H) * 0.9 * cam.fov) / rz;
    return { x: W / 2 + rx * f, y: H * 0.5 - ry * f, s: f, z: rz };
  }

  // Rough inverse: map a screen point to grid coordinates on the y=0 plane
  function screenToGrid(sx, sy) {
    let best = null, bd = Infinity;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const gx = (i - cols / 2) * SPACING, gz = (j - rows * 0.15) * SPACING;
      const p = project(gx, 0, gz);
      if (!p) continue;
      const d = (p.x - sx) ** 2 + (p.y - sy) ** 2;
      if (d < bd) { bd = d; best = { x: gx, z: gz }; }
    }
    return best;
  }

  let scrollY = 0, scrollTarget = 0;
  addEventListener('scroll', () => { scrollTarget = window.scrollY; if (reduce.matches) scrollY = scrollTarget; if (reduce.matches) draw(0); }, { passive: true });

  function heightAt(gx, gz, t, drift) {
    const zz = gz + drift; // terrain scrolls with the page; pointer/ripples stay in view space
    let y = Math.sin(gx * 0.45 + t * 0.9) * 0.35 + Math.cos(zz * 0.38 + t * 0.7) * 0.35
          + Math.sin((gx + zz) * 0.22 + t * 0.5) * 0.25;
    if (pg.ok && ptr.active > 0.001) { // pointer bump (smooth gaussian)
      const dx = gx - pg.x, dz = gz - pg.z;
      y += Math.exp(-(dx * dx + dz * dz) * 0.035) * 1.1 * ptr.active;
    }
    for (const w of waves) { // shockwave rings
      const d = Math.hypot(gx - w.gx, gz - w.gz);
      const r = w.t * 7;
      y += Math.exp(-((d - r) ** 2) * 0.5) * 1.1 * Math.max(0, 1 - w.t / 2.2);
    }
    return y;
  }

  function hexToRgb(c) {
    if (c.startsWith('#')) {
      const n = c.length === 4 ? c.slice(1).split('').map((h) => h + h).join('') : c.slice(1);
      return [parseInt(n.slice(0, 2), 16), parseInt(n.slice(2, 4), 16), parseInt(n.slice(4, 6), 16)];
    }
    const m = c.match(/\d+/g); return m ? m.slice(0, 3).map(Number) : [37, 99, 235];
  }

  let gridTimer = 0;
  function draw(t) {
    ctx.clearRect(0, 0, W, H);
    const [ar, ag, ab] = hexToRgb(accent);
    const [fr, fgc, fb] = hexToRgb(fg);

    // Camera follows pointer and scroll
    cam.yaw = ptr.x * 0.14;
    cam.tilt = 0.30 + ptr.y * 0.04 + Math.min(scrollY / 5000, 0.18);
    cam.height = 3.2 + Math.sin(t * 0.2) * 0.15;
    const drift = scrollY * 0.004;

    const pts = new Array(rows);
    for (let j = 0; j < rows; j++) {
      pts[j] = new Array(cols);
      for (let i = 0; i < cols; i++) {
        const gx = (i - cols / 2) * SPACING;
        const gz = (j - rows * 0.15) * SPACING;
        const y = heightAt(gx, gz, t, drift);
        const p = project(gx, y, gz);
        if (p) p.h = y;
        pts[j][i] = p;
      }
    }

    // Lines along each row, fading with depth
    ctx.lineWidth = 1;
    for (let j = 0; j < rows; j++) {
      const depthA = 1 - j / rows;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < cols; i++) {
        const p = pts[j][i];
        if (!p) { started = false; continue; }
        if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
      }
      const a = (dark ? 0.30 : 0.22) * depthA;
      ctx.strokeStyle = `rgba(${ar},${ag},${ab},${a})`;
      ctx.stroke();
    }

    // Column lines (every 2nd) to make a 3D mesh
    for (let i = 0; i < cols; i += 2) {
      ctx.beginPath(); let started = false;
      for (let j = 0; j < rows; j++) {
        const p = pts[j][i];
        if (!p) { started = false; continue; }
        if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = `rgba(${ar},${ag},${ab},${dark ? 0.12 : 0.09})`;
      ctx.stroke();
    }

    // Points: brighter and bigger where the surface is raised
    for (let j = 0; j < rows; j++) {
      const depthA = 1 - j / rows;
      for (let i = 0; i < cols; i++) {
        const p = pts[j][i];
        if (!p || p.x < -20 || p.x > W + 20 || p.y < -20 || p.y > H + 20) continue;
        const lift = Math.max(0, p.h) / 1.6;
        const r = Math.max(0.6, p.s * 0.022 * (1 + lift));
        const a = Math.min(1, (dark ? 0.55 : 0.45) * depthA + lift * 0.6);
        const mix = Math.min(1, lift);
        const cr = Math.round(fr + (ar - fr) * (0.55 + mix * 0.45));
        const cg = Math.round(fgc + (ag - fgc) * (0.55 + mix * 0.45));
        const cb = Math.round(fb + (ab - fb) * (0.55 + mix * 0.45));
        ctx.fillStyle = `rgba(${cr},${cg},${cb},${a})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.5, r / 2), 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  let last = performance.now(), time = 0, raf = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt;
    // Frame-rate independent easing: everything glides toward its target
    const ease = (rate) => 1 - Math.pow(1 - rate, dt * 60);
    ptr.x += (ptr.tx - ptr.x) * ease(0.035);
    ptr.y += (ptr.ty - ptr.y) * ease(0.035);
    const wantActive = now - ptr.lastMove < 2500 ? 1 : 0;
    ptr.active += (wantActive - ptr.active) * ease(wantActive ? 0.05 : 0.015);
    scrollY += (scrollTarget - scrollY) * ease(0.08);
    for (const w of waves) w.t += dt;
    while (waves.length && waves[0].t > 2.2) waves.shift();
    if ((gridTimer += dt) > 0.08) {
      gridTimer = 0;
      const g = screenToGridFromPtr();
      if (g) { pg.tx = g.x; pg.tz = g.z; if (!pg.ok) { pg.x = g.x; pg.z = g.z; pg.ok = true; } }
    }
    pg.x += (pg.tx - pg.x) * ease(0.09);
    pg.z += (pg.tz - pg.z) * ease(0.09);
    draw(time);
    raf = requestAnimationFrame(frame);
  }
  function screenToGridFromPtr() {
    return screenToGrid(((ptr.tx + 1) / 2) * W, ((ptr.ty + 1) / 2) * H);
  }

  function start() {
    cancelAnimationFrame(raf);
    if (reduce.matches) { draw(0); return; }
    last = performance.now(); raf = requestAnimationFrame(frame);
  }

  readTheme(); resize(); start();
  addEventListener('resize', () => { resize(); if (reduce.matches) draw(0); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancelAnimationFrame(raf); else start(); });
  reduce.addEventListener?.('change', start);
  new MutationObserver(() => { readTheme(); if (reduce.matches) draw(0); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
})();
