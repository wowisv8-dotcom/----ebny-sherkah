// Page behaviour: real content in the current language, the playable demos,
// the project rail, and the contact form.
const investmentGameUrl =
  "https://br-mute-heart-bddy68r8-ebny.compute.c-8.us-east-2.aws.neon.tech/";
const t = (key, vars) => window.t(key, vars);

let PROJECTS = [
  { key: "ebny", color: "#ccebd8", art: cityArt(), external: true },
  { key: "calc", color: "#c0dbff", art: calcArt() },
  { key: "color", color: "#e0cdf4", art: paletteArt() },
  { key: "memory", color: "#ffe396", art: memoryArt() },
];

// which illustration each stored project row uses, and which ones open a demo
const ART_MAP = { city: cityArt, calc: calcArt, color: paletteArt, memory: memoryArt };
const DEMO_KEYS = new Set(["calc", "color", "memory"]);

const ARROW =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M12 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/* ---------------- about ---------------- */
function renderStory() {
  const box = document.getElementById("story");
  if (!box) return;
  box.replaceChildren();
  window.I18N.t("about").forEach((text, i) => {
    const p = document.createElement("p");
    if (i === 0) p.className = "lead";
    p.textContent = text;
    box.append(p);
  });
  const sign = document.getElementById("sign");
  if (sign)
    sign.textContent =
      window.I18N.lang === "ar" ? window.I18N.t("hero.name") : "Hassan";
}

const ABOUT_ICONS = [
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6l-5 6 5 6M16 6l5 6-5 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a6 6 0 0 0-3.5 10.9V17h7v-3.1A6 6 0 0 0 12 3zM9 20h6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V9M10 19V5M16 19v-7M22 19H2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
];

function renderAboutCards() {
  const list = document.getElementById("aboutCards");
  if (!list) return;
  list.replaceChildren();
  window.I18N.t("aboutCards").forEach((label, i) => {
    const li = document.createElement("li");
    li.innerHTML = ABOUT_ICONS[i] + "<span></span>";
    li.querySelector("span").textContent = label;
    list.append(li);
  });
}

/* ---------------- skills ---------------- */
function renderSkills() {
  const box = document.getElementById("skillTiles");
  if (!box) return;
  const skills = window.I18N.t("skills");
  box.replaceChildren();
  for (const skill of skills) {
    const tile = document.createElement("div");
    tile.className = "tile";
    tile.innerHTML =
      '<span class="glyph"></span><h3></h3><span class="bar" aria-hidden="true"><i style="--level:' +
      skill.level +
      '%"></i></span>';
    const glyph = tile.querySelector(".glyph");
    glyph.textContent = skill.glyph;
    glyph.style.setProperty("--tint", skill.tint);
    tile.querySelector("h3").textContent = skill.name;
    box.append(tile);
  }
  const average = Math.round(
    skills.reduce((sum, s) => sum + s.level, 0) / skills.length,
  );
  const ring = document.getElementById("ringFill");
  const value = document.getElementById("ringValue");
  if (ring) {
    const circumference = 2 * Math.PI * 52;
    ring.style.strokeDasharray = String(circumference);
    ring.style.strokeDashoffset = String(circumference);
    value.textContent = average + "%";
    const fill = () => {
      ring.style.strokeDashoffset = String(
        circumference * (1 - average / 100),
      );
    };
    if ("IntersectionObserver" in window) {
      const watch = new IntersectionObserver((entries) => {
        if (!entries[0].isIntersecting) return;
        fill();
        watch.disconnect();
      });
      watch.observe(ring.closest(".ring-card") || ring);
    } else fill();
  }
}

/* ---------------- projects rail ---------------- */
function projectCard(def, index) {
  const copy = window.I18N.t("projects")[def.key] || { tag: "", name: def.key, desc: "" };
  const link = def.external || !DEMO_KEYS.has(def.key);
  const card = document.createElement(link ? "a" : "button");
  if (link) {
    card.href = def.url || investmentGameUrl;
    card.target = "_blank";
    card.rel = "noopener noreferrer";
  } else {
    card.type = "button";
    card.onclick = () => openProject(index);
  }
  card.className = "card-proj";
  card.dataset.key = def.key;
  card.innerHTML =
    '<div class="art" style="--art:' +
    def.color +
    '"><span class="tag"></span><svg viewBox="0 0 220 116" aria-hidden="true">' +
    star(40, 23, 1.4, "#fffdf3") +
    star(170, 75, 2, "#fffdf3") +
    def.art +
    '</svg></div><div class="body"><div><h3></h3><p></p></div><span class="go">' +
    ARROW +
    "</span></div>";
  card.querySelector(".tag").textContent = copy.tag;
  card.querySelector("h3").textContent = copy.name;
  card.querySelector("p").textContent = copy.desc;
  return card;
}

function ringCards() {
  const rail = document.getElementById("rail");
  return rail ? [...rail.querySelectorAll(".card-proj")] : [];
}

const ring = { angle: 0, index: 0, step: 90 };

function paintRing() {
  const cards = ringCards();
  const dots = document.getElementById("dots");
  if (dots) {
    [...dots.children].forEach((dot, i) =>
      dot.classList.toggle("on", i === ring.index),
    );
  }
  cards.forEach((card, i) => card.classList.toggle("is-focus", i === ring.index));
  const rail = document.getElementById("rail");
  if (rail) rail.dataset.focus = String(ring.index);
}

function applyRing(angle, animate) {
  const rail = document.getElementById("rail");
  const cards = ringCards();
  if (!rail || !cards.length) return;
  rail.classList.toggle("settling", !!animate);
  const step = ring.visStep || ring.step;
  const turn = -angle;
  cards.forEach((card, i) => {
    // where this card sits on the ring, and how far it is from facing the viewer
    const world = i * step + turn;
    // shortest signed angle, so both neighbours lean toward the viewer the same way
    const s = (((world % 360) + 540) % 360) - 180;
    card.style.setProperty("--a", world.toFixed(2) + "deg");
    // cards keep turning with the ring, but only partly, so neighbours stay readable
    card.style.setProperty("--ad", (-s * 0.55).toFixed(2) + "deg");
    const d = Math.abs(s);
    const lit = Math.max(0, Math.cos((d * Math.PI) / 180));
    card.style.filter =
      "brightness(" +
      (0.2 + 0.8 * lit).toFixed(3) +
      ") saturate(" +
      (0.5 + 0.5 * lit).toFixed(3) +
      ")";
    card.style.opacity = (0.24 + 0.76 * lit).toFixed(3);
    // paint by depth: the facing card always wins, the cards behind never show through
    card.style.zIndex = String(Math.round(100 - d / 3.6));
  });
  ring.angle = angle;
  const n = cards.length;
  ring.index = ((Math.round(angle / step) % n) + n) % n;
  paintRing();
}

function goRing(i) {
  const cards = ringCards();
  if (!cards.length) return;
  const step = ring.step;
  const want = i * step;
  const delta = (((want - ring.angle) % 360) + 540) % 360 - 180;
  applyRing(ring.angle + delta, true);
}

function layoutRing() {
  const stage = document.getElementById("ringStage");
  const rail = document.getElementById("rail");
  const cards = ringCards();
  if (!stage || !rail || !cards.length) return;
  const width = cards[0].offsetWidth;
  const height = Math.max(...cards.map((card) => card.offsetHeight));
  stage.style.height = Math.round(height * 1.14) + "px";
  rail.style.setProperty("--r", Math.round(width * 0.62) + "px");
  ring.step = 360 / cards.length;
  ring.visStep = ring.step;
  applyRing(ring.angle, false);
}

function renderRail() {
  const rail = document.getElementById("rail");
  const dots = document.getElementById("dots");
  if (!rail) return;
  rail.replaceChildren();
  PROJECTS.forEach((def, i) => {
    const card = projectCard(def, i);
    const open = card.onclick;
    card.onclick = (event) => {
      if (!card.classList.contains("is-focus")) {
        event.preventDefault();
        goRing(i);
        return;
      }
      if (open) open(event);
    };
    rail.append(card);
  });
  if (dots) {
    dots.replaceChildren();
    PROJECTS.forEach((def, i) => {
      const dot = document.createElement("i");
      dot.onclick = () => goRing(i);
      dots.append(dot);
    });
  }
  layoutRing();
  observeReveals();
}

function wireRail() {
  const rail = document.getElementById("rail");
  if (!rail) return;
  document.getElementById("next")?.addEventListener("click", () => {
    goRing((ring.index + 1) % PROJECTS.length);
  });
  document.getElementById("prev")?.addEventListener("click", () => {
    goRing((ring.index - 1 + PROJECTS.length) % PROJECTS.length);
  });

  let drag = null;
  rail.addEventListener("pointerdown", (event) => {
    drag = { x: event.clientX, angle: ring.angle };
    rail.classList.add("dragging");
    rail.classList.remove("settling");
    rail.setPointerCapture?.(event.pointerId);
  });
  rail.addEventListener("pointermove", (event) => {
    if (!drag) return;
    const dx = event.clientX - drag.x;
    const dir = getComputedStyle(rail).direction === "rtl" ? 1 : -1;
    applyRing(drag.angle + dx * 0.45 * dir, false);
  });
  const endDrag = () => {
    if (!drag) return;
    drag = null;
    rail.classList.remove("dragging");
    applyRing(Math.round(ring.angle / ring.step) * ring.step, true);
  };
  rail.addEventListener("pointerup", endDrag);
  rail.addEventListener("pointercancel", endDrag);
  rail.addEventListener("pointerleave", endDrag);

  rail.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight") goRing((ring.index + 1) % PROJECTS.length);
    if (event.key === "ArrowLeft")
      goRing((ring.index - 1 + PROJECTS.length) % PROJECTS.length);
  });

  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(layoutRing, 150);
  });
  if (document.fonts?.ready) document.fonts.ready.then(layoutRing);
}

/* ---------------- the playable demos ---------------- */
const dialog = document.querySelector("dialog");
const demo = document.querySelector(".demo");
let memoryTimer;
if (dialog) {
  document.querySelector(".close").onclick = () => dialog.close();
  dialog.onclick = (event) => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (
      event.clientX < box.left ||
      event.clientX > box.right ||
      event.clientY < box.top ||
      event.clientY > box.bottom
    )
      dialog.close();
  };
  dialog.onclose = () => clearTimeout(memoryTimer);
}

function openProject(index) {
  const def = PROJECTS[index];
  const copy = window.I18N.t("projects")[def.key] || { name: def.key, desc: "" };
  clearTimeout(memoryTimer);
  document.getElementById("modal-title").textContent = copy.name;
  document.querySelector(".details").textContent = copy.desc;
  demo.replaceChildren();
  demo.style.background = "";
  if (def.key === "calc") mathRound();
  else if (def.key === "color") colorLab();
  else memoryGame();
  dialog.showModal();
}

function control(label, action) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.onclick = action;
  demo.append(button);
  return button;
}

function status() {
  const out = document.createElement("output");
  out.setAttribute("aria-live", "polite");
  demo.append(out);
  return out;
}

function mathRound() {
  demo.replaceChildren();
  const a = 1 + Math.floor(Math.random() * 9);
  const b = 1 + Math.floor(Math.random() * 9);
  const sum = a + b;
  const prompt = document.createElement("strong");
  prompt.dir = "ltr";
  prompt.className = "question";
  prompt.textContent = a + " + " + b + " = ?";
  demo.append(prompt);
  const options = [sum - 1, sum + 1];
  options.splice(Math.floor(Math.random() * 3), 0, sum);
  const out = status();
  options.forEach((n) =>
    control(n, () => {
      out.textContent = t(n === sum ? "demo.right" : "demo.wrong");
      if (n !== sum) return;
      demo.querySelectorAll("button").forEach((button) => {
        button.disabled = true;
      });
      control(t("demo.newRound"), mathRound);
    }),
  );
}

function colorLab() {
  const colors = [
    [t("colors.violet"), "#dec8f1"],
    [t("colors.blue"), "#b6dcff"],
    [t("colors.yellow"), "#ffe396"],
    [t("colors.green"), "#b8e2c1"],
  ];
  let i = 0;
  const out = status();
  control(t("demo.changeColor"), () => {
    const [name, color] = colors[i++ % colors.length];
    demo.style.background = color;
    out.style.color = "#262736";
    out.textContent = name + " " + color;
  });
}

function memoryGame() {
  demo.replaceChildren();
  const deck = ["★", "★", "♥", "♥", "◆", "◆"];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  let first = null;
  let locked = false;
  let matches = 0;
  const out = status();
  deck.forEach((symbol, index) => {
    const btn = control("؟", () => {
      if (locked || btn.disabled) return;
      btn.textContent = symbol;
      btn.disabled = true;
      btn.setAttribute("aria-label", symbol);
      if (!first) {
        first = btn;
        return;
      }
      const other = first;
      first = null;
      if (other.textContent === symbol) {
        matches++;
        out.textContent = t(
          matches === 3 ? "demo.foundAll" : "demo.foundPair",
        );
        if (matches === 3) control(t("demo.playAgain"), memoryGame);
        return;
      }
      locked = true;
      out.textContent = t("demo.remember");
      memoryTimer = setTimeout(() => {
        for (const el of [btn, other]) {
          el.disabled = false;
          el.textContent = "؟";
          el.setAttribute("aria-label", el.dataset.label);
        }
        locked = false;
      }, 750);
    });
    btn.dataset.label = t("demo.flip") + " " + (index + 1);
    btn.setAttribute("aria-label", btn.dataset.label);
  });
}

/* ---------------- reveal ---------------- */
let observer = null;
function observeReveals() {
  const items = document.querySelectorAll(".reveal:not(.visible)");
  if (!("IntersectionObserver" in window)) {
    items.forEach((el) => el.classList.add("visible"));
    return;
  }
  if (!observer) {
    observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("visible");
          observer.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
  }
  items.forEach((el) => observer.observe(el));
}

/* ---------------- contact form ---------------- */
const form = document.querySelector("form");
if (form) {
  form.onsubmit = async (event) => {
    event.preventDefault();
    const out = form.querySelector("output");
    const invalid = [form.elements.sender, form.elements.message].find(
      (field) => !field.value.trim(),
    );
    if (invalid) {
      out.textContent = t(
        invalid.name === "sender" ? "form.errName" : "form.errMsg",
      );
      invalid.focus();
      return;
    }
    const button = form.querySelector("button");
    button.disabled = true;
    out.textContent = t("form.sending");
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sender: form.elements.sender.value.trim(),
          message: form.elements.message.value.trim(),
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        out.textContent = body.error || t("form.fail");
        return;
      }
      out.textContent = t("form.ok", {
        name: form.elements.sender.value.trim(),
      });
      form.reset();
    } catch {
      out.textContent = t("form.net");
    } finally {
      button.disabled = false;
    }
  };
}

/* ---------------- section highlight ---------------- */
function wireNav() {
  const links = [...document.querySelectorAll("#nav a")];
  const sections = links
    .map((link) => document.querySelector(link.getAttribute("href")))
    .filter(Boolean);
  if (!("IntersectionObserver" in window) || !sections.length) return;
  const watcher = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        links.forEach((link) =>
          link.classList.toggle(
            "on",
            link.getAttribute("href") === "#" + entry.target.id,
          ),
        );
      });
    },
    { rootMargin: "-45% 0px -50% 0px" },
  );
  sections.forEach((section) => watcher.observe(section));
}

window.__refresh = () => {
  renderStory();
  renderAboutCards();
  renderSkills();
  renderRail();
  observeReveals();
};

/* ---------------- mobile menu ---------------- */
function wireMenu() {
  const burger = document.getElementById("burger");
  const sheet = document.getElementById("sheet");
  if (!burger || !sheet) return;
  const setOpen = (open) => {
    if (open) sheet.hidden = false;
    document.body.classList.toggle("menu-open", open);
    burger.setAttribute("aria-expanded", String(open));
    if (!open) setTimeout(() => { sheet.hidden = true; }, 220);
  };
  burger.onclick = () => setOpen(!document.body.classList.contains("menu-open"));
  sheet.querySelectorAll("a").forEach((link) => {
    link.onclick = () => setOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setOpen(false);
  });
  window.matchMedia("(min-width: 900px)").addEventListener("change", (event) => {
    if (event.matches) setOpen(false);
  });
}

// Everything the page shows comes from /api/profile. If that call fails the
// built-in copy and projects stay, so the page never ends up empty.
async function loadProfile() {
  try {
    const response = await fetch("/api/profile", { headers: { accept: "application/json" } });
    if (!response.ok) return;
    const data = await response.json();
    if (data.copy && window.I18N && window.I18N.load) window.I18N.load(data.copy);
    if (Array.isArray(data.projects) && data.projects.length) {
      PROJECTS = data.projects.map((row) => ({
        key: row.slug,
        color: row.color || "#ccebd8",
        art: (ART_MAP[row.art] || cityArt)(),
        external: !!row.external,
        url: row.url || "",
      }));
    }
    const portrait = data.media && data.media.portrait;
    const img = document.querySelector(".hero-media img");
    if (portrait && portrait.url && img) {
      img.src = portrait.url;
      img.alt = window.I18N.lang === "ar" ? portrait.alt_ar : portrait.alt_en;
    }
  } catch {}
}

document.addEventListener("DOMContentLoaded", async () => {
  await loadProfile();
  window.__refresh();
  wireRail();
  wireNav();
  wireMenu();
  document.getElementById("watchIntro")?.addEventListener("click", () => {
    // Play the opening again from the top.
    history.replaceState(null, "", location.pathname);
    location.reload();
  });
});
