p='public/app.js'; s=open(p).read()
def rep(a,b):
    global s
    assert a in s, 'MISS '+a[:70]
    s=s.replace(a,b,1)

rep("""      <div class="row"><span class="mut">جودة الرسم</span><select data-act="q3d">${q}</select></div>""",
"""      <div class="row"><span class="mut">جودة الرسم</span><select data-act="q3d">${q}</select></div>
      <div class="row"><span class="mut">وقت اليوم</span><select data-act="t3d">${['day', 'night'].map(x => `<option value="${x}" ${tod3d === x ? 'selected' : ''}>${x === 'day' ? 'نهار' : 'ليل'}</option>`).join('')}</select></div>""")

rep("let nearCo = null;", "let nearCo = null;\nlet tod3d = localStorage.getItem('ebny3d.tod') || 'day';")

rep("""  window.EBNY3D.start(el, S.companies, {
    quality: q3d,""",
"""  window.EBNY3D.start(el, S.companies, {
    quality: q3d,
    timeOfDay: tod3d,""")

rep("""document.addEventListener('change', e => {
  if (e.target.dataset && e.target.dataset.act === 'q3d') {""",
"""document.addEventListener('change', e => {
  if (e.target.dataset && e.target.dataset.act === 't3d') {
    tod3d = e.target.value;
    localStorage.setItem('ebny3d.tod', tod3d);
    if (window.EBNY3D) window.EBNY3D.setTimeOfDay(tod3d);
  }
  if (e.target.dataset && e.target.dataset.act === 'q3d') {""")
open(p,'w').write(s)
print('day/night switch wired')
