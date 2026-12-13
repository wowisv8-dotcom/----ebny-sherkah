p = 'public/index.html'
s = open(p).read()
a = ".citybar{position:absolute;top:8px;left:8px;max-width:44vw;"
b = ".citybar{position:absolute;top:52px;left:8px;max-width:44vw;"
assert a in s
s = s.replace(a, b, 1)
open(p, 'w').write(s)

p = 'public/3d.js'
s = open(p).read()
def rep(a, b):
    global s
    assert a in s, 'MISS ' + a[:70]
    s = s.replace(a, b, 1)

# material cache must distinguish textured materials
rep("""  const key = `${color}|${FLAT ? 'l' : 's'}|${extra.emissive || 0}|${extra.emissiveIntensity || 0}|${extra.metalness || 0}`;""",
    """  const key = `${color}|${FLAT ? 'l' : 's'}|${extra.emissive || 0}|${extra.emissiveIntensity || 0}|${extra.metalness || 0}|${extra.map ? extra.map.uuid : ''}`;""")

# --- window facade texture so towers read as buildings at any distance
rep("""function tower(x, z, w, d, h, seed, wallColor, withShops) {""",
"""const texCache = new Map();
function facadeTex(wallColor) {
  const k = `${wallColor}|${tod}`;
  if (texCache.has(k)) return texCache.get(k);
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const x = c.getContext('2d');
  const hex = n => '#' + n.toString(16).padStart(6, '0');
  x.fillStyle = hex(wallColor); x.fillRect(0, 0, 64, 64);
  // two windows per tile, with a sill shadow under each
  const win = tod === 'day' ? hex(P.window) : hex(P.windowLit);
  x.fillStyle = win;
  x.fillRect(7, 9, 20, 20); x.fillRect(37, 9, 20, 20);
  x.fillRect(7, 41, 20, 20); x.fillRect(37, 41, 20, 20);
  x.fillStyle = 'rgba(0,0,0,0.16)';
  x.fillRect(7, 29, 20, 3); x.fillRect(37, 29, 20, 3);
  x.fillRect(7, 61, 20, 3); x.fillRect(37, 61, 20, 3);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 2;
  texCache.set(k, t);
  return t;
}

function tower(x, z, w, d, h, seed, wallColor, withShops) {""")

rep("""  const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), standard(wallColor, { roughness: 0.9, metalness: 0.05 }));""",
"""  const geo = new THREE.BoxGeometry(w, h, d);
  // scale the UVs so windows keep a constant real-world size on every face
  const uv = geo.attributes.uv;
  const ru = Math.max(1, w / 4.4), rv = Math.max(1, h / 4.4);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ru, uv.getY(i) * rv);
  const shell = new THREE.Mesh(geo, standard(wallColor, { map: facadeTex(wallColor), roughness: 0.9, metalness: 0.05 }));""")

# --- parked cars: keep them off the camera's shoulder
rep("""  for (let i = 0; i < q.parked; i++) {
    const c = car(P.car[Math.floor(r() * P.car.length)]);
    const along = (r() - 0.5) * GRID * CELL * 1.7;
    const side = r() < 0.5 ? -1 : 1;
    if (r() < 0.5) { c.position.set(along, 0, side * 9.6); c.rotation.y = 0; }
    else { c.position.set(side * 9.6, 0, along); c.rotation.y = Math.PI / 2; }
    g.add(c);
  }""",
"""  const SPAWN = { x: 3.5, z: 15 };
  for (let i = 0; i < q.parked; i++) {
    const c = car(P.car[Math.floor(r() * P.car.length)]);
    let along = (r() - 0.5) * GRID * CELL * 1.7;
    const side = r() < 0.5 ? -1 : 1;
    const onX = r() < 0.5;
    // never park in the player's own doorway: that puts a car in the camera
    for (let tries = 0; tries < 8; tries++) {
      const px = onX ? along : side * 9.6, pz = onX ? side * 9.6 : along;
      if (Math.hypot(px - SPAWN.x, pz - SPAWN.z) > 24) break;
      along = along + (along < 0 ? -8 : 8);
      if (Math.abs(along) > GRID * CELL * 0.85) along = -along;
    }
    if (onX) { c.position.set(along, 0, side * 9.6); c.rotation.y = 0; }
    else { c.position.set(side * 9.6, 0, along); c.rotation.y = Math.PI / 2; }
    g.add(c);
  }""")

# --- interior: ceiling, smaller lamp, brighter surfaces
rep("""  const win = new THREE.Mesh(new THREE.PlaneGeometry(9, 3.4), standard(0x9db3c8, { emissive: 0x9db3c8, emissiveIntensity: tod === 'day' ? 0.9 : 0.25 }));
  win.position.set(0, 3, 7.8); win.rotation.y = Math.PI; g.add(win);
  const lamp = new THREE.PointLight(0xffe2b0, 22, 34, 2);
  lamp.position.set(0, 4.2, 1.5); g.add(lamp);
  const ceil = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.16, 20), standard(0x1a1408, { emissive: 0xffe2b0, emissiveIntensity: 1.2 }));
  ceil.position.set(0, 4.9, 1.5); g.add(ceil);""",
"""  const win = new THREE.Mesh(new THREE.PlaneGeometry(9, 3.4), standard(0x9db3c8, { emissive: 0x9db3c8, emissiveIntensity: tod === 'day' ? 0.9 : 0.25 }));
  win.position.set(0, 3, 7.8); win.rotation.y = Math.PI; g.add(win);
  // a real ceiling, so the sky does not show over the walls
  const roof = new THREE.Mesh(new THREE.BoxGeometry(22.4, 0.3, 16.4), standard(0xd8d2c8, { roughness: 1, metalness: 0 }));
  roof.position.set(0, 5.15, 0); g.add(roof);
  const lamp = new THREE.PointLight(0xffe2b0, 26, 34, 2);
  lamp.position.set(0, 4.3, 1.5); g.add(lamp);
  const ceil = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 0.14, 16), standard(0xfff3d4, { emissive: 0xffe2b0, emissiveIntensity: 1.1 }));
  ceil.position.set(0, 4.94, 1.5); g.add(ceil);""")

open(p, 'w').write(s)
print('patch22 ok')
