/*
 * Hero galaxy (canvas 2D, no dependencies).
 *
 * - Thousands of tiny particles form an arc whose focal star sits behind the profile photo.
 *   Each particle has a depth (z) that sets its size, brightness and parallax.
 * - The cursor carves through the particles; they spring back to their home positions.
 * - Clicking sends out a shockwave ring.
 * - A few bright stars are joined by faint constellation lines (the old network, distilled).
 * - Scrolling out of the hero dissolves the particles: they let go and fall, staggered, and
 *   come back when you scroll up (the motion is a pure function of scroll position).
 * - The loop runs only while the hero is on screen and the tab is visible.
 * - prefers-reduced-motion: one static frame, no loop.
 */
(() => {
  const canvas = document.getElementById("particles");
  if (!canvas) return;
  const hero = canvas.parentElement;
  const ctx = canvas.getContext("2d");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const coarse = window.matchMedia("(pointer: coarse)").matches;

  // colour palette: cool blue-white with a few warm stars
  const PALETTE = ["186, 230, 253", "125, 211, 252", "224, 242, 254", "255, 255, 255", "253, 224, 180"];
  const rand = (a, b) => Math.random() * (b - a) + a;
  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  const sstep = (a, b, v) => {
    const u = clamp((v - a) / (b - a));
    return u * u * (3 - 2 * u);
  };

  let W = 0, H = 0, dpr = 1;
  let parts = [];
  let stars = [];
  let focal = { x: 0, y: 0 };
  let glowSprite, starSprite, flareSprite, haze;
  const mouse = { x: -1e4, y: -1e4, tx: 0, ty: 0 }; // tx/ty: normalised -0.5..0.5 for parallax
  const par = { x: 0, y: 0 };
  const waves = [];

  /* ---------- sprites (pre-rendered once, drawn with drawImage) ---------- */
  function radialSprite(size, stops) {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d");
    const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach(([o, col]) => grd.addColorStop(o, col));
    g.fillStyle = grd;
    g.fillRect(0, 0, size, size);
    return c;
  }
  function makeFlare(size) {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d");
    const m = size / 2;
    const line = (horizontal) => {
      const grd = horizontal ? g.createLinearGradient(0, m, size, m) : g.createLinearGradient(m, 0, m, size);
      grd.addColorStop(0, "rgba(186,230,253,0)");
      grd.addColorStop(0.5, "rgba(240,249,255,0.9)");
      grd.addColorStop(1, "rgba(186,230,253,0)");
      g.fillStyle = grd;
      if (horizontal) g.fillRect(0, m - 1, size, 2);
      else g.fillRect(m - 1, 0, 2, size);
    };
    line(true);
    line(false);
    return c;
  }
  glowSprite = radialSprite(512, [
    [0, "rgba(240,249,255,0.95)"],
    [0.06, "rgba(186,230,253,0.55)"],
    [0.22, "rgba(56,189,248,0.18)"],
    [0.55, "rgba(14,116,144,0.06)"],
    [1, "rgba(14,116,144,0)"],
  ]);
  starSprite = radialSprite(32, [
    [0, "rgba(255,255,255,1)"],
    [0.2, "rgba(224,242,254,0.8)"],
    [0.5, "rgba(125,211,252,0.15)"],
    [1, "rgba(125,211,252,0)"],
  ]);
  flareSprite = makeFlare(256);

  /* ---------- layout ---------- */
  function build() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // focal point = centre of the profile photo
    const av = hero.querySelector(".avatar");
    const hr = hero.getBoundingClientRect();
    if (av) {
      const r = av.getBoundingClientRect();
      focal = { x: r.left - hr.left + r.width / 2, y: r.top - hr.top + r.height / 2 };
    } else focal = { x: W / 2, y: H * 0.25 };

    const n = Math.round(clamp((W * H) / (coarse ? 380 : 190), 700, coarse ? 1500 : 3400));
    const narrow = W < 640;
    const halfW = narrow ? W * 0.72 : Math.max(W * 0.55, 380);
    const A = H * (narrow ? 0.3 : 0.5); // how far the arc drops at its ends
    parts = [];
    for (let i = 0; i < n; i++) {
      const onBand = Math.random() < 0.84;
      let hx, hy, edge = 1;
      if (onBand) {
        const u = (Math.random() * 2 - 1) * 1.15;
        const sigma = 16 + 58 * Math.abs(u);
        hx = focal.x + u * halfW + gauss() * 14;
        hy = focal.y + A * u * u + gauss() * sigma;
        edge = 1 - sstep(0.8, 1.15, Math.abs(u));
      } else {
        hx = rand(0, W);
        hy = rand(0, H);
        edge = 0.55;
      }
      const z = Math.pow(Math.random(), 1.6) * 0.8 + 0.2; // most particles far away
      const warm = Math.random() < 0.06;
      parts.push({
        hx, hy, x: hx, y: hy, vx: 0, vy: 0, ix: 0, iy: 0,
        z,
        s: 0.6 + z * (onBand ? 1.5 : 1.0),
        a: (0.35 + 0.65 * z) * edge * (onBand ? 1 : 0.55),
        c: warm ? 4 : (Math.random() * 4) | 0,
        ph: rand(0, Math.PI * 2),
        tw: rand(0.6, 1.8),
        th: 0.05 + 0.75 * Math.random(), // scroll progress at which this particle lets go
        fs: rand(0.6, 1.4),               // fall speed
        dx: gauss() * 40,                 // sideways drift while falling
      });
    }
    // nebula haze along the band (painted once per layout)
    haze = document.createElement("canvas");
    haze.width = Math.ceil(W / 2);
    haze.height = Math.ceil(H / 2);
    const hz = haze.getContext("2d");
    hz.scale(0.5, 0.5);
    for (let k = 0; k < 140; k++) {
      const u = (Math.random() * 2 - 1) * 1.05;
      const x = focal.x + u * halfW;
      const y = focal.y + A * u * u + gauss() * (12 + 40 * Math.abs(u));
      const r = 40 + 70 * Math.random();
      const g = hz.createRadialGradient(x, y, 0, x, y, r);
      const a = 0.05 * (1 - Math.abs(u) / 1.1);
      g.addColorStop(0, `rgba(56,189,248,${a})`);
      g.addColorStop(1, "rgba(56,189,248,0)");
      hz.fillStyle = g;
      hz.fillRect(x - r, y - r, r * 2, r * 2);
    }

    // group by colour so the draw loop changes fillStyle only a few times
    parts.sort((p, q) => p.c - q.c);

    // bright stars: the nearest band particles, drawn with a glow sprite
    const want = coarse ? 16 : 38;
    stars = parts
      .filter((p) => p.z > 0.75 && p.a > 0.5)
      .sort(() => Math.random() - 0.5)
      .slice(0, want)
      .map((p) => ((p.star = rand(5, 11)), p));
  }

  /* ---------- per frame ---------- */
  function progress() {
    // 0 while the hero fills the screen, 1 once most of it has scrolled away
    const r = hero.getBoundingClientRect();
    return clamp(-r.top / (r.height * 0.8));
  }

  function draw(now, animate) {
    const t = now * 0.001;
    const p = reduced ? 0 : progress();
    par.x += (mouse.tx - par.x) * 0.05;
    par.y += (mouse.ty - par.y) * 0.05;

    ctx.clearRect(0, 0, W, H);

    // focal glow + flare, breathing slowly, fading as the hero dissolves
    const fade = 1 - sstep(0, 0.6, p);
    if (fade > 0) {
      const pulse = 1 + 0.04 * Math.sin(t * 1.3);
      const gs = Math.min(W, 900) * 0.9 * pulse;
      ctx.globalAlpha = 0.9 * fade;
      ctx.drawImage(glowSprite, focal.x - gs / 2, focal.y - gs / 2, gs, gs);
      const fsz = 210 * pulse;
      ctx.globalAlpha = (0.55 + 0.15 * Math.sin(t * 2.1)) * fade;
      ctx.drawImage(flareSprite, focal.x - fsz / 2, focal.y - fsz / 2, fsz, fsz);
      if (haze) {
        ctx.globalAlpha = fade;
        ctx.drawImage(haze, par.x * 10, par.y * 6, W, H);
      }
    }

    // particles
    const R = coarse ? 0 : 120; // cursor carve radius
    let lastC = -1;
    for (let i = 0; i < parts.length; i++) {
      const q = parts[i];
      let tx = q.hx, ty = q.hy;
      if (animate) {
        tx += Math.sin(t * 0.35 + q.ph) * 2.4 * q.z + par.x * q.z * 26;
        ty += Math.cos(t * 0.28 + q.ph) * 2.4 * q.z + par.y * q.z * 16;
        if (R) {
          const dx = q.x - mouse.x, dy = q.y - mouse.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < R * R) {
            const d = Math.sqrt(d2) || 1;
            const push = (1 - d / R) * (1 - d / R) * R * 0.9;
            tx += (dx / d) * push;
            ty += (dy / d) * push;
          }
        }
        q.ix *= 0.9;
        q.iy *= 0.9;
        q.vx = (q.vx + (tx - q.x) * 0.055) * 0.82;
        q.vy = (q.vy + (ty - q.y) * 0.055) * 0.82;
        q.x += q.vx + q.ix;
        q.y += q.vy + q.iy;
      }

      // scroll dissolve: let go, fall with a little sideways drift, fade out
      let x = q.x, y = q.y, alpha = q.a;
      if (p > q.th) {
        const k = (p - q.th) / (1 - q.th);
        y += k * k * H * 1.2 * q.fs;
        x += q.dx * k;
        alpha *= 1 - k;
      }
      if (animate) alpha *= 0.7 + 0.3 * Math.sin(t * q.tw + q.ph);
      if (alpha < 0.03 || q.star) continue;
      if (q.c !== lastC) {
        ctx.fillStyle = `rgb(${PALETTE[q.c]})`;
        lastC = q.c;
      }
      ctx.globalAlpha = alpha;
      ctx.fillRect(x, y, q.s, q.s);
    }

    // bright stars + faint constellation lines between near neighbours
    ctx.lineWidth = 1;
    for (let i = 0; i < stars.length; i++) {
      const a = stars[i];
      for (let j = i + 1; j < stars.length; j++) {
        const b = stars[j];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < 130) {
          ctx.globalAlpha = 0.14 * (1 - d / 130) * fade;
          ctx.strokeStyle = "rgb(125, 211, 252)";
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }
    for (const s of stars) {
      let x = s.x, y = s.y, alpha = s.a;
      if (p > s.th) {
        const k = (p - s.th) / (1 - s.th);
        y += k * k * H * 1.2 * s.fs;
        x += s.dx * k;
        alpha *= 1 - k;
      }
      if (animate) alpha *= 0.75 + 0.25 * Math.sin(t * s.tw * 1.4 + s.ph);
      if (alpha < 0.03) continue;
      const sz = s.star * (s.c === 4 ? 1.2 : 1);
      ctx.globalAlpha = alpha;
      ctx.drawImage(starSprite, x - sz / 2, y - sz / 2, sz, sz);
    }

    // shockwaves
    for (let w = waves.length - 1; w >= 0; w--) {
      const wave = waves[w];
      wave.r += 7;
      const life = 1 - wave.r / wave.max;
      if (life <= 0) {
        waves.splice(w, 1);
        continue;
      }
      for (const q of parts) {
        const dx = q.x - wave.x, dy = q.y - wave.y;
        const d = Math.hypot(dx, dy) || 1;
        if (Math.abs(d - wave.r) < 14) {
          q.ix += (dx / d) * 1.6 * life;
          q.iy += (dy / d) * 1.6 * life;
        }
      }
      ctx.globalAlpha = 0.45 * life;
      ctx.strokeStyle = "rgb(125, 211, 252)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, wave.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- loop control ---------- */
  let raf = 0, onScreen = true;
  function frame(now) {
    raf = 0;
    if (!onScreen || document.hidden) return;
    draw(now, true);
    raf = requestAnimationFrame(frame);
  }
  function start() {
    if (!raf && !reduced) raf = requestAnimationFrame(frame);
  }
  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([e]) => {
      onScreen = e.isIntersecting;
      onScreen ? start() : stop();
    }).observe(hero);
  }
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));

  /* ---------- input ---------- */
  hero.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    const r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) * (W / r.width);
    mouse.y = (e.clientY - r.top) * (H / r.height);
    mouse.tx = mouse.x / W - 0.5;
    mouse.ty = mouse.y / H - 0.5;
  });
  hero.addEventListener("pointerleave", () => {
    mouse.x = mouse.y = -1e4;
    mouse.tx = mouse.ty = 0;
  });
  hero.addEventListener("click", (e) => {
    if (reduced || e.target.closest("a, button")) return;
    const r = canvas.getBoundingClientRect();
    waves.push({
      x: (e.clientX - r.left) * (W / r.width),
      y: (e.clientY - r.top) * (H / r.height),
      r: 0,
      max: Math.max(W, H) * 0.5,
    });
    if (waves.length > 3) waves.shift();
  });

  let lastW = 0, lastH = 0, rz;
  function relayout() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (w === lastW && Math.abs(h - lastH) < 80 && parts.length) return; // ignore mobile URL-bar jiggle
    lastW = w;
    lastH = h;
    build();
    if (reduced) draw(0, false);
  }
  window.addEventListener("resize", () => {
    clearTimeout(rz);
    rz = setTimeout(relayout, 150);
  });
  // the photo may move once fonts load: re-anchor the focal star
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { lastW = 0; relayout(); });

  relayout();
  if (reduced) draw(0, false);
  else start();
})();
