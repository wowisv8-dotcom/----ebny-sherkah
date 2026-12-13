import io, sys

# ---------- index.html : compact glass HUD + bottom chip bar ----------
p = 'public/index.html'
s = open(p).read()
old = ".hud{position:absolute;top:8px;right:8px;left:8px;background:#0b0b0bdd;border:1px solid #d4af37;border-radius:10px;padding:8px;font-size:13px;z-index:6}"
new = (".hud{position:absolute;top:8px;right:8px;width:min(272px,44vw);background:#0b0b0bd0;"
       "border:1px solid #d4af3799;border-radius:12px;padding:8px 10px;font-size:12px;z-index:6;"
       "backdrop-filter:blur(4px)}\n"
       ".hud .hudtip{color:#9a9a9a;font-size:11px;margin-top:4px}\n"
       ".citybar{position:absolute;top:8px;left:8px;max-width:44vw;display:flex;flex-direction:column;"
       "gap:4px;z-index:6}\n"
       ".citybar .citybtn{margin:0;padding:4px 8px;font-size:12px;background:#0b0b0bd0;"
       "border:1px solid #d4af3766;border-radius:8px;text-align:right}")
assert old in s
s = s.replace(old, new, 1)
open(p, 'w').write(s)

# ---------- app.js : HUD markup ----------
p = 'public/app.js'
s = open(p).read()
old = """    <div class="hud">
      <div class="row"><b>مدينتك</b><span class="mut">${S.companies.length} مبنى ليك</span></div>
      <div class="row"><span class="mut">الرصيد</span><b class="gold">${fmt(S.user.cash)} ج.م</b></div>
      <div class="mut">اسحب تلف الكاميرا. الأسهم أو WASD تمشي، وعلى الموبايل استخدم الجويستيك.</div>
      <div class="row"><span class="mut">جودة الرسم</span><select data-act="q3d">${q}</select></div>
      <div class="row"><span class="mut">وقت اليوم</span><select data-act="t3d">${['day', 'night'].map(x => `<option value="${x}" ${tod3d === x ? 'selected' : ''}>${x === 'day' ? 'نهار' : 'ليل'}</option>`).join('')}</select></div>
      <div class="mut">اقرب لمبنى عشان تدخله، أو دوس على اسمه:</div>
      ${S.companies.map(k => `<button class="sec citybtn" data-act="enter3d" data-id="${k.id}">${esc(k.name)}</button>`).join('') || '<div class="mut">مفيش شركات لسه.</div>'}
    </div>"""
new = """    <div class="hud">
      <div class="row"><b>مدينتك</b><span class="mut">${S.companies.length} مبنى ليك</span></div>
      <div class="row"><span class="mut">الرصيد</span><b class="gold">${fmt(S.user.cash)} ج.م</b></div>
      <div class="row"><span class="mut">جودة</span><select data-act="q3d">${q}</select></div>
      <div class="row"><span class="mut">وقت اليوم</span><select data-act="t3d">${['day', 'night'].map(x => `<option value="${x}" ${tod3d === x ? 'selected' : ''}>${x === 'day' ? 'نهار' : 'ليل'}</option>`).join('')}</select></div>
      <div class="hudtip">اسحب تلف الكاميرا · WASD تمشي · على الموبايل الجويستيك</div>
    </div>
    <div class="citybar">
      ${S.companies.map(k => `<button class="sec citybtn" data-act="enter3d" data-id="${k.id}">${esc(k.name)}</button>`).join('') || '<div class="mut">مفيش شركات لسه.</div>'}
    </div>"""
assert old in s
s = s.replace(old, new, 1)
open(p, 'w').write(s)

# ---------- 3d.js : art pass (pavement not blown out, readable suit) ----------
p = 'public/3d.js'
s = open(p).read()
def rep(a, b):
    global s
    assert a in s, 'MISS ' + a[:70]
    s = s.replace(a, b, 1)
rep("sky: 0x8fb6dd, fog: 0xd3dee9, ground: 0x6a7078, pavement: 0xb8bdc4,",
    "sky: 0x8fb6dd, fog: 0xd3dee9, ground: 0x5d636b, pavement: 0x9aa1a9,")
rep("    suit: 0x1b1d22, skin: 0xd9b382, shoe: 0x101012,\n    wall: 0x2f2a25",
    "    suit: 0x2c3a4d, skin: 0xd9b382, shoe: 0x14161a,\n    wall: 0x2f2a25")
rep("day: { hemiSky: 0xf2f8ff, hemiGround: 0x9a9078, hemi: 2.6, ambient: 1.0, sun: 0xfff6e2, sunI: 2.4, sunPos: [58, 86, 34] }",
    "day: { hemiSky: 0xf2f8ff, hemiGround: 0x9a9078, hemi: 2.2, ambient: 0.75, sun: 0xfff6e2, sunI: 2.4, sunPos: [58, 86, 34] }")
open(p, 'w').write(s)
print('patch21 ok')
