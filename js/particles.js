/*
 * Lightweight interactive particle network (no dependencies).
 * - Particles drift and link to nearby neighbours with lines.
 * - Hovering connects particles to the cursor ("grab").
 * - Clicking spawns a few extra particles ("push").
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
  };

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
    };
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
  }

  function step() {
    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      // wrap around edges
      if (p.x < -10) p.x = width + 10;
      else if (p.x > width + 10) p.x = -10;
      if (p.y < -10) p.y = height + 10;
      else if (p.y > height + 10) p.y = -10;
    }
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

    // dots
    for (const p of particles) {
      ctx.fillStyle = `rgba(${config.color}, ${p.a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function loop() {
    step();
    draw();
    requestAnimationFrame(loop);
  }

  // --- interaction (listen on the hero so the text overlay doesn't block it)
  const host = canvas.parentElement;
  host.addEventListener("mousemove", (e) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
  });
  host.addEventListener("mouseleave", () => {
    mouse.x = mouse.y = null;
  });
  host.addEventListener("click", (e) => {
    if (e.target.closest("a")) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    for (let i = 0; i < config.pushCount; i++) particles.push(makeParticle(x, y));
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
  else loop();
})();
