p = 'public/3d.js'
s = open(p).read()
def rep(a, b):
    global s
    assert a in s, 'MISS ' + a[:70]
    s = s.replace(a, b, 1)

# ---------------- ART additions
rep("""    wall: 0x2f2a25, floor: 0x241d18, desk: 0x4a3520, plant: 0x2f4a2f""",
    """    wall: 0x2f2a25, floor: 0x241d18, desk: 0x4a3520, plant: 0x2f4a2f,
    pavementShades: [0x9aa1a9, 0xa5a89f, 0x8f959c], kerb: 0xc3c8cd,
    pool: 0x37bfb4, houseWall: 0xf4eee3, houseRoof: 0xb8a794, garden: 0x6f8f5a""")
rep("""    wall: 0x241f1a, floor: 0x1a1512, desk: 0x2a2010, plant: 0x1d2a1d""",
    """    wall: 0x241f1a, floor: 0x1a1512, desk: 0x2a2010, plant: 0x1d2a1d,
    pavementShades: [0x2a313b, 0x2f3640, 0x262c35], kerb: 0x3a4149,
    pool: 0x1d7f7a, houseWall: 0x3a342c, houseRoof: 0x241f19, garden: 0x233020""")

# ---------------- module level road helpers
rep("const CELL = 30, GRID = 4;          // city grid: (2*GRID+1)^2 cells, roads between",
"""const CELL = 30, GRID = 4;          // city grid: (2*GRID+1)^2 cells, roads between
const ROADW = 9;
const distToLine = v => Math.abs(v - Math.round(v / CELL) * CELL);
const onRoad = (x, z) => distToLine(x) < ROADW / 2 - 0.5 || distToLine(z) < ROADW / 2 - 0.5;""")

# ---------------- shell helper with scaled facade UVs (used for shells and setbacks)
rep("""function tower(x, z, w, d, h, seed, wallColor, withShops) {""",
"""function shellMesh(w, h, d, wallColor) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const ru = Math.max(1, w / 4.4), rv = Math.max(1, h / 4.4);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ru, uv.getY(i) * rv);
  const m = new THREE.Mesh(geo, standard(wallColor, { map: facadeTex(wallColor), roughness: 0.9, metalness: 0.05 }));
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

function tower(x, z, w, d, h, seed, wallColor, withShops) {""")

rep("""  const geo = new THREE.BoxGeometry(w, h, d);
  // scale the UVs so windows keep a constant real-world size on every face
  const uv = geo.attributes.uv;
  const ru = Math.max(1, w / 4.4), rv = Math.max(1, h / 4.4);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ru, uv.getY(i) * rv);
  const shell = new THREE.Mesh(geo, standard(wallColor, { map: facadeTex(wallColor), roughness: 0.9, metalness: 0.05 }));
  shell.position.y = h / 2 + 0.35; shell.castShadow = true; shell.receiveShadow = true;
  g.add(shell);""",
"""  const shell = shellMesh(w, h, d, wallColor);
  shell.position.y = h / 2 + 0.35;
  g.add(shell);

  // silhouette variety: a setback top, a rooftop plant room, or an antenna
  const kind = r();
  if (kind < 0.42 && h > 10) {
    const cw = w * (0.5 + r() * 0.25), cd = d * (0.5 + r() * 0.25), ch = 1.6 + r() * 3.4;
    const cap = shellMesh(cw, ch, cd, wallColor);
    cap.position.set(0, h + 0.35 + ch / 2, 0);
    g.add(cap);
  } else if (kind < 0.62) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(w * 0.34, 1.1, d * 0.34), standard(P.trim, { metalness: 0.4, roughness: 0.6 }));
    box.position.set(w * 0.18, h + 0.9, -d * 0.15);
    g.add(box);
  } else if (h > 20) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.4, 6), standard(0x8d949c, { metalness: 0.6 }));
    mast.position.set(0, h + 2.0, 0);
    g.add(mast);
  }""")

# ---------------- pavements, kerbs and property in buildCity
rep("""  // streets: one strip per grid line, laid slightly above the pavement
  const roadMat = standard(P.road, { roughness: 1, metalness: 0 });
  const ROADW = 9;""",
"""  // streets: one strip per grid line, laid slightly above the pavement
  const roadMat = standard(P.road, { roughness: 1, metalness: 0 });""")

rep("""  // lane markings on the two main avenues""",
"""  // kerbs along the roads near the middle of town: the car feels them
  const kerbMat = standard(P.kerb, { roughness: 0.95, metalness: 0 });
  const kerbRange = quality === 'low' ? 1 : 2;
  for (let k = -kerbRange; k <= kerbRange; k++) {
    const along = k * CELL;
    const len = GRID * CELL * 2 + CELL;
    [-1, 1].forEach(side => {
      const a = new THREE.Mesh(new THREE.BoxGeometry(len, 0.2, 0.55), kerbMat);
      a.position.set(0, 0.1, along + side * (ROADW / 2 + 0.27)); g.add(a);
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.2, len), kerbMat);
      b.position.set(along + side * (ROADW / 2 + 0.27), 0.1, 0); g.add(b);
    });
  }

  // pavement shades so a long avenue is not one flat grey
  const paveMats = P.pavementShades.map(c => standard(c, { roughness: 1, metalness: 0 }));
  for (const [gx, gz] of cells) {
    if (Math.abs(gx) > 1 || Math.abs(gz) > 1) continue;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(CELL - ROADW, 0.1, CELL - ROADW), paveMats[(Math.abs(gx) + Math.abs(gz) + (gz > 0 ? 1 : 0)) % paveMats.length]);
    slab.position.set(gx * CELL, 0.05, gz * CELL);
    slab.receiveShadow = true; g.add(slab);
  }

  // lane markings on the two main avenues""")

rep("""  owned = (companies || []).map((k, i) => ownedBuilding(k, i));""",
"""  owned = (companies || []).map((k, i) => ownedBuilding(k, i));
  const props = buildProperty(propsIn);
  if (props) g.add(props);""")

rep("function buildCity(companies) {", "function buildCity(companies, propsIn) {")

rep("""function buildInterior(k) {""",
"""// his own cars and property, standing in the world
function buildProperty(assets) {
  const list = (assets || []).filter(a => a && a.mode !== 'rent');
  if (!list.length) return null;
  const g = new THREE.Group();
  const cars = list.filter(a => a.kind === 'car');
  const homes = list.filter(a => a.kind === 'villa' || a.kind === 'apartment' || a.kind === 'palace');
  cars.slice(0, 5).forEach((a, i) => {
    const c = car(P.car[i % P.car.length]);
    c.position.set(-7 - i * 3.6, 0.12, 12.6);
    c.rotation.y = Math.PI / 2;
    g.add(c);
    obstacles.push({ x: -7 - i * 3.6, z: 12.6, w: 2.2, d: 2.2 });
  });
  if (cars.length) {
    const lab = label('عربياتك', `${cars.length} عربية`);
    lab.position.set(-7 - (Math.min(cars.length, 5) - 1) * 1.8, 3.1, 12.6);
    g.add(lab);
  }
  homes.slice(0, 4).forEach((a, i) => {
    const big = a.kind === 'palace' ? 1.5 : a.kind === 'villa' ? 1.15 : 0.85;
    const w = 8 * big, d = 7 * big, h = 3.4 * big;
    const x = 26 + i * 26, z = 11.5;
    const body = shellMesh(w, h, d, P.houseWall);
    body.position.set(x, h / 2 + 0.2, z);
    g.add(body);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 1.12, 0.35, d * 1.12), standard(P.houseRoof, { roughness: 0.9 }));
    roof.position.set(x, h + 0.4, z); roof.castShadow = true; g.add(roof);
    // garden strip and a pool in front
    const garden = new THREE.Mesh(new THREE.BoxGeometry(w * 1.3, 0.08, d * 0.7), standard(P.garden, { roughness: 1 }));
    garden.position.set(x, 0.06, z - d * 0.95); g.add(garden);
    const pool = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, 0.1, d * 0.42), standard(P.pool, { metalness: 0.3, roughness: 0.15, emissive: P.pool, emissiveIntensity: tod === 'day' ? 0.15 : 0.5 }));
    pool.position.set(x, 0.12, z - d * 0.95); g.add(pool);
    const gate = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.2, 0.3), standard(P.trim, { metalness: 0.6, roughness: 0.4, emissive: 0x2a2208 }));
    gate.position.set(x - w / 2 - 1, 1.1, z + d / 2); g.add(gate);
    const nm = { car: 'عربية', villa: 'فيلا', palace: 'قصر', apartment: 'شقة' }[a.kind] || 'ملكك';
    const lab = label(nm, a.mode === 'rent' ? 'إيجار' : 'ملكك', '#1d7a3a');
    lab.position.set(x, h + 2.4, z);
    g.add(lab);
    obstacles.push({ x, z, w: w / 2 + 1, d: d / 2 + 1 });
  });
  return g;
}

function buildInterior(k) {""")

# ---------------- traffic must not drive through the player's car
rep("""  for (const m of movers) {
    m.t += dt * m.speed * m.dir;""",
"""  for (const m of movers) {
    const tooClose = playerCar && mode === 'drive' && m.mesh.position.distanceTo(playerCar.position) < 7;
    if (!tooClose) m.t += dt * m.speed * m.dir;""")

# ---------------- kerb feel while driving
rep("""    let hit = false;
    for (const o of obstacles) {
      if (Math.abs(nx - o.x) < o.w + 0.6 && Math.abs(nz - o.z) < o.d + 0.6) { hit = true; break; }
    }
    if (!hit && Math.abs(nx) < 228 && Math.abs(nz) < 228) {
      playerCar.position.x = nx; playerCar.position.z = nz;
    } else {
      carSpeed *= -0.18;
    }""",
"""    let hit = false;
    for (const o of obstacles) {
      if (Math.abs(nx - o.x) < o.w + 0.6 && Math.abs(nz - o.z) < o.d + 0.6) { hit = true; break; }
    }
    if (!hit && Math.abs(nx) < 228 && Math.abs(nz) < 228) {
      playerCar.position.x = nx; playerCar.position.z = nz;
      // a kerb bites: crossing off the tarmac costs speed and shakes the car
      const road = onRoad(nx, nz);
      if (wasOnRoad && !road) { carSpeed *= 0.55; kerbShake = 0.5; }
      if (!road) carSpeed *= Math.max(0, 1 - 1.1 * dt);
      wasOnRoad = road;
    } else {
      carSpeed *= -0.18;
    }
    kerbShake = Math.max(0, kerbShake - dt * 2.2);""")

rep("""    playerCar.position.y = 0.12 + Math.sin(clock.elapsedTime * 9) * 0.004 * Math.min(1, Math.abs(carSpeed) / 6);""",
"""    playerCar.position.y = 0.12 + Math.sin(clock.elapsedTime * 9) * 0.004 * Math.min(1, Math.abs(carSpeed) / 6)
      + Math.sin(clock.elapsedTime * 34) * 0.05 * kerbShake;""")

rep("let onCar = null;", "let onCar = null, wasOnRoad = true, kerbShake = 0, propsIn = [];")

# ---------------- start(): accept assets, reset road state
rep("""  cityGroup = buildCity(Array.isArray(companies) ? companies : []);""",
"""  propsIn = Array.isArray(opts.assets) ? opts.assets : [];
  cityGroup = buildCity(Array.isArray(companies) ? companies : [], propsIn);""")
rep("""  carHeading = -Math.PI / 2; carSpeed = 0; nearCar = false;""",
"""  carHeading = -Math.PI / 2; carSpeed = 0; nearCar = false; wasOnRoad = true; kerbShake = 0;""")

# ---------------- interiors: higher camera, calmer exposure
rep("""  camera.position.set(0, 3.1, 7.4);
  camera.lookAt(0, 1.6, -2.4);""",
"""  camera.position.set(0, 3.7, 8.6);
  camera.lookAt(0, 1.5, -2.2);""")

rep("""  const lamp = new THREE.PointLight(0xffe9c8, 30, 40, 2);
  lamp.position.set(0, 4.3, 0.5); g.add(lamp);""",
"""  const industrial = sector === 'industry' || sector === 'food';
  const lamp = new THREE.PointLight(0xffe9c8, industrial ? 15 : 24, 40, 2);
  lamp.position.set(0, 4.3, 0.5); g.add(lamp);""")

rep("""  const sector = k && k.sector ? String(k.sector) : '';
  if (sector === 'industry' || sector === 'food') factoryFurniture(g, C);""",
"""  if (industrial) factoryFurniture(g, C);""")

rep("""  const strip = new THREE.Mesh(new THREE.BoxGeometry(9, 0.1, 0.5), standard(C.bright, { emissive: C.bright, emissiveIntensity: 0.55 }));""",
"""  const strip = new THREE.Mesh(new THREE.BoxGeometry(9, 0.1, 0.5), standard(C.bright, { emissive: C.bright, emissiveIntensity: 0.4 }));""")

# sector must be known before the floor is built
rep("""function buildInterior(k) {
  const C = interiorPalette();""",
"""function buildInterior(k) {
  const C = interiorPalette();
  const sector = k && k.sector ? String(k.sector) : '';
  const industrial = sector === 'industry' || sector === 'food';""")

rep("""  const floor = new THREE.Mesh(new THREE.PlaneGeometry(22, 16), standard(C.floor, { roughness: 0.92, metalness: 0.02 }));""",
"""  const floorCol = industrial ? (tod === 'day' ? 0xa8a294 : 0x17130f) : C.floor;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(22, 16), standard(floorCol, { roughness: 0.94, metalness: 0.02 }));""")

open(p, 'w').write(s)
print('patch26 3d ok')

# ---------------- app.js: pass his assets into the scene
p = 'public/app.js'
s = open(p).read()
a = """    quality: q3d,
    timeOfDay: tod3d,"""
b = """    quality: q3d,
    timeOfDay: tod3d,
    assets: S.assets,"""
assert a in s
s = s.replace(a, b, 1)
open(p, 'w').write(s)
print('patch26 app ok')
