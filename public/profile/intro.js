// The opening: a sphere flashes in, crosses the screen, loops once, then opens
// on his name and bio. Any tap on «تخطّى», Escape, or the end of the motion
// hands the visitor straight to the page. Reduced motion never plays it.
(() => {
  const intro = document.getElementById("intro");
  if (!intro) return;
  const cv = document.getElementById("cv");
  const ctx = cv.getContext("2d");
  const rv = document.getElementById("rv");
  const rule = document.getElementById("rule");
  const DPR = Math.min(2, window.devicePixelRatio || 1);

  function enterPage() {
    intro.classList.add("gone");
    window.scrollTo(0, 0);
  }

  const T = {
    flash: 0.34,
    dash: 0.9,
    back: 1.42,
    loop: 2.02,
    settle: 2.32,
    open: 2.4,
    bloom: 2.85,
    text: 2.98,
    end: 4.9,
  };
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  const seg = (t, a, b) => clamp((t - a) / (b - a));

  function size() {
    cv.width = cv.clientWidth * DPR;
    cv.height = cv.clientHeight * DPR;
  }
  size();
  addEventListener("resize", () => {
    size();
    draw(last);
  });

  let last = 0;

  function pos(t, w, h) {
    const cy = h * 0.33;
    const cx = w / 2;
    const edge = 26 * DPR;
    if (t < T.flash) return { x: edge, y: cy, vis: 0 };
    if (t < T.dash) {
      const p = ease(seg(t, T.flash, T.dash));
      return { x: edge + (w - edge * 2) * p, y: cy, vis: 1 };
    }
    if (t < T.back) {
      const p = ease(seg(t, T.dash, T.back));
      return { x: w - edge - (w - edge * 2) * p, y: cy, vis: 1 };
    }
    if (t < T.loop) {
      const p = seg(t, T.back, T.loop);
      const a = Math.PI + p * Math.PI * 2;
      const r = 78 * DPR;
      return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, vis: 1 };
    }
    const p = ease(seg(t, T.loop, T.settle));
    const r = 78 * DPR * (1 - p);
    return { x: cx - r, y: cy, vis: 1 };
  }

  function draw(t) {
    const w = cv.width;
    const h = cv.height;
    const cy = h * 0.33;
    ctx.clearRect(0, 0, w, h);
    const fl = seg(t, 0, T.flash);
    if (t < T.flash + 0.25 && fl > 0) {
      const a = 1 - seg(t, T.flash, T.flash + 0.25);
      const g = ctx.createRadialGradient(0, cy, 0, 0, cy, 150 * DPR);
      g.addColorStop(0, `rgba(255,255,255,${0.95 * a})`);
      g.addColorStop(0.35, `rgba(255,180,190,${0.6 * a})`);
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, cy, 150 * DPR, 0, Math.PI * 2);
      ctx.fill();
    }
    if (t < T.flash) return;
    const p = pos(t, w, h);
    const openT = ease(seg(t, T.open, T.bloom));
    const r = (30 + 4 * Math.sin(t * 9)) * DPR + openT * 8 * DPR;
    for (let i = 1; i <= 8; i++) {
      const tp = pos(Math.max(T.flash, t - i * 0.045), w, h);
      if (!tp.vis) continue;
      ctx.beginPath();
      ctx.arc(tp.x, tp.y, Math.max(1, r * (1 - i / 10) * 0.55), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(226,17,46,${0.09 * (1 - i / 9) * (1 - openT)})`;
      ctx.fill();
    }
    const gap = openT * 44 * DPR;
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(p.x, p.y - dir * gap);
      ctx.rotate(dir * openT * 0.55);
      ctx.beginPath();
      ctx.arc(0, 0, r, dir < 0 ? Math.PI : 0, dir < 0 ? Math.PI * 2 : Math.PI);
      ctx.closePath();
      const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
      g.addColorStop(0, "rgba(255,255,255,.98)");
      g.addColorStop(0.55, `rgba(255,120,135,${0.95 - openT * 0.45})`);
      g.addColorStop(1, `rgba(226,17,46,${0.55 - openT * 0.35})`);
      ctx.fillStyle = g;
      ctx.shadowColor = "rgba(226,17,46,.45)";
      ctx.shadowBlur = 24 * DPR * (1 - openT * 0.5);
      ctx.fill();
      ctx.restore();
    }
    if (openT > 0) {
      const flash2 = Math.max(0, 1 - seg(t, T.open, T.open + 0.35));
      if (flash2 > 0) {
        const fg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.2);
        fg.addColorStop(0, `rgba(255,255,255,${0.95 * flash2})`);
        fg.addColorStop(0.45, `rgba(255,200,205,${0.55 * flash2})`);
        fg.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      const ring = ease(seg(t, T.open, T.bloom + 0.5));
      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + ring * 150 * DPR, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,255,255,${(1 - ring) * 0.5})`;
      ctx.lineWidth = (2.5 - ring * 2) * DPR;
      ctx.stroke();
      ctx.restore();
    }
  }

  function render(t) {
    last = t;
    draw(t);
    const txt = ease(seg(t, T.text, T.text + 0.45));
    cv.style.opacity = 1 - seg(t, T.bloom + 0.05, T.bloom + 0.5);
    rv.style.opacity = txt;
    rv.style.transform = `translateY(${(1 - txt) * 10}px)`;
    rule.style.width = txt * 74 + "px";
  }

  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // A link straight to a section is someone who came for the content.
  if (reduce || location.hash) {
    enterPage();
    return;
  }

  const t0 = performance.now();
  const loop = (now) => {
    const t = (now - t0) / 1000;
    render(t);
    if (t < T.end) requestAnimationFrame(loop);
    else enterPage();
  };
  requestAnimationFrame(loop);
  // If the tab was in the background the whole time, never leave a white wall.
  setTimeout(() => {
    if (!intro.classList.contains("gone")) enterPage();
  }, 9000);

  document.getElementById("skip").addEventListener("click", enterPage);
  addEventListener("keydown", (e) => {
    if (e.key === "Escape") enterPage();
  });
})();
