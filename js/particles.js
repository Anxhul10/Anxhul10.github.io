/*
 * Lightweight interactive particle network (no dependencies).
 * - Particles drift and link to nearby neighbours with lines.
 * - Hovering connects particles to the cursor ("grab").
 * - Clicking spawns a few extra particles ("push") and sends out a shockwave ring.
 * - Particles near the cursor turn into code glyphs.
 *
 * Other scripts can draw into the same canvas and frame loop through
 * window.heroCanvas.addLayer({ step, draw, resize, click, hover }) — see js/aquarium.js.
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
  const layers = [];

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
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
    while (particles.length < target) particles.push(makeParticle());
    if (particles.length > target) particles.length = target;

    for (const l of layers) l.resize && l.resize(width, height);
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
    for (const p of particles) {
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

    for (const l of layers) l.step && l.step(now);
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
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < ld2) {
          const o = config.linkOpacity * (1 - Math.sqrt(d2) / config.linkDistance);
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
          const o = 0.8 * (1 - d / config.grabDistance);
          ctx.strokeStyle = `rgba(125, 211, 252, ${o})`;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(mouse.x, mouse.y);
          ctx.stroke();
        }
      }
    }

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
      const d = mouse.x === null ? Infinity : Math.hypot(p.x - mouse.x, p.y - mouse.y);
      if (d < gd) {
        const k = 1 - d / gd;
        ctx.fillStyle = `rgba(125, 211, 252, ${0.45 + 0.55 * k})`;
        ctx.fillText(p.g, p.x, p.y);
      } else {
        ctx.fillStyle = `rgba(${config.color}, ${p.a})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // extra layers paint on top of the network
    for (const l of layers) {
      if (!l.draw) continue;
      ctx.save();
      l.draw(ctx);
      ctx.restore();
    }
  }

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
    for (const l of layers) l.hover && l.hover(mouse.x, mouse.y);
  });
  host.addEventListener("mouseleave", () => {
    mouse.x = mouse.y = null;
    for (const l of layers) l.hover && l.hover(null, null);
  });
  host.addEventListener("click", (e) => {
    if (e.target.closest("a, button")) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    // a layer can claim the click (e.g. dropping fish food); otherwise: the usual push + shockwave
    for (const l of layers) if (l.click && l.click(x, y)) return;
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

  window.heroCanvas = {
    canvas,
    reducedMotion,
    addWave,
    addLayer(layer) {
      layers.push(layer);
      if (layer.resize && width) layer.resize(width, height);
      return () => {
        const i = layers.indexOf(layer);
        if (i >= 0) layers.splice(i, 1);
      };
    },
  };

  resize();
  if (reducedMotion) draw();
  else requestAnimationFrame(loop);
})();
