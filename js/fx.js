/*
 * Page motion (no dependencies). Everything here is skipped under prefers-reduced-motion;
 * the page is fully readable without it (the `fx` class on <html> gates the hidden states).
 *
 * 1. Hero: the greeting types itself, the name decodes from code glyphs (hover re-scrambles),
 *    the photo tilts toward the cursor.
 * 2. Hero "sheet lift": as you scroll away, the hero's bottom corners round off, it scales down
 *    slightly and its copy drifts up and fades (the particles dissolve in particles.js).
 * 3. Scroll reveals for whole blocks (not every paragraph); section titles decode in.
 * 4. Project cards: a spotlight follows the cursor.
 */
(() => {
  const root = document.documentElement;
  if (!root.classList.contains("fx")) return; // reduced motion (set in <head>)

  const RAMP = "/\\|_-=+<>[]{}#*:;01";
  const glyph = () => RAMP[(Math.random() * RAMP.length) | 0];

  /** Decode `el`'s text from random glyphs, left to right. Locks letter widths when `lock`. */
  function decode(el, { stagger = 40, dur = 380, lock = false, delay = 0 } = {}) {
    if (el._decoding) return;
    const text = el._text || (el._text = el.textContent);
    if (!el.hasAttribute("aria-label")) el.setAttribute("aria-label", text.trim());
    let spans = el._spans;
    if (!spans) {
      el.textContent = "";
      spans = el._spans = [...text].map((c) => {
        const s = document.createElement("span");
        s.className = "ch";
        s.setAttribute("aria-hidden", "true");
        s.textContent = c;
        el.append(s);
        return s;
      });
    }
    if (lock) {
      spans.forEach((s, i) => ((s.style.width = ""), (s.textContent = text[i])));
      spans.forEach((s) => (s.style.width = s.getBoundingClientRect().width + "px"));
    }
    el._decoding = true;
    const t0 = performance.now() + delay;
    const frame = (now) => {
      let left = false;
      spans.forEach((s, i) => {
        const c = text[i];
        if (c === " " || c === "\n") return;
        const k = (now - t0 - i * stagger) / dur;
        if (k >= 1) {
          if (s.textContent !== c) s.textContent = c;
          s.classList.remove("hot");
        } else {
          left = true;
          s.textContent = k < 0 ? (lock ? " " : c) : glyph();
          s.classList.toggle("hot", k >= 0);
          s.classList.toggle("wait", k < 0);
        }
      });
      if (left) requestAnimationFrame(frame);
      else {
        el._decoding = false;
        spans.forEach((s) => s.classList.remove("wait"));
      }
    };
    requestAnimationFrame(frame);
  }

  /* ---------- 1. hero intro ---------- */
  const hero = document.querySelector(".hero");
  const eyebrow = hero && hero.querySelector(".eyebrow");
  const title = hero && hero.querySelector(".title");
  const avatar = hero && hero.querySelector(".avatar");

  function typeEyebrow(done) {
    if (!eyebrow) return done();
    const text = eyebrow.textContent.trim();
    eyebrow.setAttribute("aria-label", text);
    eyebrow.textContent = "";
    const out = document.createElement("span");
    const caret = document.createElement("span");
    out.setAttribute("aria-hidden", "true");
    caret.className = "caret";
    caret.setAttribute("aria-hidden", "true");
    eyebrow.append(out, caret);
    let i = 0;
    const tick = () => {
      out.textContent = text.slice(0, ++i);
      i < text.length ? setTimeout(tick, 36) : done();
    };
    setTimeout(tick, 300);
  }
  if (title) {
    title.classList.add("pre"); // name hidden until the greeting is typed
    typeEyebrow(() => {
      title.classList.remove("pre");
      decode(title, { stagger: 45, dur: 420, lock: true });
    });
    title.addEventListener("pointerenter", () => decode(title, { stagger: 22, dur: 280, lock: true }));
  }

  // photo tilt toward the cursor (pointer devices only)
  if (hero && avatar && window.matchMedia("(hover: hover)").matches) {
    let tx = 0, ty = 0, cx = 0, cy = 0, raf = 0;
    const follow = () => {
      cx += (tx - cx) * 0.1;
      cy += (ty - cy) * 0.1;
      avatar.style.setProperty("--rx", (-cy * 16).toFixed(2) + "deg");
      avatar.style.setProperty("--ry", (cx * 16).toFixed(2) + "deg");
      raf = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.002 ? requestAnimationFrame(follow) : 0;
    };
    hero.addEventListener("pointermove", (e) => {
      const r = hero.getBoundingClientRect();
      tx = (e.clientX - r.left) / r.width - 0.5;
      ty = (e.clientY - r.top) / r.height - 0.5;
      if (!raf) raf = requestAnimationFrame(follow);
    });
    hero.addEventListener("pointerleave", () => {
      tx = ty = 0;
      if (!raf) raf = requestAnimationFrame(follow);
    });
  }

  /* ---------- 2. hero sheet lift on scroll ---------- */
  if (hero) {
    let ticking = false, last = -1;
    const update = () => {
      ticking = false;
      const r = hero.getBoundingClientRect();
      const lift = Math.min(1, Math.max(0, -r.top / (r.height * 0.8)));
      const q = Math.round(lift * 200) / 200;
      if (q !== last) {
        last = q;
        hero.style.setProperty("--lift", q);
      }
    };
    window.addEventListener("scroll", () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    }, { passive: true });
    update();
  }

  /* ---------- 3. scroll reveals ---------- */
  const groups = [
    [".band .container", false],
    [".section-title", false],
    [".contrib", false],
    [".skills", true],      // children stagger
    [".timeline", true],
    [".filters", false],
    [".projects", false],
    [".stats", true],
  ];
  const targets = [];
  groups.forEach(([sel, stagger]) => {
    document.querySelectorAll(sel).forEach((el) => {
      if (stagger) {
        [...el.children].forEach((c, i) => {
          c.classList.add("reveal");
          c.style.setProperty("--d", Math.min(i, 6) * 80 + "ms");
          targets.push(c);
        });
      } else {
        el.classList.add("reveal");
        targets.push(el);
      }
    });
  });
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add("in");
        if (e.target.classList.contains("section-title")) decode(e.target, { stagger: 28, dur: 320, delay: 120 });
        io.unobserve(e.target);
      });
    }, { rootMargin: "0px 0px -12% 0px", threshold: 0.08 });
    targets.forEach((t) => io.observe(t));
  } else targets.forEach((t) => t.classList.add("in"));

  /* ---------- timeline: progress line fills as you read; passed entries light up ---------- */
  const tl = document.querySelector(".timeline");
  if (tl) {
    const items = [...tl.children];
    let ticking = false;
    const update = () => {
      ticking = false;
      const r = tl.getBoundingClientRect();
      const mark = window.innerHeight * 0.6; // reading line
      const v = Math.min(1, Math.max(0, (mark - r.top) / r.height));
      tl.style.setProperty("--tl", v.toFixed(3));
      items.forEach((li) => li.classList.toggle("lit", li.getBoundingClientRect().top + 24 < mark));
    };
    window.addEventListener("scroll", () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    }, { passive: true });
    update();
  }

  /* ---------- 4. project card spotlight ---------- */
  const grid = document.querySelector(".projects");
  if (grid && window.matchMedia("(hover: hover)").matches) {
    grid.addEventListener("pointermove", (e) => {
      const card = e.target.closest(".project");
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty("--px", e.clientX - r.left + "px");
      card.style.setProperty("--py", e.clientY - r.top + "px");
    });
  }

  window.portfolioDecode = decode; // shared with contrib.js
})();
