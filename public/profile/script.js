"use strict";
const $ = (selector) => document.querySelector(selector);
const avatar = $("#avatar");
function hideMissingPhoto() {
  avatar.hidden = true;
}
avatar.addEventListener("error", hideMissingPhoto);
if (avatar.complete && !avatar.naturalWidth) hideMissingPhoto();

// Small, local pixel illustrations keep the page usable offline.
const rect = (x, y, w, h, color) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}"/>`;
const path = (d, color) => `<path d="${d}" fill="${color}"/>`;
function pixels(rows, colors) {
  return rows
    .map((row, y) =>
      [...row]
        .map((key, x) => (colors[key] ? rect(x, y, 1, 1, colors[key]) : ""))
        .join(""),
    )
    .join("");
}
const character = [
  "........kkkkkk..........",
  "......kkhhhhhhkk........",
  ".....khhllllhhhkk.......",
  "....khllllhhhhhhhk......",
  "...khhhhllhhhhhbhhk.....",
  "...khhhhhhbbbhhhhhk.....",
  "..khhbhbbfffbhhbhhk.....",
  "..khbfffffffffbbhhk.....",
  "..khbfffffffffffbhk.....",
  "...kbffkkfffkkfffbk.....",
  "..kfffdwwkfdwwkfffk.....",
  "..ksffdwkkfdwkkffsk.....",
  "...ksfffffffffffsk......",
  "....kfffrfffrfffk.......",
  ".....ksfffkkfffk........",
  "......kssffffsk.........",
  ".....kbkksssskkbk.......",
  "...kkBBbbkffkbbBBkk.....",
  "..kBBBBBbbkkbbBBBBBk....",
  ".kBBLLBBBWbbWBBBLLBBk...",
  ".kBBLBBBBWBBWBBBBLBBk...",
  "kBBLBBBBBWBBWBBBBBLBBk..",
  "kBBLBBBBBBBBBBBBBBLBBk..",
  "kBBBBBBBBBBBBBBBBBBBBk..",
  "kkkkkkkkkkkkkkkkkkkkkk..",
];
$("#sprite").innerHTML = pixels(character, {
  k: "#242938",
  h: "#483228",
  l: "#78503a",
  b: "#322a31",
  f: "#f6bd87",
  s: "#d68c63",
  r: "#ef9c78",
  d: "#503829",
  w: "#fff6dd",
  B: "#426be1",
  L: "#7397ff",
  W: "#dbe7ff",
});
const star = (x, y, s, color) =>
  `<g transform="translate(${x} ${y}) scale(${s})">${path("M2 0h1v2h2v1H3v2H2V3H0V2h2z", color)}</g>`;
const cloud = (x, y, s) =>
  `<g transform="translate(${x} ${y}) scale(${s})">${path("M0 12h5V7h8V2h13v4h6v5h8v4h4v6H0z", "#a6b8c8")}${path("M2 13h5V8h8V4h9v4h6v5h8v3h4v3H2z", "#fbffff")}</g>`;
$("#world").innerHTML =
  cloud(22, 41, 1.25) +
  cloud(367, 56, 1.4) +
  cloud(56, 173, 0.75) +
  star(111, 49, 3, "#efb248") +
  star(355, 149, 2, "#4868d0") +
  star(72, 118, 1.5, "#6784da") +
  star(319, 24, 1.6, "#51aa7a") +
  path(
    "M83 206h23v-10h38v-6h185v7h36v9h29v20h-15v9h-23v11h-29v8h-41v8h-82v-6h-45v-9h-31v-10h-25v-10H83z",
    "#31353a",
  ) +
  path(
    "M88 210h301v11h-15v10h-24v10h-30v9h-40v7h-71v-6h-45v-9h-31v-10h-26v-10H88z",
    "#ac744c",
  ) +
  path(
    "M88 207h20v-8h39v-6h180v8h35v8h27v9h-17v4h-24v-5h-25v8h-19v-7h-30v4h-29v-4h-27v7h-24v-6h-30v5h-22v-7h-29v3H88z",
    "#569e52",
  ) +
  path("M89 206h21v-6h39v-6h177v8h35v7h28v4H89z", "#92d86b") +
  [
    [122, 225],
    [154, 234],
    [181, 225],
    [215, 241],
    [262, 232],
    [297, 243],
    [340, 229],
    [240, 251],
  ]
    .map(([x, y]) => rect(x, y, 9, 4, "#79553f"))
    .join("") +
  path("M113 200v-12h-6v-7h7v8h5v-16h5v15h6v-7h5v9h-9v10z", "#477b43") +
  path("M340 202v-18h4v18z", "#42784a") +
  rect(337, 178, 10, 9, "#e9a03d") +
  rect(340, 180, 4, 4, "#ffe583") +
  `<g transform="translate(322 99) rotate(9)"><rect width="44" height="30" rx="4" fill="#ffe09a" stroke="#292f39" stroke-width="2"/><text x="8" y="21" fill="#333" font-family="monospace" font-weight="bold" font-size="17">&lt;/&gt;</text></g>`;
const theme = $(".theme");
function setTheme(dark) {
  document.documentElement.classList.toggle("dark", dark);
  theme.textContent = dark ? "☀" : "☾";
  theme.setAttribute("aria-pressed", String(dark));
  theme.setAttribute(
    "aria-label",
    dark ? "تفعيل الوضع الفاتح" : "تفعيل الوضع الداكن",
  );
}
try {
  setTheme(localStorage.getItem("theme") === "dark");
} catch {
  setTheme(false);
}
theme.onclick = () => {
  const dark = !document.documentElement.classList.contains("dark");
  setTheme(dark);
  try {
    localStorage.setItem("theme", dark ? "dark" : "light");
  } catch {}
};
let magicTimer;
$(".magic").onclick = () => {
  const burst = $(".burst");
  clearTimeout(magicTimer);
  burst.classList.remove("go");
  void burst.offsetWidth;
  burst.textContent = "✦   +1   ✧   ✦";
  burst.classList.add("go");
  magicTimer = setTimeout(() => (burst.textContent = ""), 900);
};

// رابط لعبة الاستثمار المستقلة: ضَع رابط الموقع المنشور هنا عند جاهزيته.
// مثال: https://your-game-site.com
const investmentGameUrl = "https://br-mute-heart-bddy68r8-ebny.compute.c-8.us-east-2.aws.neon.tech/";
// The hero's game button points at the same place as the game card.
const gameLink = document.getElementById("gameLink");
if (gameLink && investmentGameUrl) {
  gameLink.href = investmentGameUrl;
  gameLink.target = "_blank";
  gameLink.rel = "noopener noreferrer";
}

// Each card opens a playable version of its experiment, or an external project site.
const projects = [
  {
    name: "تحدّي الحساب",
    category: "game",
    tag: "ألعاب وتفكير",
    color: "#c0dbff",
    desc: "سباق صغير مع الأرقام. تقدر تحل المسألة؟",
    art: calcArt(),
  },
  {
    name: "معمل الألوان",
    category: "web",
    tag: "ويب",
    color: "#e0cdf4",
    desc: "جرّب ضغطة وشوف لون جديد يظهر قدامك.",
    art: paletteArt(),
  },
  {
    name: "لعبة الذاكرة",
    category: "game",
    tag: "ألعاب وتفكير",
    color: "#ffe396",
    desc: "اقلب الكروت ودوّر على كل شكلين زي بعض.",
    art: memoryArt(),
  },
  {
    name: "ابني شركة – EBNY SHERKAH",
    category: "game",
    tag: "استثمار ومحاكاة",
    color: "#ccebd8",
    desc: "افتح شركتك، خد قراراتك، وشوف مدينتك بتكبر كل يوم.",
    art: cityArt(),
    external: true,
  },
];
function cityArt() {
  const win = (x, y) => rect(x, y, 6, 6, "#fff6dd");
  return (
    rect(58, 46, 26, 54, "#8fb9a4") +
    rect(86, 32, 30, 68, "#6fa287") +
    rect(118, 52, 24, 48, "#8fb9a4") +
    path("M58 46h26l-5-7H63z", "#1b4534") +
    path("M86 32h30l-6-8H92z", "#1b4534") +
    path("M118 52h24l-5-6h-14z", "#1b4534") +
    rect(52, 62, 34, 38, "#245b43") +
    rect(88, 48, 40, 52, "#2f6d52") +
    rect(130, 66, 30, 34, "#245b43") +
    path("M52 62h34l-6-7H58z", "#1b4534") +
    path("M88 48h40l-7-8H95z", "#1b4534") +
    path("M130 66h30l-6-6h-18z", "#1b4534") +
    win(58, 70) + win(70, 70) + win(58, 82) + win(70, 82) +
    win(96, 58) + win(108, 58) + win(96, 70) + win(108, 70) + win(102, 82) +
    win(136, 74) + win(148, 74) + win(136, 86) + win(148, 86) +
    rect(160, 44, 12, 56, "#245b43") +
    path("M160 44h12l-6-8z", "#f4c65e") +
    rect(165, 26, 2, 12, "#242938") +
    rect(167, 26, 8, 5, "#f4c65e") +
    rect(42, 22, 6, 3, "#f4c65e") + rect(38, 25, 14, 3, "#f4c65e") + rect(35, 28, 20, 7, "#f4c65e") + rect(38, 35, 14, 3, "#f4c65e") + rect(42, 38, 6, 3, "#f4c65e") +
    rect(44, 98, 140, 5, "#242938")
  );
}
function calcArt() {
  return (
    '<g transform="rotate(-7 110 56)">' +
    path("M84 7h51v5h5v91h-5v5H81v-5h-5V14h8z", "#242e48") +
    rect(81, 14, 53, 87, "#5b77b3") +
    rect(84, 17, 47, 80, "#819ad3") +
    rect(87, 22, 41, 23, "#29334d") +
    rect(90, 25, 35, 16, "#ccedd9") +
    '<text x="95" y="38" font-size="14" font-family="monospace" font-weight="bold" fill="#31445b">7+5</text>' +
    Array.from({ length: 12 }, (_, i) =>
      rect(
        87 + (i % 3) * 14,
        51 + Math.floor(i / 3) * 11,
        10,
        7,
        i % 3 === 2 ? "#ffca75" : "#e2ebf8",
      ),
    ).join("") +
    "</g>"
  );
}
function paletteArt() {
  return (
    path(
      "M64 22h12v-8h19V8h30v5h16v8h11v11h8v25h-8v11h-19v-5h-13v8h9v14h-6v10h-26v-5H81v-8H69V70H59V52h-5V33h10z",
      "#383043",
    ) +
    path(
      "M67 26h13v-8h18v-6h24v6h17v8h10v10h7v18h-8v10h-14v-6h-18v17h8v10h-6v6H99v-5H83v-9H73V67H64V50h-6V36h9z",
      "#ffe5ad",
    ) +
    [
      [78, 30, "#ec7772"],
      [100, 19, "#ffbc52"],
      [124, 26, "#7bc583"],
      [67, 51, "#7b9ee7"],
      [84, 69, "#be90d4"],
    ]
      .map(([x, y, c]) => rect(x, y, 12, 13, c))
      .join("") +
    '<g transform="rotate(38 132 62)">' +
    rect(129, 17, 9, 63, "#353146") +
    rect(131, 18, 5, 49, "#9763af") +
    rect(128, 68, 11, 12, "#d5d8e6") +
    path("M128 79h11v12h-4v8h-8V85z", "#51405b") +
    "</g>"
  );
}
function memoryArt() {
  return [
    [64, 29, -11, "#f6f3df", "#749bd0"],
    [112, 18, 9, "#faf7df", "#df7a67"],
  ]
    .map(
      ([x, y, r, b, c]) =>
        `<g transform="translate(${x} ${y}) rotate(${r} 23 32)">${rect(3, 4, 44, 66, "#795f38")}${rect(0, 0, 45, 65, "#34343d")}${rect(3, 3, 39, 59, b)}${rect(6, 6, 33, 53, c)}${path("M11 22h8v5h5v-5h8v12h-5v5h-5v5h-3v-5h-5v-5h-3z", "#fff1cc")}</g>`,
    )
    .join("");
}
const grid = $(".projects");
projects.forEach((p, index) => {
  // The investment game is a separate website, not an in-page demo.
  const card = document.createElement(p.external ? "a" : "button");
  card.className = "project reveal";
  card.dataset.category = p.category;
  if (p.external) {
    card.href = investmentGameUrl || "#projects";
    card.setAttribute("aria-label", `افتح ${p.name} في موقع مستقل`);
    if (investmentGameUrl) {
      card.target = "_blank";
      card.rel = "noopener noreferrer";
    } else {
      card.title = "أضف رابط موقع اللعبة بعد نشره";
      card.onclick = (event) => {
        event.preventDefault();
        alert("كارت اللعبة جاهز! أضف رابط موقع لعبة مشروعك في المتغير investmentGameUrl أعلى ملف script.js بعد نشر اللعبة.");
      };
    }
  }
  card.innerHTML = `<div class="art" style="--art:${p.color}"><span class="tag">${p.tag}</span><svg viewBox="0 0 220 116" aria-hidden="true">${star(40, 23, 1.4, "#fffdf3")}${star(170, 75, 2, "#fffdf3")}${p.art}</svg></div><div class="card"><h3>${p.name}</h3><p>${p.desc}</p></div>`;
  if (!p.external) card.onclick = () => openProject(index);
  grid.append(card);
});
document.querySelectorAll("[data-filter]").forEach(
  (button) =>
    (button.onclick = () => {
      document
        .querySelectorAll("[data-filter]")
        .forEach((item) =>
          item.setAttribute("aria-pressed", String(item === button)),
        );
      for (const card of grid.children) {
        card.hidden =
          button.dataset.filter !== "all" &&
          card.dataset.category !== button.dataset.filter;
        card.classList.remove("enter");
        if (!card.hidden) {
          void card.offsetWidth;
          card.classList.add("enter");
        }
      }
    }),
);
const dialog = $("dialog"),
  demo = $(".demo");
$(".close").onclick = () => dialog.close();
dialog.onclick = (e) => {
  if (e.target === dialog) {
    const box = dialog.getBoundingClientRect();
    if (
      e.clientX < box.left ||
      e.clientX > box.right ||
      e.clientY < box.top ||
      e.clientY > box.bottom
    )
      dialog.close();
  }
};
let memoryTimer;
dialog.onclose = () => clearTimeout(memoryTimer);
function openProject(index) {
  clearTimeout(memoryTimer);
  $("#modal-title").textContent = projects[index].name;
  $(".details").textContent = projects[index].desc;
  demo.replaceChildren();
  demo.style.background = "";
  if (index === 0) mathRound();
  else if (index === 1) colorLab();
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
  const a = 1 + Math.floor(Math.random() * 9),
    b = 1 + Math.floor(Math.random() * 9),
    sum = a + b;
  const prompt = document.createElement("strong");
  prompt.dir = "ltr";
  prompt.style.display = "block";
  prompt.textContent = `${a} + ${b} = ?`;
  demo.append(prompt);
  const options = [sum - 1, sum + 1];
  options.splice(Math.floor(Math.random() * 3), 0, sum);
  options.forEach((n) =>
    control(n, () => {
      out.textContent =
        n === sum ? "برافو! إجابة صح." : "قرّب شوية، جرّب تاني.";
      if (n === sum) {
        demo
          .querySelectorAll("button")
          .forEach((button) => (button.disabled = true));
        control("مسألة جديدة", mathRound);
      }
    }),
  );
  const out = status();
}
function colorLab() {
  const colors = [
    ["بنفسجي", "#dec8f1"],
    ["أزرق", "#b6dcff"],
    ["أصفر", "#ffe396"],
    ["أخضر", "#b8e2c1"],
  ];
  let i = 0;
  control("غيّر اللون", () => {
    const [name, color] = colors[i++ % colors.length];
    demo.style.background = color;
    out.style.color = "#262736";
    out.textContent = name + " " + color;
  });
  const out = status();
}
function memoryGame() {
  demo.replaceChildren();
  const deck = ["★", "★", "♥", "♥", "◆", "◆"];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  let first = null,
    locked = false,
    matches = 0;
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
        out.textContent = matches === 3 ? "لقيت كل الأشكال!" : "لقيت زوج!";
        if (matches === 3) control("العب تاني", memoryGame);
      } else {
        locked = true;
        out.textContent = "حاول تفتكر مكانهم.";
        memoryTimer = setTimeout(() => {
          for (const el of [btn, other]) {
            el.disabled = false;
            el.textContent = "؟";
            el.setAttribute("aria-label", el.dataset.label);
          }
          locked = false;
        }, 750);
      }
    });
    btn.dataset.label = "اقلب الكارت " + (index + 1);
    btn.setAttribute("aria-label", btn.dataset.label);
  });
  const out = status();
}
// Reveal once on entry. With no observer, all content is immediately visible.
for (const [name, level] of [
  ["HTML", 82],
  ["CSS", 68],
  ["JavaScript", 51],
  ["Scratch", 74],
  ["حل المشكلات", 66],
]) {
  const card = document.createElement("div");
  card.className = "skill reveal";
  card.innerHTML = `<h3>${name}</h3><div class="track" aria-hidden="true" style="--level:${level}%"><i></i></div>`;
  $(".skills").append(card);
}
const observer =
  "IntersectionObserver" in window
    ? new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("visible");
            observer.unobserve(entry.target);
          }
        });
      })
    : null;
document
  .querySelectorAll(".reveal")
  .forEach((el) =>
    observer ? observer.observe(el) : el.classList.add("visible"),
  );
$("form").onsubmit = async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const invalid = [form.elements.sender, form.elements.message].find(
    (field) => !field.value.trim(),
  );
  const out = form.querySelector("output");
  if (invalid) {
    out.textContent =
      invalid.name === "sender" ? "اكتب اسمك الأول." : "اكتب رسالتك الأول.";
    invalid.focus();
    return;
  }
  const button = form.querySelector("button");
  button.disabled = true;
  out.textContent = "بيتبعت…";
  try {
    const r = await fetch("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sender: form.elements.sender.value.trim(),
        message: form.elements.message.value.trim(),
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      out.textContent = j.error || "مش عارف أبعت الرسالة دلوقتي. جرّب تاني.";
      return;
    }
    out.textContent =
      "شكراً يا " + form.elements.sender.value.trim() + "! وصلت رسالتك.";
    form.reset();
  } catch (err) {
    out.textContent = "النت مش سامح دلوقتي. جرّب تاني.";
  } finally {
    button.disabled = false;
  }
};
