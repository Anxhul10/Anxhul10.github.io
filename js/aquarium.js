/*
 * A tiny aquarium living in the hero canvas (no dependencies).
 * Five reef fish (art in js/fish-art.js) swim around the empty parts of the hero;
 * clicking/tapping open water drops food that sinks, a nearby fish notices it,
 * turns, swims over, and eats it.
 *
 * Runs inside the particle network's frame loop via window.heroCanvas.addLayer.
 * Clicking over the hero text still gives the network's usual shockwave.
 */
(() => {
  const hc = window.heroCanvas;
  const art = window.FishArt;
  const ui = document.getElementById("aquarium-ui");
  if (!hc || !art || !ui) return;
  if (hc.reducedMotion) return; // ui stays hidden; the hero stays still

  const canvas = hc.canvas;
  const fedEl = document.getElementById("fish-fed");
  const hintEl = document.getElementById("aquarium-hint");
  const toggle = document.getElementById("aquarium-toggle");

  const TAU = Math.PI * 2;
  const rand = (a, b) => Math.random() * (b - a) + a;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const coarse = window.matchMedia("(pointer: coarse)").matches;

  /* ---------- cast ---------- */
  // speed in px/frame, force = how hard it can accelerate/turn, notice = px it spots food from,
  // react = ms before it commits to a piece of food, every = ms between new wander goals
  const CAST = [
    { name: "Pip",     art: art.clownfish, len: 44, speed: 1.7, force: 0.07,  notice: 9999, react: 120, every: [1800, 3500], mind: "curious" },
    { name: "Rook",    art: art.tomato,    len: 50, speed: 1.25, force: 0.045, notice: 380, react: 500, every: [1500, 3000], mind: "guardian" },
    { name: "Indigo",  art: art.tang,      len: 54, speed: 1.8, force: 0.06,  notice: 420, react: 260, every: [2000, 4500], mind: "wanderer" },
    { name: "Sol",     art: art.idol,      len: 50, speed: 0.95, force: 0.03, notice: 300, react: 650, every: [6000, 10000], mind: "drifter" },
    { name: "Bramble", art: art.puffer,    len: 42, speed: 0.65, force: 0.025, notice: 260, react: 900, every: [5000, 9000], mind: "puffer" },
  ];

  const FOOD = {
    flake:  { r: 2.6, sink: 0.42, color: "#e8a33a", pieces: 1 },
    pellet: { r: 1.8, sink: 0.55, color: "#b8692a", pieces: 3 },
    bonus:  { r: 3.2, sink: 0.32, color: "#ffd56a", pieces: 1, glow: true },
  };
  const MAX_FOOD = 9;
  const MAX_BUBBLES = 18;
  const DROP_COOLDOWN = 650; // ms

  /* ---------- state ---------- */
  let width = 0, height = 0, scale = 1;
  let enabled = true;
  let clock = 0;
  let lastDrop = -Infinity;
  let fed = 0;
  let nextBubble = 0;
  let rectsAt = 0;
  const mouse = { x: null, y: null };
  const fish = [];
  const food = [];
  const bubbles = [];
  const hearts = [];
  const avoid = []; // hero text/avatar/links, canvas coords
  const pose = { tail: 0, fin: 0, mouth: 0, puff: 0, sway: 0 };
  let shafts = [];

  /* ---------- layout ---------- */
  const AVOID_SELECTORS = [".hero .avatar", ".hero .eyebrow", ".hero .title", ".hero .subtitle",
    ".hero .socials", ".hero .views", ".hero .scroll-hint", "#aquarium-ui", "#theme-toggle"];
  const range = document.createRange();

  // tight boxes around what's actually painted (text lines, not their full-width blocks)
  function measureAvoid() {
    const c = canvas.getBoundingClientRect();
    avoid.length = 0;
    for (const sel of AVOID_SELECTORS) {
      const el = document.querySelector(sel);
      if (!el || el.hidden) continue;
      let r;
      if (el.matches("img, a, button, #aquarium-ui")) r = el.getBoundingClientRect();
      else { range.selectNodeContents(el); r = range.getBoundingClientRect(); }
      if (!r.width || !r.height) continue;
      avoid.push({ x: r.left - c.left, y: r.top - c.top, w: r.width, h: r.height });
    }
  }

  function inAvoid(x, y, pad = 0) {
    for (const r of avoid) {
      if (x > r.x - pad && x < r.x + r.w + pad && y > r.y - pad && y < r.y + r.h + pad) return r;
    }
    return null;
  }

  function freePoint(pad = 30) {
    let x = width / 2, y = height / 2;
    for (let i = 0; i < 16; i++) {
      x = rand(40, width - 40);
      y = rand(50, height - 50);
      if (!inAvoid(x, y, pad * scale)) break;
    }
    return { x, y };
  }

  function buildShafts(ctx) {
    shafts = [0.18, 0.52, 0.8].map((fx, i) => {
      const x = fx * width;
      const g = ctx.createLinearGradient(0, 0, 0, height * 0.85);
      g.addColorStop(0, "rgba(186, 230, 253, 0.06)");
      g.addColorStop(1, "rgba(186, 230, 253, 0)");
      return { x, w: rand(60, 120) * scale, lean: rand(80, 160), g, phase: i * 2.1 };
    });
  }

  function cast() {
    const n = width < 640 ? 3 : width < 900 ? 4 : 5;
    return CAST.slice(0, n);
  }

  function makeFish(cfg) {
    const p = freePoint(60);
    const a = rand(0, TAU);
    return {
      cfg, x: p.x, y: p.y,
      vx: Math.cos(a) * 0.3, vy: Math.sin(a) * 0.3,
      tx: p.x, ty: p.y, retarget: 0,
      facing: Math.cos(a) >= 0 ? 1 : -1, dir: Math.cos(a) >= 0 ? 1 : -1,
      tilt: 0, phase: rand(0, TAU), fin: rand(0, TAU), sway: rand(0, TAU),
      mouth: 0, puff: 0, puffUntil: 0, nextPuff: rand(6000, 12000),
      alpha: 0, happy: 0,
      food: null, eyeing: null, eyeingAt: 0,
      glow: null,
    };
  }

  function resize(w, h) {
    width = w; height = h;
    scale = w < 640 ? 0.75 : w < 900 ? 0.88 : 1;
    measureAvoid();
    shafts = [];
    const want = cast();
    while (fish.length > want.length) fish.pop();
    while (fish.length < want.length) fish.push(makeFish(want[fish.length]));
    for (const f of fish) {
      f.x = clamp(f.x, 20, width - 20);
      f.y = clamp(f.y, 20, height - 20);
    }
  }

  /* ---------- behaviour ---------- */
  function wander(f, now) {
    const c = f.cfg;
    const pip = fish[0];
    let p;
    if (c.mind === "curious" && mouse.x !== null && !inAvoid(mouse.x, mouse.y, 30) && Math.random() < 0.35) {
      // come say hi, but keep a polite distance from the cursor
      const a = rand(0, TAU);
      p = { x: mouse.x + Math.cos(a) * 55 * scale, y: mouse.y + Math.sin(a) * 40 * scale };
    } else if (c.mind === "guardian" && pip !== f && Math.random() < 0.65) {
      // tag along a little behind Pip
      p = { x: pip.x - pip.dir * rand(50, 90) * scale, y: pip.y + rand(-30, 30) * scale };
    } else if (c.mind === "drifter") {
      // long, slow crossings
      for (let i = 0; i < 6; i++) {
        p = freePoint(50);
        if (Math.hypot(p.x - f.x, p.y - f.y) > width * 0.35) break;
      }
    } else if (c.mind === "puffer") {
      p = freePoint(50);
      p.x = f.x + (p.x - f.x) * 0.45;
      p.y = f.y + (p.y - f.y) * 0.45;
    } else {
      p = freePoint(40);
    }
    f.tx = clamp(p.x, 30, width - 30);
    f.ty = clamp(p.y, 40, height - 40);
    f.retarget = now + rand(c.every[0], c.every[1]);
  }

  function steer(f, tx, ty, maxSpeed, slowR) {
    const dx = tx - f.x, dy = ty - f.y;
    const d = Math.hypot(dx, dy) || 1;
    const sp = d < slowR ? maxSpeed * (d / slowR) : maxSpeed;
    return { x: (dx / d) * sp - f.vx, y: (dy / d) * sp - f.vy };
  }

  function mouthOf(f) {
    const d = f.cfg.len * scale * 0.48;
    return { x: f.x + f.facing * Math.cos(f.tilt) * d, y: f.y + Math.sin(f.tilt) * d };
  }

  // a free fish notices the nearest unclaimed food it can see, then commits after its reaction time
  function lookForFood(f, now) {
    if (f.food) return;
    if (f.eyeing && (f.eyeing.eaten || f.eyeing.claimedBy)) f.eyeing = null;
    if (!f.eyeing) {
      let best = null, bestD = f.cfg.notice * Math.max(1, width / 1200);
      for (const it of food) {
        if (it.claimedBy || it.eaten) continue;
        const d = Math.hypot(it.x - f.x, it.y - f.y);
        if (d < bestD) { best = it; bestD = d; }
      }
      if (best) { f.eyeing = best; f.eyeingAt = now + f.cfg.react; }
    } else if (now >= f.eyeingAt) {
      f.food = f.eyeing;
      f.eyeing = null;
      f.food.claimedBy = f;
    }
  }

  function eat(f, it) {
    it.eaten = true;
    if (it.claimedBy) it.claimedBy.food = null;
    f.food = null;
    f.mouth = 1;
    fed++;
    fedEl.textContent = fed;
    if (fed === 1) ui.classList.add("fed");
    const m = mouthOf(f);
    for (let i = 0; i < 2; i++) addBubble(m.x, m.y, 0.6);
    const isBonus = it.type === "bonus";
    hearts.push({ x: m.x, y: m.y - 6, life: 1, color: f.cfg.mind === "curious" ? "255, 160, 90" : "253, 164, 175" });
    if (isBonus) hearts.push({ x: m.x + 8, y: m.y - 2, life: 1.2, color: "255, 213, 106" });
    // Pip does a happy little flourish; everyone else gets a quick wiggle
    f.happy = f.cfg.mind === "curious" || isBonus ? 70 : 30;
  }

  function stepFish(f, i, now) {
    const c = f.cfg;
    const L = c.len * scale;
    lookForFood(f, now);

    let fx = 0, fy = 0;
    let maxSpeed = c.speed * scale;
    if (f.food) {
      const it = f.food;
      // lead the target a little: food keeps sinking while we swim
      const s = steer(f, it.x, it.y + it.vy * 12, maxSpeed * 1.35, 60 * scale);
      fx += s.x; fy += s.y;
      maxSpeed *= 1.35;
    } else {
      if (now >= f.retarget || Math.hypot(f.tx - f.x, f.ty - f.y) < 12) wander(f, now);
      if (c.mind === "wanderer" && Math.random() < 0.0025) {
        // sudden change of heart
        const p = freePoint(40);
        f.tx = p.x; f.ty = p.y;
      }
      const s = steer(f, f.tx, f.ty, maxSpeed, 110 * scale);
      fx += s.x; fy += s.y;
      fy += Math.sin(now * 0.0012 + f.sway) * 0.004; // gentle bob
    }

    // keep clear of the hero text unless chasing food that drifted there
    const chasingInside = f.food && inAvoid(f.food.x, f.food.y);
    if (!chasingInside) {
      const r = inAvoid(f.x, f.y, L * 0.5);
      if (r) {
        const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
        // push out the shorter way
        const ox = (f.x < cx ? r.x - L * 0.5 - f.x : r.x + r.w + L * 0.5 - f.x);
        const oy = (f.y < cy ? r.y - L * 0.5 - f.y : r.y + r.h + L * 0.5 - f.y);
        if (Math.abs(ox) < Math.abs(oy)) fx += Math.sign(ox) * c.force * 1.6;
        else fy += Math.sign(oy) * c.force * 1.6;
      }
    }

    // personal space
    for (let j = 0; j < fish.length; j++) {
      if (j === i) continue;
      const o = fish[j];
      const dx = f.x - o.x, dy = f.y - o.y;
      const min = (L + o.cfg.len * scale) * 0.55;
      const d2 = dx * dx + dy * dy;
      if (d2 < min * min && d2 > 0.01) {
        const d = Math.sqrt(d2);
        const k = (1 - d / min) * c.force * 4;
        fx += (dx / d) * k;
        fy += (dy / d) * k;
      }
    }

    // soft walls
    const m = 30;
    if (f.x < m) fx += c.force; else if (f.x > width - m) fx -= c.force;
    if (f.y < m) fy += c.force; else if (f.y > height - m) fy -= c.force;

    const fm = Math.hypot(fx, fy), lim = c.force * 3;
    if (fm > lim) { fx = (fx / fm) * lim; fy = (fy / fm) * lim; }
    f.vx += fx; f.vy += fy;
    const sp = Math.hypot(f.vx, f.vy);
    if (sp > maxSpeed) { f.vx = (f.vx / sp) * maxSpeed; f.vy = (f.vy / sp) * maxSpeed; }
    f.x += f.vx; f.y += f.vy;

    // turning: flip only with real horizontal intent, then ease through edge-on
    if (f.vx > 0.12) f.dir = 1; else if (f.vx < -0.12) f.dir = -1;
    f.facing += (f.dir - f.facing) * 0.09;
    const tilt = clamp(Math.atan2(f.vy, Math.abs(f.vx) + 0.15), -0.5, 0.5);
    f.tilt += (tilt - f.tilt) * 0.08;

    // swimming motion: faster tail beat with speed
    const norm = clamp(sp / (c.speed * scale), 0, 1.4);
    const beat = 0.09 + norm * 0.16 + (f.happy > 0 ? 0.18 : 0);
    f.phase += beat * (c.mind === "puffer" ? 0.8 : 1);
    f.fin += 0.12 + norm * 0.05;
    f.sway += 0.03;
    f.mouth *= 0.9;
    if (f.happy > 0) f.happy--;

    // Bramble's occasional puff
    if (c.mind === "puffer") {
      if (now > f.nextPuff && !f.food) { f.puffUntil = now + 1800; f.nextPuff = now + rand(9000, 16000); }
      f.puff += ((now < f.puffUntil ? 1 : 0) - f.puff) * 0.06;
    }

    // fade in, and dim when passing behind the text
    const goal = inAvoid(f.x, f.y) ? 0.35 : 1;
    f.alpha += (goal - f.alpha) * 0.04;

    // eat anything in reach — own claim first, then anything unclaimed
    const mo = mouthOf(f);
    const reach = (coarse ? 10 : 8) * scale + 4;
    for (const it of food) {
      if (it.eaten || (it.claimedBy && it.claimedBy !== f)) continue;
      if (Math.hypot(it.x - mo.x, it.y - mo.y) < reach + it.r) { eat(f, it); break; }
    }

    // the odd bubble from a fish
    if (Math.random() < 0.0015 && bubbles.length < MAX_BUBBLES) addBubble(mo.x, mo.y, 0.5);
  }

  /* ---------- food, bubbles, hearts ---------- */
  function dropFood(x, y) {
    const roll = Math.random();
    const type = roll < 0.12 ? "bonus" : roll < 0.45 ? "pellet" : "flake";
    const t = FOOD[type];
    for (let i = 0; i < t.pieces && food.length < MAX_FOOD; i++) {
      food.push({
        type, x: x + (t.pieces > 1 ? rand(-10, 10) : 0), y: y + (t.pieces > 1 ? rand(-4, 4) : 0),
        vy: 0, r: t.r * (0.85 + scale * 0.15), wob: rand(0, TAU),
        claimedBy: null, eaten: false, settledAt: 0, alpha: 1,
      });
    }
  }

  function stepFood(now) {
    for (let i = food.length - 1; i >= 0; i--) {
      const it = food[i];
      if (!it.eaten) {
        const t = FOOD[it.type];
        it.vy += (t.sink - it.vy) * 0.04;   // ease into a slow sink
        it.wob += 0.04;
        it.x += Math.sin(it.wob) * 0.25;
        const floor = height - 16;
        if (it.y < floor) it.y += it.vy;
        else if (!it.settledAt) { it.y = floor; it.vy = 0; it.settledAt = now; }
        // left alone on the bottom: dissolve
        if (it.settledAt && now - it.settledAt > 6000) it.alpha -= 0.02;
      } else {
        it.alpha -= 0.25;
      }
      if (it.alpha <= 0) {
        if (it.claimedBy) it.claimedBy.food = null;
        for (const f of fish) if (f.eyeing === it) f.eyeing = null;
        food.splice(i, 1);
      }
    }
  }

  function addBubble(x, y, size = 1) {
    if (bubbles.length >= MAX_BUBBLES) return;
    bubbles.push({ x, y, r: rand(1.2, 3) * size * (0.7 + scale * 0.3), vy: rand(0.35, 0.7), wob: rand(0, TAU), life: 1 });
  }

  function stepBubbles(now) {
    if (now > nextBubble) {
      addBubble(rand(0.05, 0.95) * width, height + 4, rand(0.7, 1.2));
      nextBubble = now + rand(900, 1800);
    }
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      b.y -= b.vy;
      b.wob += 0.05;
      b.x += Math.sin(b.wob) * 0.3;
      if (b.y < height * 0.12) b.life -= 0.02;
      if (b.life <= 0 || b.y < -10) bubbles.splice(i, 1);
    }
    for (let i = hearts.length - 1; i >= 0; i--) {
      const h = hearts[i];
      h.y -= 0.45;
      h.life -= 0.012;
      if (h.life <= 0) hearts.splice(i, 1);
    }
  }

  /* ---------- drawing ---------- */
  function drawShafts(ctx) {
    if (!shafts.length) buildShafts(ctx);
    for (const s of shafts) {
      ctx.globalAlpha = 0.6 + Math.sin(clock * 0.0004 + s.phase) * 0.4;
      ctx.fillStyle = s.g;
      ctx.beginPath();
      ctx.moveTo(s.x - s.w * 0.3, 0);
      ctx.lineTo(s.x + s.w * 0.3, 0);
      ctx.lineTo(s.x + s.lean + s.w, height * 0.85);
      ctx.lineTo(s.x + s.lean - s.w, height * 0.85);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawBubbles(ctx) {
    ctx.lineWidth = 1;
    for (const b of bubbles) {
      ctx.strokeStyle = `rgba(186, 230, 253, ${0.4 * b.life})`;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = `rgba(255, 255, 255, ${0.35 * b.life})`;
      ctx.beginPath();
      ctx.arc(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.3, 0, TAU);
      ctx.fill();
    }
  }

  function drawFood(ctx) {
    for (const it of food) {
      const t = FOOD[it.type];
      ctx.globalAlpha = clamp(it.alpha, 0, 1);
      if (t.glow) {
        ctx.fillStyle = "rgba(255, 213, 106, 0.18)";
        ctx.beginPath();
        ctx.arc(it.x, it.y, it.r * 3.2 + Math.sin(it.wob * 2) * 0.8, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = t.color;
      ctx.beginPath();
      if (it.type === "flake") ctx.ellipse(it.x, it.y, it.r * 1.3, it.r * 0.8, it.wob, 0, TAU);
      else ctx.arc(it.x, it.y, it.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawFish(ctx, f) {
    const L = f.cfg.len * scale;
    if (!f.glow) {
      f.glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      f.glow.addColorStop(0, `rgba(${f.cfg.art.glow}, 0.16)`);
      f.glow.addColorStop(1, `rgba(${f.cfg.art.glow}, 0)`);
    }
    const hop = f.happy > 0 ? Math.sin((f.happy / 70) * Math.PI) * 4 * scale : 0;

    ctx.save();
    ctx.translate(f.x, f.y - hop);
    ctx.globalAlpha = f.alpha;

    // soft light around the fish
    ctx.save();
    ctx.scale(L * 0.95, L * 0.75);
    ctx.fillStyle = f.glow;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, TAU);
    ctx.fill();
    ctx.restore();

    // turning = squash through edge-on; a sliver of width keeps it from vanishing
    const fx = Math.sign(f.facing || 1) * Math.max(0.12, Math.abs(f.facing));
    ctx.scale(fx, 1);
    ctx.rotate(f.tilt * Math.sign(f.facing || 1) + Math.sin(f.phase) * 0.035); // body follows the tail a touch
    ctx.scale(L / 100, L / 100);

    const norm = clamp(Math.hypot(f.vx, f.vy) / (f.cfg.speed * scale), 0, 1.3);
    pose.tail = Math.sin(f.phase) * (0.2 + norm * 0.2);
    pose.fin = f.fin;
    pose.mouth = f.mouth;
    pose.puff = f.puff;
    pose.sway = f.sway;
    f.cfg.art.draw(ctx, pose);
    ctx.restore();
  }

  function heartPath(ctx, x, y, s) {
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.35);
    ctx.bezierCurveTo(x - s, y - s * 0.35, x - s * 0.5, y - s, x, y - s * 0.45);
    ctx.bezierCurveTo(x + s * 0.5, y - s, x + s, y - s * 0.35, x, y + s * 0.35);
    ctx.closePath();
  }

  function drawHearts(ctx) {
    for (const h of hearts) {
      const a = clamp(h.life, 0, 1);
      ctx.fillStyle = `rgba(${h.color}, ${0.85 * a})`;
      heartPath(ctx, h.x, h.y, 5 * scale + (1 - a) * 2);
      ctx.fill();
    }
  }

  /* ---------- layer ---------- */
  const layer = {
    resize,
    step(now) {
      clock = now;
      if (!enabled) return;
      if (now - rectsAt > 1500) { measureAvoid(); rectsAt = now; } // text animates in; views appear late
      stepFood(now);
      for (let i = 0; i < fish.length; i++) stepFish(fish[i], i, now);
      stepBubbles(now);
    },
    draw(ctx) {
      if (!enabled) return;
      drawShafts(ctx);
      drawBubbles(ctx);
      drawFood(ctx);
      // smaller fish in front
      const order = fish.slice().sort((a, b) => b.cfg.len - a.cfg.len);
      for (const f of order) drawFish(ctx, f);
      drawHearts(ctx);
    },
    hover(x, y) { mouse.x = x; mouse.y = y; },
    click(x, y) {
      if (!enabled) return false;
      if (inAvoid(x, y, 6)) return false;          // over the text: the usual shockwave
      if (clock - lastDrop < DROP_COOLDOWN) return true;
      lastDrop = clock;
      dropFood(clamp(x, 10, width - 10), clamp(y, 10, height - 40));
      hc.addWave(x, y, 90 * scale);                // small ripple where it lands
      return true;
    },
  };

  /* ---------- on/off ---------- */
  let removeLayer = null;
  function setEnabled(on, save) {
    enabled = on;
    if (on && !removeLayer) removeLayer = hc.addLayer(layer);
    if (!on) { food.length = 0; bubbles.length = 0; hearts.length = 0; }
    ui.classList.toggle("off", !on);
    toggle.textContent = on ? "Hide fish" : "Show fish";
    toggle.setAttribute("aria-pressed", String(on));
    if (save) try { localStorage.setItem("aquarium", on ? "on" : "off"); } catch (e) {}
  }

  toggle.addEventListener("click", () => setEnabled(!enabled, true));
  let saved = null;
  try { saved = localStorage.getItem("aquarium"); } catch (e) {}
  ui.hidden = false;
  if (hintEl && coarse) hintEl.textContent = "tap open water to feed the fish";
  setEnabled(saved !== "off", false);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measureAvoid);
})();
