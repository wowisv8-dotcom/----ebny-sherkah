p = 'public/3d.js'
s = open(p).read()
def rep(a, b):
    global s
    assert a in s, 'MISS ' + a[:70]
    s = s.replace(a, b, 1)

# ---------------- state
rep("let onCar = null, wasOnRoad = true, kerbShake = 0, propsIn = [];",
    "let onCar = null, wasOnRoad = true, kerbShake = 0, propsIn = [];\n"
    "let forecourt = null, nearGarage = false, onGarage = null;")

# ---------------- property: estate in the spawn plaza + a car forecourt you can walk into
old_start = s.index("// his own cars and property, standing in the world")
old_end = s.index("function buildInterior(k) {")
new_prop = '''// his own cars and property, standing in the world
function homeBlock(g, a, x, z, scale) {
  const w = 8 * scale, d = 7 * scale, h = 3.4 * scale;
  const body = shellMesh(w, h, d, P.houseWall);
  body.position.set(x, h / 2 + 0.2, z);
  g.add(body);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 1.12, 0.35, d * 1.12), standard(P.houseRoof, { roughness: 0.9 }));
  roof.position.set(x, h + 0.4, z); roof.castShadow = true; g.add(roof);
  const garden = new THREE.Mesh(new THREE.BoxGeometry(w * 1.3, 0.08, d * 0.7), standard(P.garden, { roughness: 1 }));
  garden.position.set(x, 0.06, z - d * 0.95); g.add(garden);
  const pool = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, 0.1, d * 0.42),
    standard(P.pool, { metalness: 0.3, roughness: 0.15, emissive: P.pool, emissiveIntensity: tod === 'day' ? 0.15 : 0.5 }));
  pool.position.set(x, 0.12, z - d * 0.95); g.add(pool);
  const gate = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.2, 0.3), standard(P.trim, { metalness: 0.6, roughness: 0.4, emissive: 0x2a2208 }));
  gate.position.set(x - w / 2 - 1, 1.1, z + d / 2); g.add(gate);
  const nm = { villa: 'فيلا', palace: 'قصر', apartment: 'شقة' }[a.kind] || 'ملكك';
  const lab = label(nm, 'ملكك', '#1d7a3a');
  lab.position.set(x, h + 2.4, z);
  g.add(lab);
  obstacles.push({ x, z, w: w / 2 + 1, d: d / 2 + 1 });
}

function buildProperty(assets) {
  const list = (assets || []).filter(a => a && a.mode !== 'rent');
  if (!list.length) return null;
  const g = new THREE.Group();
  const cars = list.filter(a => a.kind === 'car');
  const homes = list.filter(a => a.kind === 'villa' || a.kind === 'apartment' || a.kind === 'palace');

  // the estate stands in the plaza he spawns facing, so it is the first thing he sees
  homes.slice(0, 2).forEach((a, i) => {
    homeBlock(g, a, i === 0 ? -7 : 7, -11, a.kind === 'palace' ? 1.15 : 1);
  });
  // anything else goes into a reserved block further out
  homes.slice(2, 4).forEach((a, i) => {
    const spot = [[1, 1], [-1, 1]][i] || [1, 1];
    homeBlock(g, a, spot[0] * CELL, spot[1] * CELL, a.kind === 'palace' ? 1.3 : 1);
  });

  // his cars sit in a forecourt beside the plaza, and that forecourt is a garage you can enter
  forecourt = null;
  if (cars.length) {
    const fx = 11.2, fz = 5;
    cars.slice(0, 4).forEach((a, i) => {
      const c = car(P.car[i % P.car.length]);
      c.position.set(fx, 0.12, fz - 4.6 + i * 3.1);
      c.rotation.y = Math.PI / 2;
      g.add(c);
      obstacles.push({ x: fx, z: fz - 4.6 + i * 3.1, w: 2.0, d: 2.0 });
    });
    const pad = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.06, 13.2), standard(P.kerb, { roughness: 0.95 }));
    pad.position.set(fx, 0.03, fz - 0.2); g.add(pad);
    const sign = label('جراج عربياتك', `${cars.length} عربية · ادخل`, '#1d7a3a');
    sign.position.set(fx, 3.4, fz + 5.2);
    g.add(sign);
    forecourt = { x: fx, z: fz };
  }
  return g;
}

// a simple garage interior with his cars parked inside
function buildGarage(assets) {
  const C = interiorPalette();
  const g = new THREE.Group();
  const floorCol = tod === 'day' ? 0x8b8f94 : 0x1c1e21;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(22, 16), standard(floorCol, { roughness: 0.85, metalness: 0.05 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; g.add(floor);
  const wallMat = standard(tod === 'day' ? 0xb9bcbf : 0x2a2d31, { roughness: 0.95 });
  [[22, 5, 0.4, 0, 2.5, -8], [22, 5, 0.4, 0, 2.5, 8], [0.4, 5, 16, -11, 2.5, 0], [0.4, 5, 16, 11, 2.5, 0]]
    .forEach(([w, h, d, x, y, z]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      m.position.set(x, y, z); m.receiveShadow = true; g.add(m);
    });
  const roof = new THREE.Mesh(new THREE.BoxGeometry(22.4, 0.3, 16.4), standard(tod === 'day' ? 0xd7d9db : 0x23262a, { roughness: 1 }));
  roof.position.set(0, 5.15, 0); g.add(roof);
  for (let i = -1; i <= 1; i++) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(11, 0.1, 0.45), standard(C.bright, { emissive: C.bright, emissiveIntensity: 0.5 }));
    strip.position.set(0, 4.96, i * 3.6); g.add(strip);
  }
  const lamp = new THREE.PointLight(0xffe9c8, 22, 40, 2);
  lamp.position.set(0, 4.2, 1); g.add(lamp);

  // painted bays
  const paint = standard(0xf2f2f0, { roughness: 0.9, emissive: 0xffffff, emissiveIntensity: 0.05 });
  [-7.2, -2.4, 2.4, 7.2].forEach(x => {
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 6.4), paint);
    line.position.set(x, 0.03, -3.4); g.add(line);
  });
  const bayBack = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.04, 0.12), paint);
  bayBack.position.set(0, 0.03, -6.6); g.add(bayBack);

  // his cars, parked nose-out
  const owned = (assets || []).filter(a => a && a.kind === 'car' && a.mode !== 'rent').slice(0, 4);
  const spots = [-4.8, 0, 4.8, 9.6];
  owned.forEach((a, i) => {
    const c = car(P.car[i % P.car.length]);
    c.position.set(spots[i] - 2.4, 0.12, -3.2);
    c.rotation.y = 0;
    g.add(c);
  });
  // bench, tyres, tool chest
  const bench = new THREE.Mesh(new THREE.BoxGeometry(6, 0.16, 1.2), standard(0x8a6a3f, { roughness: 0.85 }));
  bench.position.set(-6.4, 1.0, 6.6); g.add(bench);
  [[-8.9, 0.5], [-3.9, 0.5]].forEach(([x, y]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.0, 0.14), standard(0x3a3f46, { metalness: 0.5 }));
    leg.position.set(x, 0.5, 6.6); g.add(leg);
  });
  for (let i = 0; i < 6; i++) {
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.26, 12), standard(0x141416, { roughness: 0.95 }));
    tyre.position.set(8.6, 0.14 + Math.floor(i / 2) * 0.28, 6.4 + (i % 2) * 0.9);
    tyre.rotation.x = Math.PI / 2; g.add(tyre);
  }
  const chest = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.5, 0.9), standard(0xb8332b, { metalness: 0.35, roughness: 0.5 }));
  chest.position.set(8.8, 0.75, -6.8); chest.castShadow = true; g.add(chest);
  const plate = label('جراج عربياتك', `${owned.length} عربية`, '#1d7a3a');
  plate.position.set(0, 4.2, -7.6); plate.scale.multiplyScalar(1.5);
  g.add(plate);
  return g;
}

'''
s = s[:old_start] + new_prop + s[old_end:]

# ---------------- start(): reset garage state, wire the callback
rep("  onCar = opts.onCar || null;", "  onCar = opts.onCar || null;\n  onGarage = opts.onGarage || null;")
rep("  carHeading = -Math.PI / 2; carSpeed = 0; nearCar = false; wasOnRoad = true; kerbShake = 0;",
    "  carHeading = -Math.PI / 2; carSpeed = 0; nearCar = false; wasOnRoad = true; kerbShake = 0; nearGarage = false;")

# ---------------- walking branch: garage proximity
rep("""    // walking up to the car offers a drive""",
"""    // the forecourt is a garage door
    const ng = !!(forecourt && Math.hypot(player.position.x - forecourt.x, player.position.z - forecourt.z) < 8.5);
    if (ng !== nearGarage) { nearGarage = ng; if (onGarage) onGarage(ng); }

    // walking up to the car offers a drive""")

# ---------------- garage entry/exit
rep("""export function carToggle() {""",
"""export function enterGarage() {
  if (!scene || mode !== 'city') return false;
  if (interiorGroup) { scene.remove(interiorGroup); interiorGroup = null; }
  interiorGroup = buildGarage(propsIn);
  scene.add(interiorGroup);
  cityGroup.visible = false;
  if (player) player.visible = false;
  mode = 'garage';
  insideId = 'garage';
  if (onGarage) onGarage(false);
  if (onCar) onCar(null);
  camera.position.set(0, 3.4, 6.9);
  camera.lookAt(0, 1.4, -2.6);
  return true;
}

export function carToggle() {""")

rep("window.EBNY3D = { start, stop, enter, exit, carToggle,",
    "window.EBNY3D = { start, stop, enter, exit, enterGarage, carToggle,")

open(p, 'w').write(s)
print('patch27 3d ok')

# ---------------- app.js: garage prompt + action
p = 'public/app.js'
s = open(p).read()
def rep2(a, b):
    global s
    assert a in s, 'MISS2 ' + a[:70]
    s = s.replace(a, b, 1)
rep2("""    <div id="carBox" class="prompt" style="display:none;bottom:64px"></div>""",
     """    <div id="carBox" class="prompt" style="display:none;bottom:64px"></div>
    <div id="garageBox" class="prompt" style="display:none;bottom:112px"></div>""")
rep2("""    onCar: (st) => {""",
     """    onGarage: (on) => {
      const box = document.getElementById('garageBox');
      if (!box) return;
      if (on) {
        box.innerHTML = `الجراج هنا <button data-act="garage">ادخل الجراج</button>`;
        box.style.display = 'block';
      } else box.style.display = 'none';
    },
    onCar: (st) => {""")
rep2("""    case 'car': { if (window.EBNY3D) window.EBNY3D.carToggle(); return; }""",
     """    case 'car': { if (window.EBNY3D) window.EBNY3D.carToggle(); return; }
    case 'garage': {
      if (window.EBNY3D && window.EBNY3D.enterGarage()) {
        const gb = document.getElementById('garageBox'), cb = document.getElementById('carBox');
        if (gb) gb.style.display = 'none';
        if (cb) cb.style.display = 'none';
        const box = document.getElementById('insideBox');
        if (box) { box.innerHTML = `جراج عربياتك <button data-act="exit3d">اخرج</button>`; box.style.display = 'block'; }
      }
      return;
    }""")
open(p, 'w').write(s)
print('patch27 app ok')
