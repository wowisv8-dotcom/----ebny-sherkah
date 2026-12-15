// The content editor. Every write goes to the admin-only endpoints, which
// check the same session cookie the game uses, so this page is useless to
// anyone who is not an admin.
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};

const post = async (path, body) => {
  const response = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body || {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "مش اتحفظ");
  return data;
};

const field = (label, value, onSave, opts = {}) => {
  const wrap = el("div");
  wrap.append(el("label", null, label));
  const input = opts.multiline ? el("textarea") : el("input");
  input.value = value == null ? "" : value;
  if (opts.dir) input.dir = opts.dir;
  wrap.append(input);
  const button = el("button", null, "حفظ");
  const status = el("span", "status", "");
  button.onclick = async () => {
    status.textContent = "...";
    try {
      await onSave(input.value);
      status.textContent = "اتحفظ";
    } catch (error) {
      status.textContent = error.message;
    }
  };
  wrap.append(button, status);
  return wrap;
};

const asText = (value) =>
  typeof value === "string" ? value : JSON.stringify(value, null, 2);

const asValue = (text, original) => {
  if (typeof original === "string") return text;
  return JSON.parse(text);
};

let data = null;

function renderProjects() {
  const box = $("projects");
  box.replaceChildren();
  const copyAr = (data.copy.find((r) => r.key === "projects" && r.lang === "ar") || {}).value || {};
  const copyEn = (data.copy.find((r) => r.key === "projects" && r.lang === "en") || {}).value || {};
  for (const row of data.projects) {
    const ar = copyAr[row.slug] || {};
    const en = copyEn[row.slug] || {};
    const card = el("div", "row");
    card.append(el("div", "k", row.slug));

    const grid3 = el("div", "grid3");
    const mk = (label, value, dir) => {
      const w = el("div");
      w.append(el("label", null, label));
      const i = el("input");
      i.value = value == null ? "" : value;
      if (dir) i.dir = dir;
      w.append(i);
      return { w, i };
    };
    const order = mk("الترتيب", row.sort_order);
    const art = mk("الرسمة", row.art, "ltr");
    const color = mk("اللون", row.color, "ltr");
    grid3.append(order.w, art.w, color.w);

    const grid2 = el("div", "grid2");
    const url = mk("اللينك", row.url, "ltr");
    const ext = mk("يفتح بره؟ (1 = آه)", row.external ? "1" : "", "ltr");
    grid2.append(url.w, ext.w);

    const words = el("div", "grid2");
    const tagAr = mk("عربي: التاج", ar.tag);
    const tagEn = mk("English: tag", en.tag, "ltr");
    const nameAr = mk("عربي: الاسم", ar.name);
    const nameEn = mk("English: name", en.name, "ltr");
    const descAr = mk("عربي: الوصف", ar.desc);
    const descEn = mk("English: description", en.desc, "ltr");
    words.append(tagAr.w, tagEn.w, nameAr.w, nameEn.w, descAr.w, descEn.w);

    const save = el("button", null, "حفظ");
    const status = el("span", "status", "");
    save.onclick = async () => {
      status.textContent = "...";
      try {
        await post("/api/admin/profile/project", {
          slug: row.slug,
          sort_order: Number(order.i.value) || 0,
          art: art.i.value.trim() || "city",
          color: color.i.value.trim() || "#ccebd8",
          url: url.i.value.trim(),
          external: ext.i.value.trim() === "1",
          visible: true,
          ar: { tag: tagAr.i.value, name: nameAr.i.value, desc: descAr.i.value },
          en: { tag: tagEn.i.value, name: nameEn.i.value, desc: descEn.i.value },
        });
        status.textContent = "اتحفظ";
      } catch (error) {
        status.textContent = error.message;
      }
    };
    const del = el("button", "danger", "امسح");
    del.onclick = async () => {
      if (!confirm("تمسح المشروع " + row.slug + "؟")) return;
      status.textContent = "...";
      try {
        await post("/api/admin/profile/project/delete", { slug: row.slug });
        status.textContent = "اتمسح";
        await load();
      } catch (error) {
        status.textContent = error.message;
      }
    };
    card.append(grid3, grid2, words, save, del, status);
    box.append(card);
  }
}

function renderMedia() {
  const box = $("media");
  box.replaceChildren();
  for (const row of data.media) {
    const card = el("div", "row");
    card.append(el("div", "k", row.key));
    const grid = el("div", "grid2");
    const mk = (label, value, dir) => {
      const w = el("div");
      w.append(el("label", null, label));
      const i = el("input");
      i.value = value == null ? "" : value;
      if (dir) i.dir = dir;
      w.append(i);
      return { w, i };
    };
    const url = mk("لينك الصورة", row.url, "ltr");
    const altAr = mk("الوصف العربي", row.alt_ar);
    const altEn = mk("English alt", row.alt_en, "ltr");
    grid.append(url.w, altAr.w, altEn.w);
    const save = el("button", null, "حفظ");
    const status = el("span", "status", "");
    save.onclick = async () => {
      status.textContent = "...";
      try {
        await post("/api/admin/profile/media", {
          key: row.key,
          url: url.i.value.trim(),
          alt_ar: altAr.i.value,
          alt_en: altEn.i.value,
        });
        status.textContent = "اتحفظ";
      } catch (error) {
        status.textContent = error.message;
      }
    };
    card.append(grid, save, status);
    box.append(card);
  }
}

function renderCopy() {
  const box = $("copy");
  box.replaceChildren();
  const byKey = new Map();
  for (const row of data.copy) {
    if (!byKey.has(row.key)) byKey.set(row.key, {});
    byKey.get(row.key)[row.lang] = row.value;
  }
  const keys = [...byKey.keys()].sort();
  for (const key of keys) {
    if (key === "projects") continue; // edited in the projects section above
    const card = el("div", "row");
    card.append(el("div", "k", key));
    const grid = el("div", "grid2");
    for (const lang of ["ar", "en"]) {
      const value = byKey.get(key)[lang];
      const wrap = el("div");
      wrap.append(el("label", null, lang === "ar" ? "عربي" : "English"));
      const input = typeof value === "string" ? el("input") : el("textarea");
      input.value = asText(value);
      if (lang === "en") input.dir = "ltr";
      wrap.append(input);
      const save = el("button", null, "حفظ");
      const status = el("span", "status", "");
      save.onclick = async () => {
        status.textContent = "...";
        try {
          await post("/api/admin/profile/copy", {
            key,
            lang,
            value: asValue(input.value, value),
          });
          status.textContent = "اتحفظ";
        } catch (error) {
          status.textContent = error.message;
        }
      };
      wrap.append(save, status);
      grid.append(wrap);
    }
    card.append(grid);
    box.append(card);
  }
}

async function load() {
  const response = await fetch("/api/admin/profile", { headers: { accept: "application/json" } });
  if (response.status === 403 || response.status === 401) {
    $("gate").classList.remove("hidden");
    $("editor").classList.add("hidden");
    return false;
  }
  if (!response.ok) throw new Error("مش قادر أقرا المحتوى");
  data = await response.json();
  $("gate").classList.add("hidden");
  $("editor").classList.remove("hidden");
  renderProjects();
  renderMedia();
  renderCopy();
  return true;
}

$("np-save").onclick = async () => {
  const status = $("np-status");
  status.textContent = "...";
  try {
    await post("/api/admin/profile/project", {
      slug: $("np-slug").value.trim(),
      sort_order: Number($("np-order").value) || 0,
      art: $("np-art").value,
      color: $("np-color").value.trim(),
      url: $("np-url").value.trim(),
      external: !!$("np-url").value.trim(),
      visible: true,
      ar: { tag: $("np-tag-ar").value, name: $("np-name-ar").value, desc: $("np-desc-ar").value },
      en: { tag: $("np-tag-en").value, name: $("np-name-en").value, desc: $("np-desc-en").value },
    });
    status.textContent = "اتضاف";
    await load();
  } catch (error) {
    status.textContent = error.message;
  }
};

load().catch((error) => {
  $("gate").classList.remove("hidden");
  $("gate").textContent = error.message;
});
