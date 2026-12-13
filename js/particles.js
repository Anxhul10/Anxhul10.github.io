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
  let born = []; // little stars created by clicks
  const G = { halfW: 1, A: 1 }; // arc geometry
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
    G.halfW = halfW;
    G.A = A;
    parts = [];
    for (let i = 0; i < n; i++) {
      const onBand = Math.random() < 0.84;
      let hx, hy, edge = 1, band = null, dvx = 0, dvy = 0;
      if (onBand) {
        // band particles flow slowly along the arc (u = position along it)
        band = {
          u: (Math.random() * 2 - 1) * 1.15,
          du: rand(0.0003, 0.0011) * (Math.random() < 0.7 ? 1 : -1),
          ox: gauss() * 14,
          g: gauss(),
        };
        hx = focal.x + band.u * halfW + band.ox;
        hy = focal.y + A * band.u * band.u + band.g * (16 + 58 * Math.abs(band.u));
      } else {
        // free stars drift across the sky and wrap around, like the original network
        hx = rand(0, W);
        hy = rand(0, H);
        edge = 0.55;
        const ang = rand(0, Math.PI * 2), sp = rand(0.12, 0.5);
        dvx = Math.cos(ang) * sp;
        dvy = Math.sin(ang) * sp;
      }
      const z = Math.pow(Math.random(), 1.6) * 0.8 + 0.2; // most particles far away
      const warm = Math.random() < 0.06;
      parts.push({
        hx, hy, x: hx, y: hy, vx: 0, vy: 0, ix: 0, iy: 0, band, dvx, dvy,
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
      let edge = 1;
      if (q.band) {
        const b = q.band;
        if (animate) {
          b.u += b.du;
          if (b.u > 1.15 || b.u < -1.15) {
            b.u += b.u > 0 ? -2.3 : 2.3; // re-enter at the other end (invisible there)
            q.wrap = true;
          }
        }
        q.hx = focal.x + b.u * G.halfW + b.ox;
        q.hy = focal.y + G.A * b.u * b.u + b.g * (16 + 58 * Math.abs(b.u));
        edge = 1 - sstep(0.8, 1.15, Math.abs(b.u));
      } else if (animate) {
        q.hx += q.dvx;
        q.hy += q.dvy;
        if (q.hx < -10) (q.hx = W + 10), (q.wrap = true);
        else if (q.hx > W + 10) (q.hx = -10), (q.wrap = true);
        if (q.hy < -10) (q.hy = H + 10), (q.wrap = true);
        else if (q.hy > H + 10) (q.hy = -10), (q.wrap = true);
      }
      if (q.wrap) {
        q.x = q.hx;
        q.y = q.hy;
        q.vx = q.vy = 0;
        q.wrap = false;
      }
      let tx = q.hx, ty = q.hy;
      if (animate) {
        tx += Math.sin(t * 0.45 + q.ph) * 4 * q.z + par.x * q.z * 26;
        ty += Math.cos(t * 0.38 + q.ph) * 4 * q.z + par.y * q.z * 16;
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
      let x = q.x, y = q.y, alpha = q.a * edge;
      q.edge = edge;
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
          ctx.globalAlpha = 0.14 * (1 - d / 130) * fade * Math.min(a.edge ?? 1, b.edge ?? 1);
          ctx.strokeStyle = "rgb(125, 211, 252)";
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }
    for (const s of stars) {
      let x = s.x, y = s.y, alpha = s.a * (s.edge ?? 1);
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

    // little stars born from clicks: burst out, slow down, then drift and twinkle like the rest
    for (const b of born) {
      if (animate) {
        b.age++;
        b.vx = b.vx * 0.95 + b.dvx * 0.05;
        b.vy = b.vy * 0.95 + b.dvy * 0.05;
        b.x += b.vx;
        b.y += b.vy;
        if (b.x < -10) b.x = W + 10;
        else if (b.x > W + 10) b.x = -10;
        if (b.y < -10) b.y = H + 10;
        else if (b.y > H + 10) b.y = -10;
      }
      let x = b.x, y = b.y;
      let alpha = b.a * Math.min(1, b.age / 18) * (b.dying ? Math.max(0, 1 - (b.age - b.dying) / 40) : 1);
      if (p > b.th) {
        const k = (p - b.th) / (1 - b.th);
        y += k * k * H * 1.2;
        alpha *= 1 - k;
      }
      if (animate) alpha *= 0.65 + 0.35 * Math.sin(t * b.tw + b.ph);
      if (alpha < 0.03) continue;
      ctx.globalAlpha = alpha;
      if (b.glow) {
        const sz = b.glow * (b.age < 25 ? 1.6 - b.age / 40 : 1); // bright flash at birth
        ctx.drawImage(starSprite, x - sz / 2, y - sz / 2, sz, sz);
      } else {
        ctx.fillStyle = `rgb(${PALETTE[b.c]})`;
        ctx.fillRect(x, y, b.s, b.s);
      }
    }
    if (animate) born = born.filter((b) => !b.dying || b.age - b.dying < 40);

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
  let lastNow = 0;
  function frame(now) {
    raf = 0;
    if (!onScreen || document.hidden) {
      lastNow = 0;
      return;
    }
    const dt = lastNow ? Math.min(50, now - lastNow) : 16;
    lastNow = now;
    draw(now, true);
    if (game.on) drawGame(dt);
    raf = requestAnimationFrame(frame);
  }
  function start() {
    if (!raf && !reduced) raf = requestAnimationFrame(frame);
  }
  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    lastNow = 0;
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
  /* little stars: burst out of a point, then join the drifting sky */
  function burst(x, y, count, gold) {
    for (let k = 0; k < count; k++) {
      const ang = rand(0, Math.PI * 2), sp = rand(1.2, gold ? 5.5 : 4.5);
      const dang = rand(0, Math.PI * 2), dsp = rand(0.1, 0.4);
      born.push({
        x, y,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
        dvx: Math.cos(dang) * dsp, dvy: Math.sin(dang) * dsp,
        s: rand(0.8, 1.9), a: rand(0.55, 1),
        c: gold ? 4 : (Math.random() * PALETTE.length) | 0,
        glow: Math.random() < (gold ? 0.5 : 0.3) ? rand(5, 10) : 0,
        tw: rand(0.8, 2.2), ph: rand(0, Math.PI * 2), th: 0.05 + 0.75 * Math.random(), age: 0,
      });
    }
    // keep it bounded: the oldest clicked stars fade out
    const alive = born.filter((q) => !q.dying);
    for (let k = 0; k < alive.length - 260; k++) alive[k].dying = alive[k].age;
  }
  function ripple(x, y, max) {
    waves.push({ x, y, r: 0, max: max || Math.max(W, H) * 0.5 });
    if (waves.length > 3) waves.shift();
  }

  hero.addEventListener("click", (e) => {
    if (reduced || e.target.closest("a, button, .game-end")) return;
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) * (W / r.width);
    const y = (e.clientY - r.top) * (H / r.height);
    if (game.on) return game.hit(x, y);
    burst(x, y, 14 + ((Math.random() * 8) | 0));
    ripple(x, y);
  });

  /* ================= Star Catcher: a 30-second mini-game in the galaxy ================= */
  const goldSprite = radialSprite(64, [
    [0, "rgba(255,251,235,1)"],
    [0.18, "rgba(253,224,71,0.9)"],
    [0.45, "rgba(251,191,36,0.3)"],
    [1, "rgba(251,191,36,0)"],
  ]);
  const ROUND = 30000;
  const game = {
    on: false, t: 0, score: 0, combo: 1, lastHit: -1e9, caught: 0,
    targets: [], comet: null, nextSpawn: 0, nextComet: 0, floaters: [],
    best: +(localStorage.getItem("starcatcher-best") || 0),
  };

  // HUD + controls (DOM, so text stays crisp and accessible)
  const ui = document.createElement("div");
  ui.className = "game";
  ui.innerHTML = `
    <button type="button" class="game-play" aria-describedby="game-help">
      <span class="game-play-icon" aria-hidden="true">▶</span> Play Star Catcher
    </button>
    <span id="game-help" class="sr-only">A 30-second mini-game: click the gold stars before they fade.</span>
    <div class="game-hud" hidden>
      <span class="game-score"><b>0</b> pts</span>
      <span class="game-combo">×1</span>
      <span class="game-time"><i></i></span>
      <button type="button" class="game-quit" aria-label="Stop the game">✕</button>
    </div>
    <div class="game-end" role="dialog" aria-labelledby="game-end-title" hidden>
      <p class="game-end-kicker">Star Catcher</p>
      <p id="game-end-title" class="game-end-score"></p>
      <p class="game-end-best"></p>
      <div class="game-end-actions">
        <button type="button" class="game-again">Play again</button>
        <a href="#projects" class="game-projects">See my projects ↓</a>
      </div>
    </div>
    <p class="sr-only" aria-live="polite" id="game-live"></p>`;
  hero.append(ui);
  const $ = (sel) => ui.querySelector(sel);
  const hud = $(".game-hud"), endCard = $(".game-end"), live = $("#game-live");

  game.start = () => {
    Object.assign(game, { on: true, t: 0, score: 0, combo: 1, lastHit: -1e9, caught: 0, targets: [], comet: null, nextSpawn: 300, nextComet: 6000, floaters: [] });
    hero.classList.add("playing");
    $(".game-play").hidden = true;
    endCard.hidden = true;
    hud.hidden = false;
    live.textContent = "Game started. Catch the gold stars.";
    game.render();
    start();
  };
  game.stop = (finished) => {
    game.on = false;
    game.targets = [];
    game.comet = null;
    hero.classList.remove("playing");
    hud.hidden = true;
    if (!finished) {
      $(".game-play").hidden = false;
      return;
    }
    const newBest = game.score > game.best;
    if (newBest) {
      game.best = game.score;
      try { localStorage.setItem("starcatcher-best", game.best); } catch (e) {}
    }
    $(".game-end-score").textContent = `${game.score} points · ${game.caught} stars caught`;
    $(".game-end-best").textContent = newBest ? "New best score!" : `Best: ${game.best}`;
    endCard.hidden = false;
    live.textContent = `Game over. ${game.score} points. ${newBest ? "New best score." : "Best " + game.best + "."}`;
    $(".game-again").focus({ preventScroll: true });
  };
  game.render = () => {
    $(".game-score b").textContent = game.score;
    $(".game-combo").textContent = "×" + game.combo;
    $(".game-combo").classList.toggle("hot", game.combo > 1);
    $(".game-time i").style.transform = `scaleX(${Math.max(0, 1 - game.t / ROUND)})`;
  };

  function spawnTarget() {
    // anywhere in the sky, away from the very edges
    const life = rand(1400, 2400) * (game.t > ROUND * 0.6 ? 0.8 : 1); // a bit faster near the end
    game.targets.push({ x: rand(W * 0.06, W * 0.94), y: rand(H * 0.08, H * 0.88), r: coarse ? 22 : rand(13, 18), born: game.t, life });
  }
  function spawnComet() {
    const fromLeft = Math.random() < 0.5;
    const y = rand(H * 0.1, H * 0.55);
    game.comet = { x: fromLeft ? -40 : W + 40, y, vx: (fromLeft ? 1 : -1) * rand(5, 7), vy: rand(0.5, 1.6), trail: [] };
  }

  game.hit = (x, y) => {
    const slop = coarse ? 14 : 8;
    let points = 0;
    if (game.comet && Math.hypot(x - game.comet.x, y - game.comet.y) < 26 + slop) {
      points = 50;
      game.comet = null;
    } else {
      const i = game.targets.findIndex((tg) => Math.hypot(x - tg.x, y - tg.y) < tg.r + slop);
      if (i >= 0) {
        points = 10;
        game.targets.splice(i, 1);
      }
    }
    if (!points) {
      game.combo = 1; // a miss breaks the combo
      ripple(x, y, 60);
      game.render();
      return;
    }
    game.combo = game.t - game.lastHit < 1200 ? Math.min(5, game.combo + 1) : 1;
    game.lastHit = game.t;
    const gained = points * game.combo;
    game.score += gained;
    game.caught++;
    game.floaters.push({ x, y, text: "+" + gained, age: 0, big: points > 10 });
    burst(x, y, points > 10 ? 26 : 12, true);
    ripple(x, y, 140);
    game.render();
  };

  function drawGame(dt) {
    game.t += dt;
    if (game.t >= ROUND) return game.stop(true);

    // keep 3–5 targets in the sky
    game.nextSpawn -= dt;
    const want = game.t < ROUND * 0.5 ? 3 : 5;
    if (game.nextSpawn <= 0 && game.targets.length < want) {
      spawnTarget();
      game.nextSpawn = rand(250, 650);
    }
    game.nextComet -= dt;
    if (game.nextComet <= 0 && !game.comet) {
      spawnComet();
      game.nextComet = rand(6000, 9000);
    }

    // targets: gold stars with a shrinking timer ring
    game.targets = game.targets.filter((tg) => game.t - tg.born < tg.life);
    for (const tg of game.targets) {
      const k = (game.t - tg.born) / tg.life;
      const appear = Math.min(1, (game.t - tg.born) / 180);
      const pulse = 1 + 0.12 * Math.sin(game.t / 90);
      const sz = tg.r * 2.6 * pulse * appear;
      ctx.globalAlpha = 1 - k * 0.5;
      ctx.drawImage(goldSprite, tg.x - sz, tg.y - sz, sz * 2, sz * 2);
      ctx.strokeStyle = "rgb(253, 224, 71)";
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.8;
      ctx.beginPath();
      ctx.arc(tg.x, tg.y, tg.r + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - k));
      ctx.stroke();
    }

    // comet: fast, worth 50
    const c = game.comet;
    if (c) {
      c.x += c.vx;
      c.y += c.vy;
      c.trail.push([c.x, c.y]);
      if (c.trail.length > 18) c.trail.shift();
      c.trail.forEach(([tx, ty], i) => {
        ctx.globalAlpha = (i / c.trail.length) * 0.6;
        ctx.drawImage(starSprite, tx - 6, ty - 6, 12, 12);
      });
      ctx.globalAlpha = 1;
      ctx.drawImage(glowSprite, c.x - 26, c.y - 26, 52, 52);
      if (c.x < -60 || c.x > W + 60 || c.y > H + 60) game.comet = null;
    }

    // floating "+points"
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    game.floaters = game.floaters.filter((f) => f.age < 50);
    for (const f of game.floaters) {
      f.age++;
      ctx.globalAlpha = 1 - f.age / 50;
      ctx.fillStyle = f.big ? "rgb(125, 211, 252)" : "rgb(253, 224, 71)";
      ctx.font = `700 ${f.big ? 22 : 16}px Inter, system-ui, sans-serif`;
      ctx.fillText(f.text, f.x, f.y - f.age * 0.9);
    }
    ctx.globalAlpha = 1;
    game.render();
  }

  $(".game-play").addEventListener("click", game.start);
  $(".game-again").addEventListener("click", game.start);
  $(".game-quit").addEventListener("click", () => game.stop(false));
  $(".game-projects").addEventListener("click", () => (endCard.hidden = true, ($(".game-play").hidden = false)));
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && game.on) game.stop(false);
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
