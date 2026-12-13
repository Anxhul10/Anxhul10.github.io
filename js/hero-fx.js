/*
 * Hero text effects (no dependencies):
 * - the eyebrow types itself out with a blinking caret
 * - the name decodes from a glyph ramp, letter by letter (widths locked, so nothing reflows)
 * - hovering the name scrambles it again
 * - the hero content follows the cursor with a light parallax + avatar tilt + spotlight
 * Everything is skipped under prefers-reduced-motion.
 */
(() => {
  const hero = document.querySelector(".hero");
  const title = document.querySelector(".hero .title");
  const eyebrow = document.querySelector(".hero .eyebrow");
  const content = document.querySelector(".hero-content");
  const avatar = document.querySelector(".hero .avatar");
  if (!hero || !title) return;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced) return;

  const RAMP = "/\\|_-=+<>[]{}#*:;01";
  const rnd = () => RAMP[(Math.random() * RAMP.length) | 0];

  /* ---------- typewriter eyebrow ---------- */
  function typeEyebrow(done) {
    if (!eyebrow) return done();
    const text = eyebrow.textContent.trim();
    eyebrow.setAttribute("aria-label", text);
    eyebrow.textContent = "";
    const out = document.createElement("span");
    out.setAttribute("aria-hidden", "true");
    const caret = document.createElement("span");
    caret.className = "caret";
    caret.setAttribute("aria-hidden", "true");
    eyebrow.append(out, caret);
    let i = 0;
    const tick = () => {
      out.textContent = text.slice(0, ++i);
      if (i < text.length) setTimeout(tick, 38);
      else done();
    };
    setTimeout(tick, 250);
  }

  /* ---------- decoding name ---------- */
  const text = title.textContent.trim();
  title.setAttribute("aria-label", text);
  title.textContent = "";
  const chars = [...text].map((c) => {
    const s = document.createElement("span");
    s.className = "ch";
    s.setAttribute("aria-hidden", "true");
    s.textContent = c;
    title.append(s);
    return s;
  });

  // lock each letter to its final width so glyph swaps never shift the line
  function lockWidths() {
    chars.forEach((s, i) => {
      s.style.width = "";
      s.textContent = text[i];
    });
    chars.forEach((s) => {
      s.style.width = s.getBoundingClientRect().width + "px";
    });
  }
  lockWidths();

  let running = false;
  function decode(stagger = 45, dur = 420) {
    if (running) return;
    running = true;
    title.classList.add("decoding");
    const t0 = performance.now();
    const frame = (now) => {
      let left = false;
      chars.forEach((s, i) => {
        const c = text[i];
        if (c === " ") return;
        const k = (now - t0 - i * stagger) / dur;
        if (k >= 1) {
          if (s.textContent !== c) s.textContent = c;
          s.classList.remove("hot");
        } else {
          left = true;
          s.textContent = k < 0 ? " " : rnd();
          s.classList.toggle("hot", k >= 0);
        }
      });
      if (left) requestAnimationFrame(frame);
      else {
        running = false;
        title.classList.remove("decoding");
      }
    };
    requestAnimationFrame(frame);
  }

  chars.forEach((s) => (s.textContent = " "));
  typeEyebrow(() => decode());

  // hover the name: quick re-scramble
  title.addEventListener("pointerenter", () => decode(25, 300));
  // fonts can land after first paint: re-measure once they do
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => !running && lockWidths());
  let rz;
  window.addEventListener("resize", () => {
    clearTimeout(rz);
    rz = setTimeout(() => !running && lockWidths(), 150);
  });

  /* ---------- pointer parallax, avatar tilt, spotlight ---------- */
  if (!window.matchMedia("(hover: hover)").matches) return; // touch: no pointer to follow
  const target = { x: 0, y: 0 };
  const cur = { x: 0, y: 0 };
  let raf = 0;

  hero.addEventListener("pointermove", (e) => {
    const r = hero.getBoundingClientRect();
    target.x = (e.clientX - r.left) / r.width - 0.5; // -0.5 … 0.5
    target.y = (e.clientY - r.top) / r.height - 0.5;
    hero.style.setProperty("--mx", ((e.clientX - r.left) / r.width) * 100 + "%");
    hero.style.setProperty("--my", ((e.clientY - r.top) / r.height) * 100 + "%");
    hero.classList.add("lit");
    if (!raf) raf = requestAnimationFrame(follow);
  });
  hero.addEventListener("pointerleave", () => {
    target.x = target.y = 0;
    hero.classList.remove("lit");
    if (!raf) raf = requestAnimationFrame(follow);
  });

  function follow() {
    cur.x += (target.x - cur.x) * 0.08;
    cur.y += (target.y - cur.y) * 0.08;
    if (content) content.style.transform = `translate3d(${(-cur.x * 14).toFixed(2)}px, ${(-cur.y * 10).toFixed(2)}px, 0)`;
    if (avatar) avatar.style.transform = `perspective(600px) rotateX(${(-cur.y * 14).toFixed(2)}deg) rotateY(${(cur.x * 14).toFixed(2)}deg)`;
    if (Math.abs(target.x - cur.x) > 0.001 || Math.abs(target.y - cur.y) > 0.001) raf = requestAnimationFrame(follow);
    else raf = 0;
  }
})();
