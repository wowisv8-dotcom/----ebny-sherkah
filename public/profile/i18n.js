// Bilingual layer: one dictionary, two languages, direction follows the language.
// Arabic is the original copy (Hassan's own words); English is a faithful translation.
const DICT = {
  ar: {
    title: "HASSAN EL-SAYED",
    "nav.home": "الرئيسية",
    "nav.about": "عني",
    "nav.skills": "مهاراتي",
    "nav.projects": "مشاريعي",
    "nav.contact": "تواصل",
    "nav.talk": "كلمني",
    "nav.menu": "القائمة",
    "hero.kicker": "ده حسن السيد",
    "hero.name": "حسن السيد",
    "hero.subA": "مبرمج صغير،",
    "hero.subB": "وأفكار كبيرة!",
    "hero.lede":
      "في 6 ابتدائي وحاول كتير إنه ينجح بس فشل، بس ما يأسش، وأخيراً نجح وحب يشارك نجاحه معاكم",
    "hero.cta1": "شوف شغلي",
    "hero.watch": "شوف الافتتاحية",
    "hero.scroll": "انزل تحت",
    "hero.alt": "حسن السيد",
    "stats.projects": "مشاريع",
    "stats.skills": "مهارات",
    "stats.dreams": "طموح كبير",
    "about.kicker": "عني",
    "about.q1": "مين",
    "about.q2": "هو حسن؟",
    "about.more": "اعرف أكتر",
    about: [
      "بصوا، أنا حسن، ولد عايش في القاهرة، وعندي 12 سنة.",
      "من وأنا عندي 11 سنة، بدأت أفكر إزاي أقدر أعمل موقع إلكتروني خاص بيا، وأستفيد منه في التعلم وتنفيذ أفكاري، وإزاي أقدر أعمل حاجات كتير باستخدام التكنولوجيا.",
      "بدأت رحلتي مع البرمجة من نفسي، وكنت بتعلم بمساعدة الذكاء الاصطناعي (AI)، أجرب وأكتشف وأتعلم حاجات جديدة.",
      "وبعد كده بدأت أول خطوة تعليمية منظمة ليا من خلال كورس CURVO، وده ساعدني أبدأ أتعلم البرمجة بشكل أعمق وأطور من مهاراتي.",
      "أنا لسه في بداية الطريق، لكن عندي طموح كبير إني أتعلم وأطور من نفسي، وأحوّل أفكارى لمشاريع حقيقية يشوفها الناس ويستخدموها.",
      "ودي مجرد البداية، ولسه عندي أفكار كتير نفسي أنفذها! 🚀",
    ],
    aboutCards: ["برمجة وتطوير", "أفكار وابتكار", "طموح ونمو"],
    "skills.kicker": "مهاراتي",
    "skills.h1": "مهارات",
    "skills.h2": "بتبني",
    "skills.h3": "المستقبل",
    "skills.note": "بتعلم كل يوم وبطوّر نفسي خطوة بخطوة.",
    "skills.more": "شوف الشغل",
    "skills.ring": "متوسط المهارات",
    skills: [
      { name: "HTML", level: 82, glyph: "</>", tint: "#e2453a" },
      { name: "CSS", level: 68, glyph: "#", tint: "#3f7fd0" },
      { name: "JavaScript", level: 51, glyph: "JS", tint: "#d9a520" },
      { name: "Scratch", level: 74, glyph: "S", tint: "#e8823a" },
      { name: "حل المشكلات", level: 66, glyph: "?", tint: "#8b5cf6" },
    ],
    "projects.kicker": "مشاريعي",
    "projects.h1": "أحلى",
    "projects.h2": "مشاريعي",
    "projects.note": "كل حاجة هنا اتعملت بإيدي، وتقدر تجرّبها بنفسك.",
    projects: {
      calc: {
        name: "تحدّي الحساب",
        tag: "ألعاب وتفكير",
        desc: "سباق صغير مع الأرقام. تقدر تحل المسألة؟",
      },
      color: {
        name: "معمل الألوان",
        tag: "ويب",
        desc: "جرّب ضغطة وشوف لون جديد يظهر قدامك.",
      },
      memory: {
        name: "لعبة الذاكرة",
        tag: "ألعاب وتفكير",
        desc: "اقلب الكروت ودوّر على كل شكلين زي بعض.",
      },
      ebny: {
        name: "ابني شركة – EBNY SHERKAH",
        tag: "استثمار ومحاكاة",
        desc: "افتح شركتك، خد قراراتك، وشوف مدينتك بتكبر كل يوم.",
      },
    },
    "contact.kicker": "كلمني",
    "contact.h1": "عندك",
    "contact.h2": "فكرة؟",
    "contact.note": "اكتبها هنا في صندوق الرسائل، وهقراها بنفسي.",
    "dialog.close": "إغلاق",
    "demo.right": "برافو! إجابة صح.",
    "demo.wrong": "قرّب شوية، جرّب تاني.",
    "demo.newRound": "مسألة جديدة",
    "demo.changeColor": "غيّر اللون",
    "demo.foundPair": "لقيت زوج!",
    "demo.foundAll": "لقيت كل الأشكال!",
    "demo.playAgain": "العب تاني",
    "demo.remember": "حاول تفتكر مكانهم.",
    "demo.flip": "اقلب الكارت",
    "colors.violet": "بنفسجي",
    "colors.blue": "أزرق",
    "colors.yellow": "أصفر",
    "colors.green": "أخضر",
    "form.name": "اسمك",
    "form.message": "رسالتك",
    "form.send": "ابعت الرسالة",
    "form.errName": "اكتب اسمك الأول.",
    "form.errMsg": "اكتب رسالتك الأول.",
    "form.sending": "بيتبعت…",
    "form.ok": "شكراً يا {name}! وصلت رسالتك.",
    "form.fail": "مش عارف أبعت الرسالة دلوقتي. جرّب تاني.",
    "form.net": "النت مش سامح دلوقتي. جرّب تاني.",
    "footer.line": "صُنع بحب للكود",
    "footer.city": "القاهرة",
    "intro.skip": "تخطّى ← شوف البروفايل",
    "intro.kicker": "أهلاً بيك في عالمي",
    "intro.h1pre": "أنا",
    "intro.name": "حسن السيد",
    "intro.sub": "مبرمج صغير، وأفكار كبيرة!",
    "intro.bio":
      "طالب في سنة ٦ ابتدائي، بحب البرمجة وألعاب التفكير. هنا بحوّل أفكاري لألعاب وتجارب تقدر تجرّبها بنفسك.",
    "intro.hint": "دوس «تخطّى» في أي وقت تدخل على طول",
  },
  en: {
    title: "HASSAN EL-SAYED",
    "nav.home": "Home",
    "nav.about": "About",
    "nav.skills": "Skills",
    "nav.projects": "Projects",
    "nav.contact": "Contact",
    "nav.talk": "Let's Talk",
    "nav.menu": "Menu",
    "hero.kicker": "This is Hassan El-Sayed",
    "hero.name": "Hassan",
    "hero.subA": "A Young Developer &",
    "hero.subB": "Dreamer",
    "hero.lede":
      "In 6th grade he tried hard to pass but failed. He didn't give up, and in the end he passed, and he wanted to share his success with you.",
    "hero.cta1": "Explore My Work",
    "hero.watch": "Watch Intro",
    "hero.scroll": "Scroll Down",
    "hero.alt": "Hassan El-Sayed",
    "stats.projects": "Projects",
    "stats.skills": "Skills",
    "stats.dreams": "Big Dreams",
    "about.kicker": "About me",
    "about.q1": "Who",
    "about.q2": "Am I?",
    "about.more": "Learn More",
    about: [
      "Look, I'm Hassan, a kid living in Cairo, and I'm 12 years old.",
      "When I was 11, I started thinking about how I could build a website of my own, use it to learn and to carry out my ideas, and how I could do a lot of things with technology.",
      "I started my programming journey on my own, learning with help from AI, trying things out, discovering and learning new stuff.",
      "Then I took my first organised learning step with the CURVO course, and that helped me start learning programming more deeply and improve my skills.",
      "I'm still at the start of the road, but I have a big ambition to learn, improve myself, and turn my ideas into real projects that people see and use.",
      "And this is just the beginning, I still have so many ideas I want to build! 🚀",
    ],
    aboutCards: [
      "Coding & Development",
      "Creativity & Innovation",
      "Ambition & Growth",
    ],
    "skills.kicker": "My skills",
    "skills.h1": "Skills",
    "skills.h2": "That Build the",
    "skills.h3": "Future",
    "skills.note": "I keep learning every day and improving step by step.",
    "skills.more": "Explore More",
    "skills.ring": "Skills Progress",
    skills: [
      { name: "HTML", level: 82, glyph: "</>", tint: "#e2453a" },
      { name: "CSS", level: 68, glyph: "#", tint: "#3f7fd0" },
      { name: "JavaScript", level: 51, glyph: "JS", tint: "#d9a520" },
      { name: "Scratch", level: 74, glyph: "S", tint: "#e8823a" },
      { name: "Problem solving", level: 66, glyph: "?", tint: "#8b5cf6" },
    ],
    "projects.kicker": "My projects",
    "projects.h1": "My Amazing",
    "projects.h2": "Projects",
    "projects.note": "Everything here is built by me, and you can try it yourself.",
    projects: {
      calc: {
        name: "Number Challenge",
        tag: "Games & thinking",
        desc: "A small race with numbers. Can you solve it?",
      },
      color: {
        name: "Color Lab",
        tag: "Web",
        desc: "One tap and a new color shows up in front of you.",
      },
      memory: {
        name: "Memory Game",
        tag: "Games & thinking",
        desc: "Flip the cards and find every matching pair.",
      },
      ebny: {
        name: "EBNY SHERKAH",
        tag: "Investment & simulation",
        desc: "Open your company, make your decisions, and watch your city grow every day.",
      },
    },
    "contact.kicker": "Let's talk",
    "contact.h1": "Got an",
    "contact.h2": "Idea?",
    "contact.note": "Write it in the message box and I'll read it myself.",
    "dialog.close": "Close",
    "demo.right": "Nice! That's right.",
    "demo.wrong": "Close. Try again.",
    "demo.newRound": "New problem",
    "demo.changeColor": "Change color",
    "demo.foundPair": "You found a pair!",
    "demo.foundAll": "You found every pair!",
    "demo.playAgain": "Play again",
    "demo.remember": "Try to remember where they are.",
    "demo.flip": "Flip card",
    "colors.violet": "Violet",
    "colors.blue": "Blue",
    "colors.yellow": "Yellow",
    "colors.green": "Green",
    "form.name": "Your name",
    "form.message": "Your message",
    "form.send": "Send message",
    "form.errName": "Type your name first.",
    "form.errMsg": "Type your message first.",
    "form.sending": "Sending…",
    "form.ok": "Thanks {name}! Your message arrived.",
    "form.fail": "I can't send the message right now. Try again.",
    "form.net": "The connection isn't cooperating. Try again.",
    "footer.line": "Made with love for code",
    "footer.city": "Cairo",
    "intro.skip": "Skip → See the profile",
    "intro.kicker": "Welcome to my world",
    "intro.h1pre": "I'm",
    "intro.name": "Hassan",
    "intro.sub": "A Young Developer & Dreamer",
    "intro.bio":
      "A 6th-grade student who loves coding and thinking games. This is where I turn my ideas into games and experiments you can try yourself.",
    "intro.hint": "Tap «Skip» any time to go straight in",
  },
};

const I18N = {
  lang: "ar",
  get dict() {
    return DICT[this.lang];
  },
  t(key, vars) {
    let value = this.dict[key];
    if (value === undefined) value = DICT.ar[key];
    if (typeof value === "string" && vars) {
      for (const [k, v] of Object.entries(vars))
        value = value.replace("{" + k + "}", v);
    }
    return value;
  },
  apply() {
    const html = document.documentElement;
    html.lang = this.lang;
    html.dir = this.lang === "ar" ? "rtl" : "ltr";
    document.title = this.t("title");
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const value = this.t(el.getAttribute("data-i18n"));
      if (typeof value === "string") el.textContent = value;
    });
    document
      .querySelectorAll("[data-i18n-aria]")
      .forEach((el) =>
        el.setAttribute("aria-label", this.t(el.getAttribute("data-i18n-aria"))),
      );
    document
      .querySelectorAll("[data-i18n-alt]")
      .forEach((el) =>
        el.setAttribute("alt", this.t(el.getAttribute("data-i18n-alt"))),
      );
    const label = document.getElementById("langLabel");
    if (label) label.textContent = this.lang === "ar" ? "EN" : "AR";
    if (typeof window.__refresh === "function") window.__refresh();
  },
  // The database is the source of truth: merge what it returned over the
  // built-in copy, so the page still renders if the request ever fails.
  load(copy) {
    if (!copy) return;
    for (const lang of ["ar", "en"]) {
      const src = copy[lang];
      if (!src) continue;
      for (const [key, value] of Object.entries(src)) {
        if (value !== null && value !== undefined) DICT[lang][key] = value;
      }
    }
    this.apply();
  },
  setLang(lang) {
    this.lang = lang === "en" ? "en" : "ar";
    try {
      localStorage.setItem("lang", this.lang);
    } catch {}
    this.apply();
  },
};

window.I18N = I18N;
window.t = (key, vars) => I18N.t(key, vars);

try {
  I18N.lang = localStorage.getItem("lang") === "en" ? "en" : "ar";
} catch {}
document.addEventListener("DOMContentLoaded", () => {
  I18N.apply();
  const btn = document.getElementById("langBtn");
  if (btn) btn.onclick = () => I18N.setLang(I18N.lang === "ar" ? "en" : "ar");
});
