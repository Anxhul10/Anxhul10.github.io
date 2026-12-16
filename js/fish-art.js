/*
 * Fish artwork for the hero aquarium (js/aquarium.js). Original vector drawings
 * of five reef species — no image assets. Every fish is drawn facing +x in a
 * 100-unit box centred on the origin; the caller scales/flips/rotates it.
 *
 * draw(ctx, pose) where pose = {
 *   tail:  tail angle in radians (swing),
 *   fin:   pectoral fin phase in radians,
 *   mouth: 0…1 (gulp),
 *   puff:  0…1 (pufferfish only),
 *   sway:  slow phase for trailing fins,
 * }
 */
(() => {
  const OUTLINE = "rgba(20, 14, 24, 0.55)";

  // gradients are created once per art, in its local 100-unit space
  function cached(art, ctx, make) {
    if (!art._g) art._g = make(ctx);
    return art._g;
  }

  function linear(ctx, y0, y1, stops) {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    stops.forEach(([o, c]) => g.addColorStop(o, c));
    return g;
  }

  function shape(ctx, fill, stroke, width, build) {
    ctx.beginPath();
    build(ctx);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  }

  function eye(ctx, x, y, r, ring) {
    if (ring) {
      ctx.fillStyle = ring;
      ctx.beginPath();
      ctx.arc(x, y, r * 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#170d06";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
    ctx.beginPath();
    ctx.arc(x + r * 0.3, y - r * 0.35, r * 0.32, 0, Math.PI * 2);
    ctx.fill();
  }

  function mouth(ctx, x, y, open) {
    if (open < 0.05) return;
    ctx.fillStyle = "rgba(40, 12, 8, 0.8)";
    ctx.beginPath();
    ctx.ellipse(x, y, 1.6 + open * 1.2, 1 + open * 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // pectoral fin on a hinge, flapping with pose.fin
  function pectoral(ctx, x, y, len, fill, phase, base = 0.35) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(base + Math.sin(phase) * 0.35);
    shape(ctx, fill, OUTLINE, 1, (c) => {
      c.moveTo(0, 0);
      c.bezierCurveTo(-len * 0.4, -len * 0.35, -len, -len * 0.1, -len, len * 0.25);
      c.bezierCurveTo(-len * 0.8, len * 0.5, -len * 0.3, len * 0.4, 0, 0);
    });
    ctx.restore();
  }

  // tail hinged at (x, 0)
  function tail(ctx, x, angle, draw) {
    ctx.save();
    ctx.translate(x, 0);
    ctx.rotate(angle);
    draw(ctx);
    ctx.restore();
  }

  /* ---------- clownfish (three white bands) ---------- */
  const clownBody = (c) => {
    c.moveTo(50, 2);
    c.bezierCurveTo(48, -14, 25, -22, 0, -21);
    c.bezierCurveTo(-20, -20, -32, -12, -38, -6);
    c.lineTo(-38, 6);
    c.bezierCurveTo(-32, 12, -20, 19, 0, 20);
    c.bezierCurveTo(25, 21, 48, 14, 50, 2);
  };

  function clownFinPath(c) {
    // dorsal: small spiny lobe, then the soft lobe
    c.moveTo(22, -18);
    c.bezierCurveTo(18, -30, 9, -31, 4, -21);
    c.bezierCurveTo(0, -33, -22, -32, -31, -11);
  }

  const clownfish = {
    glow: "255, 140, 60",
    draw(ctx, p) {
      const g = cached(this, ctx, (c) => ({
        body: linear(c, -22, 22, [[0, "#ff9a3d"], [0.55, "#ff7417"], [1, "#ffb066"]]),
        fin: "#ff8a2b",
      }));
      const edge = "rgba(25, 12, 8, 0.75)";
      shape(ctx, g.fin, edge, 1.6, clownFinPath);
      shape(ctx, g.fin, edge, 1.6, (c) => { c.moveTo(-6, 19); c.bezierCurveTo(-12, 31, -25, 29, -30, 10); });
      shape(ctx, g.fin, edge, 1.4, (c) => { c.moveTo(16, 18); c.bezierCurveTo(15, 28, 7, 30, 5, 19); });
      tail(ctx, -36, p.tail, (c) => shape(c, g.fin, edge, 1.6, (t) => {
        t.moveTo(0, -6);
        t.bezierCurveTo(-10, -20, -22, -19, -23, -9);
        t.bezierCurveTo(-19, -3, -19, 3, -23, 9);
        t.bezierCurveTo(-22, 19, -10, 20, 0, 6);
      }));
      shape(ctx, g.body, edge, 1.2, clownBody);

      ctx.save();
      ctx.beginPath(); clownBody(ctx); ctx.clip();
      const bands = [
        (c) => { c.moveTo(24, -25); c.quadraticCurveTo(17, 0, 24, 25); c.lineTo(32, 25); c.quadraticCurveTo(25, 0, 32, -25); },
        (c) => { c.moveTo(-6, -25); c.bezierCurveTo(6, -12, 2, 8, -4, 25); c.lineTo(5, 25); c.bezierCurveTo(12, 8, 16, -12, 6, -25); },
        (c) => { c.moveTo(-29, -20); c.quadraticCurveTo(-25, 0, -29, 20); c.lineTo(-23, 20); c.quadraticCurveTo(-19, 0, -23, -20); },
      ];
      for (const b of bands) shape(ctx, "#fffaf2", edge, 1.4, b);
      ctx.restore();

      pectoral(ctx, 19, 6, 12, g.fin, p.fin);
      eye(ctx, 36, -5, 3.6, "#ffd2a0");
      mouth(ctx, 49, 3, p.mouth);
    },
  };

  /* ---------- tomato clownfish (deep red, single head band) ---------- */
  const tomato = {
    glow: "255, 96, 60",
    draw(ctx, p) {
      const g = cached(this, ctx, (c) => ({
        body: linear(c, -24, 24, [[0, "#d6402a"], [0.5, "#b8261b"], [1, "#e8743a"]]),
        fin: "#f0702a",
        tailFill: "#f59a3a",
      }));
      ctx.save();
      ctx.scale(1, 1.1);
      shape(ctx, g.fin, OUTLINE, 1.2, clownFinPath);
      shape(ctx, g.fin, OUTLINE, 1.2, (c) => { c.moveTo(-6, 19); c.bezierCurveTo(-12, 30, -25, 28, -30, 10); });
      tail(ctx, -36, p.tail, (c) => shape(c, g.tailFill, OUTLINE, 1.2, (t) => {
        t.moveTo(0, -6);
        t.bezierCurveTo(-10, -19, -22, -18, -22, -9);
        t.bezierCurveTo(-18, -3, -18, 3, -22, 9);
        t.bezierCurveTo(-22, 18, -10, 19, 0, 6);
      }));
      shape(ctx, g.body, OUTLINE, 1.1, clownBody);
      ctx.save();
      ctx.beginPath(); clownBody(ctx); ctx.clip();
      shape(ctx, "rgba(255, 250, 240, 0.95)", "rgba(60, 20, 20, 0.5)", 1.1, (c) => {
        c.moveTo(22, -25); c.quadraticCurveTo(15, 0, 22, 25); c.lineTo(29, 25); c.quadraticCurveTo(22, 0, 29, -25);
      });
      ctx.restore();
      pectoral(ctx, 17, 7, 12, g.fin, p.fin);
      ctx.restore();
      eye(ctx, 36, -6, 3.7, "#f8c890");
      mouth(ctx, 49, 3, p.mouth);
    },
  };

  /* ---------- blue tang (royal blue, dark swoosh, yellow tail) ---------- */
  const tangBody = (c) => {
    c.moveTo(48, 4);
    c.bezierCurveTo(46, -16, 26, -30, 2, -30);
    c.bezierCurveTo(-20, -30, -34, -16, -38, -4);
    c.lineTo(-38, 4);
    c.bezierCurveTo(-34, 18, -20, 28, 2, 28);
    c.bezierCurveTo(26, 28, 46, 22, 48, 4);
  };
  const tang = {
    glow: "70, 140, 255",
    draw(ctx, p) {
      const g = cached(this, ctx, (c) => ({
        body: linear(c, -30, 28, [[0, "#3f8cff"], [0.6, "#2155d6"], [1, "#4f9bff"]]),
        fin: "#1d3fae",
        yellow: "#ffd23a",
      }));
      const edge = "rgba(8, 12, 40, 0.8)";
      shape(ctx, g.fin, edge, 1.2, (c) => { c.moveTo(30, -25); c.bezierCurveTo(10, -39, -24, -35, -37, -10); c.lineTo(-30, -14); c.bezierCurveTo(-16, -28, 10, -30, 26, -24); });
      shape(ctx, g.fin, edge, 1.2, (c) => { c.moveTo(22, 24); c.bezierCurveTo(4, 36, -24, 32, -37, 10); c.lineTo(-30, 13); c.bezierCurveTo(-16, 26, 6, 28, 20, 23); });
      tail(ctx, -37, p.tail, (c) => shape(c, g.yellow, edge, 1.4, (t) => {
        t.moveTo(0, -5); t.lineTo(-6, -6);
        t.bezierCurveTo(-13, -15, -20, -20, -24, -19);
        t.bezierCurveTo(-20, -6, -20, 6, -24, 19);
        t.bezierCurveTo(-20, 20, -13, 15, -6, 6);
        t.lineTo(0, 5);
      }));
      shape(ctx, g.body, edge, 1.1, tangBody);
      ctx.save();
      ctx.beginPath(); tangBody(ctx); ctx.clip();
      // dark swoosh along the upper flank, curling back down to the tail
      shape(ctx, "#0b1233", null, 0, (c) => {
        c.moveTo(38, -10);
        c.bezierCurveTo(20, -28, -16, -26, -34, -8);
        c.bezierCurveTo(-27, -1, -24, 9, -36, 16);
        c.bezierCurveTo(-18, 13, -12, 2, -4, -4);
        c.bezierCurveTo(8, -12, 24, -10, 38, -8);
      });
      ctx.restore();
      pectoral(ctx, 18, 6, 13, g.yellow, p.fin);
      eye(ctx, 34, -5, 3.8, "#0b1233");
      mouth(ctx, 47, 5, p.mouth);
    },
  };

  /* ---------- moorish idol (tall disc, banded, long trailing filament) ---------- */
  const idolBody = (c) => {
    c.moveTo(50, 4);
    c.lineTo(36, -2);
    c.bezierCurveTo(30, -30, 6, -44, -10, -36);
    c.bezierCurveTo(-26, -28, -34, -12, -36, -4);
    c.lineTo(-36, 4);
    c.bezierCurveTo(-34, 14, -24, 32, -8, 38);
    c.bezierCurveTo(8, 40, 30, 26, 36, 8);
  };
  const idol = {
    glow: "255, 230, 140",
    draw(ctx, p) {
      const g = cached(this, ctx, (c) => ({
        body: linear(c, -40, 40, [[0, "#fff6da"], [1, "#fde68a"]]),
      }));
      const s = Math.sin(p.sway) * 5;
      // trailing dorsal filament
      shape(ctx, "rgba(250, 250, 245, 0.92)", "rgba(40, 40, 40, 0.35)", 0.8, (c) => {
        c.moveTo(6, -36);
        c.bezierCurveTo(2, -58, -16, -70 + s, -50, -74 + s * 1.6);
        c.bezierCurveTo(-22, -63 + s, -9, -50, -6, -35);
      });
      shape(ctx, "#15130f", null, 0, (c) => { c.moveTo(2, 38); c.bezierCurveTo(-10, 50, -24, 46, -31, 18); c.lineTo(-20, 30); });
      tail(ctx, -35, p.tail * 0.8, (c) => shape(c, "#15130f", "rgba(255, 255, 255, 0.75)", 1, (t) => {
        t.moveTo(0, -5); t.bezierCurveTo(-8, -12, -14, -13, -17, -11);
        t.lineTo(-17, 11); t.bezierCurveTo(-14, 13, -8, 12, 0, 5);
      }));
      shape(ctx, g.body, OUTLINE, 1, idolBody);
      ctx.save();
      ctx.beginPath(); idolBody(ctx); ctx.clip();
      const black = "#15130f";
      shape(ctx, black, null, 0, (c) => { c.moveTo(20, -50); c.quadraticCurveTo(14, 0, 22, 50); c.lineTo(32, 50); c.quadraticCurveTo(26, 0, 34, -50); });
      shape(ctx, black, null, 0, (c) => { c.moveTo(-6, -50); c.quadraticCurveTo(-12, 0, -4, 50); c.lineTo(-24, 50); c.quadraticCurveTo(-30, 0, -24, -50); });
      shape(ctx, "#f6c445", null, 0, (c) => { c.moveTo(-26, -50); c.lineTo(-40, -50); c.lineTo(-40, 50); c.lineTo(-26, 50); });
      shape(ctx, "#f08a2a", null, 0, (c) => { c.ellipse(40, -1, 5, 2.6, -0.2, 0, Math.PI * 2); });
      ctx.restore();
      pectoral(ctx, 10, 8, 11, "rgba(250, 240, 210, 0.9)", p.fin);
      eye(ctx, 27, -9, 3.3, "#e9e4d6");
      mouth(ctx, 49, 4, p.mouth);
    },
  };

  /* ---------- pufferfish (round, spotted, puffs up) ---------- */
  const SPOTS = [[-12, -16, 2.6], [2, -20, 2.2], [14, -14, 2], [-22, -6, 2.4], [-4, -8, 2.8],
                 [8, -6, 2], [-16, 6, 2.2], [24, -4, 1.6], [-26, -16, 1.8], [-6, -24, 1.6]];
  const puffer = {
    glow: "240, 210, 140",
    draw(ctx, p) {
      const g = cached(this, ctx, (c) => ({
        body: linear(c, -30, 30, [[0, "#d7b06a"], [0.5, "#e6cb90"], [0.62, "#f4ecda"], [1, "#fbf7ee"]]),
        fin: "#c99f55",
      }));
      const kx = 1 + p.puff * 0.22, ky = 1 + p.puff * 0.4;
      tail(ctx, -32 * kx, p.tail, (c) => shape(c, g.fin, OUTLINE, 1, (t) => {
        t.moveTo(0, -4); t.bezierCurveTo(-8, -12, -14, -11, -15, -7);
        t.lineTo(-15, 7); t.bezierCurveTo(-14, 11, -8, 12, 0, 4);
      }));
      shape(ctx, g.fin, OUTLINE, 1, (c) => { c.moveTo(-10, -24 * ky); c.bezierCurveTo(-16, -34 * ky, -24, -30 * ky, -24, -18 * ky); });
      ctx.save();
      ctx.scale(kx, ky);
      shape(ctx, g.body, OUTLINE, 1.1 / ky, (c) => c.ellipse(0, 0, 34, 27, 0, 0, Math.PI * 2));
      ctx.fillStyle = "rgba(110, 70, 30, 0.75)";
      for (const [x, y, r] of SPOTS) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      if (p.puff > 0.05) {
        ctx.strokeStyle = `rgba(150, 110, 50, ${0.8 * p.puff})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        for (let i = 0; i < 18; i++) {
          const t = (i / 18) * Math.PI * 2;
          const x = Math.cos(t) * 34 * kx, y = Math.sin(t) * 27 * ky;
          ctx.moveTo(x, y);
          ctx.lineTo(x * (1 + 0.16 * p.puff), y * (1 + 0.16 * p.puff));
        }
        ctx.stroke();
      }
      pectoral(ctx, 10, 4, 10, g.fin, p.fin * 1.6, 0.6);
      eye(ctx, 18 * kx, -9 * ky, 4.4, "#fdf3d2");
      mouth(ctx, 33 * kx, 3, p.mouth);
    },
  };

  window.FishArt = { clownfish, tomato, tang, idol, puffer };
})();
