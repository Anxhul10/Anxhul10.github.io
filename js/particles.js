/*
 * Lightweight interactive particle network (no dependencies).
 * - Particles drift and link to nearby neighbours with lines.
 * - Hovering connects particles to the cursor ("grab").
 * - Clicking spawns a few extra particles ("push") and sends out a shockwave ring.
 * - Particles near the cursor turn into code glyphs.
 * - A few faint asteroids drift through; clicking one breaks it apart
 *   (shockwave + fading fragments from the same particle system).
 */
(() => {
  const canvas = document.getElementById("particles");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  const config = {
    color: "255, 255, 255",
    density: 9000,        // px² per particle — lower = more particles
    maxParticles: 160,
    minSize: 1,
    maxSize: 3,
    speed: 0.6,
    linkDistance: 140,
    linkOpacity: 0.35,
    grabDistance: 180,
    pushCount: 4,
    glyphDistance: 120,   // particles this close to the cursor render as glyphs
    waveSpeed: 9,         // px per frame
    waveForce: 6,
  };
  const GLYPHS = ["{", "}", "<", ">", "/", ";", "=", "0", "1", "*", "#", "+"];
  const waves = [];

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const coarsePointer = window.matchMedia("(pointer: coarse)").matches;
  const mouse = { x: null, y: null };
  let particles = [];
  let width = 0;
  let height = 0;
  let dpr = 1;

  const rand = (min, max) => Math.random() * (max - min) + min;

  function makeParticle(x, y) {
    const angle = rand(0, Math.PI * 2);
    const speed = rand(0.2, 1) * config.speed;
    return {
      x: x ?? rand(0, width),
      y: y ?? rand(0, height),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: rand(config.minSize, config.maxSize),
      a: rand(0.4, 0.9),
      ix: 0, // shockwave impulse, decays back to the drift
      iy: 0,
      g: GLYPHS[(Math.random() * GLYPHS.length) | 0],
    };
  }

  function addWave(x, y, max) {
    waves.push({ x, y, r: 0, max, life: 1 });
    if (waves.length > 4) waves.shift();
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const target = Math.min(config.maxParticles, Math.floor((width * height) / config.density));
    const base = particles.filter((p) => !p.frag);
    while (base.length < target) base.push(makeParticle());
    if (base.length > target) base.length = target;
    particles = base.concat(particles.filter((p) => p.frag));

    asteroids.resize();
  }

  function step(now) {
    // shockwaves: push particles the ring is passing through
    for (let w = waves.length - 1; w >= 0; w--) {
      const wave = waves[w];
      wave.r += config.waveSpeed;
      wave.life = 1 - wave.r / wave.max;
      if (wave.life <= 0) { waves.splice(w, 1); continue; }
      for (const p of particles) {
        const dx = p.x - wave.x, dy = p.y - wave.y;
        const d = Math.hypot(dx, dy) || 1;
        if (Math.abs(d - wave.r) < 18) {
          const f = config.waveForce * wave.life;
          p.ix += (dx / d) * f * 0.25;
          p.iy += (dy / d) * f * 0.25;
        }
      }
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      // asteroid fragments fade out and are dropped
      if (p.frag) {
        p.life -= p.decay;
        if (p.life <= 0) { particles.splice(i, 1); continue; }
      }
      p.ix *= 0.92;
      p.iy *= 0.92;
      p.x += p.vx + p.ix;
      p.y += p.vy + p.iy;
      // wrap around edges
      if (p.x < -10) p.x = width + 10;
      else if (p.x > width + 10) p.x = -10;
      if (p.y < -10) p.y = height + 10;
      else if (p.y > height + 10) p.y = -10;
    }

    asteroids.step(now);
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    const n = particles.length;
    const ld2 = config.linkDistance ** 2;

    // links between particles
    ctx.lineWidth = 1;
    for (let i = 0; i < n; i++) {
      const a = particles[i];
      for (let j = i + 1; j < n; j++) {
        const b = particles[j];
        if (a.frag && b.frag) continue; // debris doesn't web itself together
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < ld2) {
          let o = config.linkOpacity * (1 - Math.sqrt(d2) / config.linkDistance);
          if (a.frag) o *= a.life;
          if (b.frag) o *= b.life;
          ctx.strokeStyle = `rgba(${config.color}, ${o})`;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }

    // links to the cursor
    if (mouse.x !== null) {
      for (const p of particles) {
        const dx = p.x - mouse.x;
        const dy = p.y - mouse.y;
        const d = Math.hypot(dx, dy);
        if (d < config.grabDistance) {
          const o = 0.8 * (1 - d / config.grabDistance) * (p.frag ? p.life : 1);
          ctx.strokeStyle = `rgba(125, 211, 252, ${o})`;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(mouse.x, mouse.y);
          ctx.stroke();
        }
      }
    }

    // asteroids sit behind the dots and rings
    asteroids.draw();

    // shockwave rings
    for (const wave of waves) {
      ctx.strokeStyle = `rgba(125, 211, 252, ${0.5 * wave.life})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, wave.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.lineWidth = 1;

    // dots; near the cursor they become code glyphs
    const gd = config.glyphDistance;
    ctx.font = "600 12px ui-monospace, 'SF Mono', Menlo, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const p of particles) {
      const fade = p.frag ? p.life : 1;
      const d = mouse.x === null ? Infinity : Math.hypot(p.x - mouse.x, p.y - mouse.y);
      if (d < gd) {
        const k = 1 - d / gd;
        ctx.fillStyle = `rgba(125, 211, 252, ${(0.45 + 0.55 * k) * fade})`;
        ctx.fillText(p.g, p.x, p.y);
      } else {
        ctx.fillStyle = `rgba(${config.color}, ${p.a * fade})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /* ================= asteroids ================= */
  const asteroids = (() => {
    const SIZES = {
      small:  { r: 11, speed: [0.35, 0.6],  spin: 0.008, fragments: 7,  wave: 0.2 },
      medium: { r: 19, speed: [0.25, 0.45], spin: 0.005, fragments: 5,  wave: 0.28 },
      large:  { r: 30, speed: [0.18, 0.32], spin: 0.003, fragments: 18, wave: 0.45 },
    };
    const SPAWN_MIX = ["small", "medium", "medium", "large", "large"];
    const RESPAWN_AFTER_DESTROY = [4500, 8000]; // ms
    const RESPAWN_AFTER_EXIT = [1200, 3500];
    const DYING_FRAMES = 16;
    const MARGIN = 50;                          // off-canvas distance to spawn/retire at
    const HIT_PAD = coarsePointer ? 22 : 10;    // hitbox grows past the visible outline

    const list = [];
    const counterEl = document.getElementById("asteroid-count");
    const counterNum = counterEl && counterEl.querySelector("span");
    const avoid = { x: 0, y: 0, w: 0, h: 0 };   // hero text area, in canvas coords
    let enabled = !reducedMotion;
    let target = 3;
    let scale = 1;
    let destroyed = 0;
    let nextSpawn = 2000;                       // let the intro text settle first
    let hovered = null;
    let clock = 0;                              // last frame time, for respawn timers

    function inAvoid(x, y, pad = 0) {
      return x > avoid.x - pad && x < avoid.x + avoid.w + pad &&
             y > avoid.y - pad && y < avoid.y + avoid.h + pad;
    }

    // jagged outline + a couple of craters, built once per asteroid
    function buildShape(r) {
      const body = new Path2D();
      const verts = 9 + ((Math.random() * 4) | 0);
      for (let i = 0; i < verts; i++) {
        const t = (i / verts) * Math.PI * 2 + rand(-0.18, 0.18);
        const k = rand(0.72, 1.04);
        const px = Math.cos(t) * r * k, py = Math.sin(t) * r * k;
        if (i === 0) body.moveTo(px, py); else body.lineTo(px, py);
      }
      body.closePath();

      const craters = new Path2D();
      const placed = [];
      const nc = r > 15 ? 3 : 1;
      for (let tries = 0; placed.length < nc && tries < 20; tries++) {
        const t = rand(0, Math.PI * 2), d = rand(0.15, 0.5) * r;
        const cx = Math.cos(t) * d, cy = Math.sin(t) * d, cr = rand(0.09, 0.17) * r;
        if (placed.some((o) => Math.hypot(o.x - cx, o.y - cy) < o.r + cr + 2)) continue; // keep them apart
        placed.push({ x: cx, y: cy, r: cr });
        craters.moveTo(cx + cr, cy);
        craters.arc(cx, cy, cr, 0, Math.PI * 2);
      }

      // light from the top-left, kept fixed while the body spins (see draw)
      const shade = ctx.createRadialGradient(-r * 0.4, -r * 0.45, r * 0.1, 0, 0, r * 1.15);
      shade.addColorStop(0, "rgba(203, 213, 225, 0.20)");
      shade.addColorStop(0.55, "rgba(100, 116, 139, 0.10)");
      shade.addColorStop(1, "rgba(15, 23, 42, 0.30)");
      return { body, craters, shade };
    }

    function make(size, x, y, vx, vy) {
      const s = SIZES[size];
      const r = s.r * scale * rand(0.9, 1.1);
      return {
        size, x, y, vx, vy, r,
        rot: rand(0, Math.PI * 2),
        spin: s.spin * rand(0.6, 1.3) * (Math.random() < 0.5 ? -1 : 1),
        alpha: 0,          // fades in on spawn, dims behind the hero text
        hover: 0,
        entered: false,    // set once fully inside, so it can drift out later
        dying: 0,
        shape: buildShape(r),
      };
    }

    // enter from an edge, heading somewhere that isn't the hero text
    function spawn() {
      const size = SPAWN_MIX[(Math.random() * SPAWN_MIX.length) | 0];
      const edge = Math.random() < 0.7 ? (Math.random() < 0.5 ? 0 : 1) : (Math.random() < 0.5 ? 2 : 3);
      let x, y;
      if (edge === 0) { x = -MARGIN; y = rand(0.1, 0.9) * height; }
      else if (edge === 1) { x = width + MARGIN; y = rand(0.1, 0.9) * height; }
      else if (edge === 2) { x = rand(0.1, 0.9) * width; y = -MARGIN; }
      else { x = rand(0.1, 0.9) * width; y = height + MARGIN; }

      let tx = width / 2, ty = height / 2;
      for (let i = 0; i < 10; i++) {
        tx = rand(0.08, 0.92) * width;
        ty = rand(0.08, 0.92) * height;
        if (!inAvoid(tx, ty, 40)) break;
      }
      const [lo, hi] = SIZES[size].speed;
      const sp = rand(lo, hi);
      const d = Math.hypot(tx - x, ty - y) || 1;
      list.push(make(size, x, y, ((tx - x) / d) * sp, ((ty - y) / d) * sp));
    }

    function scheduleSpawn(now, [lo, hi]) {
      nextSpawn = Math.max(nextSpawn, now + rand(lo, hi));
    }

    function burst(a, count, force) {
      for (let i = 0; i < count; i++) {
        const t = rand(0, Math.PI * 2);
        const p = makeParticle(a.x + Math.cos(t) * a.r * 0.4, a.y + Math.sin(t) * a.r * 0.4);
        const f = rand(0.5, 1) * force;
        p.ix = Math.cos(t) * f;
        p.iy = Math.sin(t) * f;
        p.r = rand(0.8, 2.2);
        p.frag = true;
        p.life = 1;
        p.decay = rand(0.011, 0.02);
        particles.push(p);
      }
    }

    function destroy(a, now) {
      a.dying = DYING_FRAMES;
      if (a === hovered) setHovered(null);
      const s = SIZES[a.size];
      const big = Math.max(width, height);
      addWave(a.x, a.y, big * s.wave);
      burst(a, s.fragments, a.size === "large" ? 6 : 4);

      if (a.size === "medium") {
        // split: two smalls peel off sideways from the original heading
        const sp = Math.hypot(a.vx, a.vy) + 0.35;
        const h = Math.atan2(a.vy, a.vx);
        for (const side of [-1, 1]) {
          const t = h + side * rand(0.6, 1.1);
          const kid = make("small", a.x + Math.cos(t) * a.r * 0.5, a.y + Math.sin(t) * a.r * 0.5,
                           Math.cos(t) * sp, Math.sin(t) * sp);
          kid.entered = true;
          kid.alpha = 0.6;
          list.push(kid);
        }
      }

      destroyed++;
      if (counterNum) {
        counterNum.textContent = destroyed;
        counterEl.classList.add("scored");
      }
      scheduleSpawn(now, RESPAWN_AFTER_DESTROY);
    }

    function step(now) {
      if (!enabled) return;
      clock = now;
      let alive = 0;
      for (let i = list.length - 1; i >= 0; i--) {
        const a = list[i];
        if (a.dying) {
          if (--a.dying === 0) list.splice(i, 1);
          continue;
        }
        alive++;
        a.x += a.vx;
        a.y += a.vy;
        a.rot += a.spin;
        const inside = a.x > a.r && a.x < width - a.r && a.y > a.r && a.y < height - a.r;
        if (inside) a.entered = true;
        // drifted back out: retire it and let a fresh one come in later
        if (a.entered && (a.x < -MARGIN || a.x > width + MARGIN || a.y < -MARGIN || a.y > height + MARGIN)) {
          list.splice(i, 1);
          alive--;
          scheduleSpawn(now, RESPAWN_AFTER_EXIT);
          continue;
        }
        const goal = inAvoid(a.x, a.y, a.r) ? 0.35 : 1;
        a.alpha += (goal - a.alpha) * 0.03;
        a.hover += ((a === hovered ? 1 : 0) - a.hover) * 0.15;
      }
      if (alive < target && now >= nextSpawn) {
        spawn();
        nextSpawn = now + rand(1500, 3000); // stagger arrivals
      }
    }

    function draw() {
      if (!enabled) return;
      for (const a of list) {
        let alpha = a.alpha, grow = 1;
        if (a.dying) {
          const k = a.dying / DYING_FRAMES; // 1 → 0
          alpha *= k * k;
          grow = 1 + (1 - k) * 0.4;
        }
        if (alpha <= 0.01) continue;
        const { body, craters, shade } = a.shape;
        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.scale(grow, grow);
        ctx.rotate(a.rot);
        ctx.globalAlpha = alpha;

        ctx.save();
        ctx.clip(body);
        ctx.rotate(-a.rot);            // un-spin the shading so the light stays put
        ctx.fillStyle = shade;
        ctx.fillRect(-a.r * 1.2, -a.r * 1.2, a.r * 2.4, a.r * 2.4);
        ctx.restore();

        ctx.fillStyle = "rgba(15, 23, 42, 0.18)";
        ctx.fill(craters);
        ctx.strokeStyle = "rgba(226, 232, 240, 0.14)";
        ctx.lineWidth = 0.8;
        ctx.stroke(craters);

        ctx.strokeStyle = `rgba(226, 232, 240, ${0.32 + 0.33 * a.hover})`;
        ctx.lineWidth = 1 / grow;
        ctx.lineJoin = "round";
        ctx.stroke(body);
        ctx.restore();
      }
    }

    // nearest live asteroid whose (padded) hitbox contains the point
    function hit(x, y) {
      let best = null, bestD = Infinity;
      for (const a of list) {
        if (a.dying || a.alpha < 0.15) continue;
        const d = Math.hypot(x - a.x, y - a.y);
        if (d < a.r + HIT_PAD && d < bestD) { best = a; bestD = d; }
      }
      return best;
    }

    function setHovered(a) {
      if (a === hovered) return;
      hovered = a;
      canvas.parentElement.classList.toggle("on-asteroid", !!a);
    }

    function resize() {
      const narrow = width < 640;
      target = narrow ? 2 : 3;
      scale = Math.max(0.7, Math.min(1, Math.min(width, height) / 800));
      const content = document.querySelector(".hero-content");
      if (content) {
        const c = canvas.getBoundingClientRect();
        const r = content.getBoundingClientRect();
        avoid.x = r.left - c.left; avoid.y = r.top - c.top;
        avoid.w = r.width; avoid.h = r.height;
      }
    }

    if (counterEl) counterEl.hidden = !enabled;

    return {
      step, draw, resize, setHovered,
      // returns true when the click landed on (and destroyed) an asteroid
      click(x, y) {
        if (!enabled) return false;
        const a = hit(x, y);
        if (!a) return false;
        destroy(a, clock);
        return true;
      },
      hover(x, y) { if (enabled) setHovered(x === null ? null : hit(x, y)); },
    };
  })();

  /* ================= loop ================= */
  // skip work while the hero is scrolled out of view
  let onScreen = true;
  if ("IntersectionObserver" in window) {
    new IntersectionObserver((entries) => {
      onScreen = entries[0].isIntersecting;
    }).observe(canvas);
  }

  function loop(now) {
    if (onScreen) {
      step(now);
      draw();
    }
    requestAnimationFrame(loop);
  }

  // --- interaction (listen on the hero so the text overlay doesn't block it)
  const host = canvas.parentElement;
  host.addEventListener("mousemove", (e) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
    asteroids.hover(mouse.x, mouse.y);
  });
  host.addEventListener("mouseleave", () => {
    mouse.x = mouse.y = null;
    asteroids.hover(null, null);
  });
  host.addEventListener("click", (e) => {
    if (e.target.closest("a")) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (asteroids.click(x, y)) return;
    for (let i = 0; i < config.pushCount; i++) particles.push(makeParticle(x, y));
    addWave(x, y, Math.max(width, height) * 0.45);
    // keep the count bounded
    const cap = config.maxParticles + 60;
    if (particles.length > cap) particles.splice(0, particles.length - cap);
  });

  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 100);
  });

  resize();
  if (reducedMotion) draw();
  else requestAnimationFrame(loop);
})();
