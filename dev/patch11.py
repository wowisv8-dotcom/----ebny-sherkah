p='public/app.js'; s=open(p).read()
old = """      <div class="row"><span class="mut">جودة الرسم</span><select data-act="q3d">${q}</select></div>"""
new = """      <div class="row"><span class="mut">جودة الرسم</span><select data-act="q3d">${q}</select></div>
      <div class="mut">اقرب لمبنى عشان تدخله، أو دوس على اسمه:</div>
      ${S.companies.map(k => `<button class="sec citybtn" data-act="enter3d" data-id="${k.id}">${esc(k.name)}</button>`).join('') || '<div class="mut">مفيش شركات لسه.</div>'}"""
assert old in s
open(p,'w').write(s.replace(old,new,1))
p='public/index.html'; s=open(p).read()
old2 = '.prompt{position:absolute;'
new2 = '.citybtn{margin:2px;padding:5px 8px;font-size:12px}\n.prompt{position:absolute;'
assert old2 in s
open(p,'w').write(s.replace(old2,new2,1))
print('city company list added')
