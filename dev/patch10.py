p='public/3d.js'; s=open(p).read()
def rep(a,b):
    global s
    assert a in s, 'MISS '+a[:70]
    s=s.replace(a,b,1)

# palette toward reference 1: dark navy backdrop, pale blocks, white label cards
rep("""    sky: 0x14222f,
    fog: 0x16242f,
    ground: 0x121212,
    road: 0x1a1a1a,
    roadLine: 0xd4af37,
    building: 0x1d1d1f,
    window: 0x120f06,""",
"""    sky: 0x1b2436,          // dark slate blue, like the business-map reference
    fog: 0x1b2436,
    ground: 0x232a36,
    road: 0x2f3644,
    roadLine: 0xd4af37,
    building: 0xd6d7db,     // pale blocks that read from far away
    buildingAlt: 0xc3c6cc,
    window: 0x3b4250,""")
rep("""    const band = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.16, d * 0.86),
      standard(ART.palette.window, { emissive: GOLD, emissiveIntensity: 0.5, metalness: 0.3 }));""",
"""    const band = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.16, d * 0.86),
      standard(ART.palette.window, { emissive: 0x0d1119, emissiveIntensity: 0.4, metalness: 0.2 }));""")

# label card: white plate, dark text, small coloured value line (reference 1)
rep("""function label(text, color = '#d4af37') {
  const c = document.createElement('canvas');
  const pad = 24, fs = 44;
  const ctx = c.getContext('2d');
  ctx.font = `bold ${fs}px Tahoma, Arial, sans-serif`;
  const w = Math.ceil(ctx.measureText(text).width) + pad * 2;
  c.width = w; c.height = fs + pad;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(8,8,8,0.82)';
  g.strokeStyle = color; g.lineWidth = 3;
  g.beginPath(); g.roundRect(2, 2, c.width - 4, c.height - 4, 14); g.fill(); g.stroke();
  g.font = `bold ${fs}px Tahoma, Arial, sans-serif`;
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, c.width / 2, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  spr.scale.set(c.width / 90, c.height / 90, 1);
  return spr;
}""",
"""function label(text, sub, subColor) {
  const c = document.createElement('canvas');
  const pad = 26, fs = 42, ss = 30;
  const probe = c.getContext('2d');
  probe.font = `bold ${fs}px Tahoma, Arial, sans-serif`;
  const w1 = probe.measureText(text).width;
  probe.font = `bold ${ss}px Tahoma, Arial, sans-serif`;
  const w2 = sub ? probe.measureText(sub).width : 0;
  const w = Math.ceil(Math.max(w1, w2)) + pad * 2;
  const h = sub ? fs + ss + pad * 2 : fs + pad * 1.6;
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(250,250,252,0.96)';
  g.strokeStyle = 'rgba(20,26,38,0.25)'; g.lineWidth = 2;
  g.beginPath(); g.roundRect(2, 2, c.width - 4, c.height - 4, 12); g.fill(); g.stroke();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `bold ${fs}px Tahoma, Arial, sans-serif`;
  g.fillStyle = '#12161f';
  g.fillText(text, c.width / 2, sub ? pad + fs * 0.55 : c.height / 2);
  if (sub) {
    g.font = `bold ${ss}px Tahoma, Arial, sans-serif`;
    g.fillStyle = subColor || '#1d7a3a';
    g.fillText(sub, c.width / 2, pad + fs + ss * 0.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  spr.scale.set(c.width / 95, c.height / 95, 1);
  return spr;
}""")

rep("""  const lab = label(k.name);""",
"""  const perHour = Math.round(Number(k.last_profit) || 0);
  const lab = label(k.name, `${perHour.toLocaleString('ar-EG')} ج.م/ساعة`, perHour < 0 ? '#b3261e' : '#1d7a3a');""")
open(p,'w').write(s)
print('reference-1 look applied')
