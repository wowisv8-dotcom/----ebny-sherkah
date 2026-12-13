p = 'public/3d.js'
s = open(p).read()
def rep(a, b):
    global s
    assert a in s, 'MISS ' + a[:70]
    s = s.replace(a, b, 1)

# ---------------- detail budget per preset
rep("""  low:    { dpr: 0.75, aa: false, shadows: false, blocks: 42, bands: 2, lamps: 10, parked: 6, movers: 2, peds: 0, flat: true, fog: 210 },
  medium: { dpr: 1.25, aa: true, shadows: true, blocks: 72, bands: 99, lamps: 18, parked: 14, movers: 4, peds: 4, flat: false, fog: 300 },
  high:   { dpr: 2, aa: true, shadows: true, blocks: 100, bands: 99, lamps: 26, parked: 22, movers: 6, peds: 8, flat: false, fog: 380 }""",
"""  low:    { dpr: 0.75, aa: false, shadows: false, blocks: 42, bands: 2, lamps: 10, parked: 10, movers: 2, peds: 0, flat: true, fog: 210,
            props: 12, trees: 10, lights: 2, cross: 1, roof: 0, signs: 0.6, cheapCar: true },
  medium: { dpr: 1.25, aa: true, shadows: true, blocks: 72, bands: 99, lamps: 18, parked: 18, movers: 4, peds: 10, flat: false, fog: 300,
            props: 24, trees: 22, lights: 4, cross: 2, roof: 0.45, signs: 0.9, cheapCar: false },
  high:   { dpr: 2, aa: true, shadows: true, blocks: 100, bands: 99, lamps: 26, parked: 26, movers: 6, peds: 18, flat: false, fog: 380,
            props: 36, trees: 34, lights: 6, cross: 3, roof: 0.7, signs: 1, cheapCar: false }""")

# ---------------- facade variety: three window patterns
rep("""function facadeTex(wallColor) {
  const k = `${wallColor}|${tod}`;""",
"""function facadeTex(wallColor, pattern) {
  const pat = pattern || 0;
  const k = `${wallColor}|${tod}|${pat}`;""")

rep("""  const win = tod === 'day' ? hex(P.window) : hex(P.windowLit);
  x.fillStyle = win;
  x.fillRect(7, 9, 20, 20); x.fillRect(37, 9, 20, 20);
  x.fillRect(7, 41, 20, 20); x.fillRect(37, 41, 20, 20);
  x.fillStyle = 'rgba(0,0,0,0.16)';
  x.fillRect(7, 29, 20, 3); x.fillRect(37, 29, 20, 3);
  x.fillRect(7, 61, 20, 3); x.fillRect(37, 61, 20, 3);""",
"""  const win = tod === 'day' ? hex(P.window) : hex(P.windowLit);
  x.fillStyle = win;
  if (pat === 1) {
    // ribbon windows: two full-width bands per tile
    x.fillRect(2, 10, 60, 16); x.fillRect(2, 42, 60, 16);
    x.fillStyle = 'rgba(255,255,255,0.10)';
    x.fillRect(2, 10, 60, 3); x.fillRect(2, 42, 60, 3);
  } else if (pat === 2) {
    // glass curtain wall: fine grid
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) x.fillRect(3 + i * 16, 3 + j * 16, 13, 13);
  } else {
    x.fillRect(7, 9, 20, 20); x.fillRect(37, 9, 20, 20);
    x.fillRect(7, 41, 20, 20); x.fillRect(37, 41, 20, 20);
  }
  if (pat !== 2) {
    x.fillStyle = 'rgba(0,0,0,0.16)';
    x.fillRect(7, 29, 20, 3); x.fillRect(37, 29, 20, 3);
    x.fillRect(7, 61, 20, 3); x.fillRect(37, 61, 20, 3);
  }""")

rep("""function shellMesh(w, h, d, wallColor) {""",
"""function shellMesh(w, h, d, wallColor, pattern) {""")
rep("""  const m = new THREE.Mesh(geo, standard(wallColor, { map: facadeTex(wallColor), roughness: 0.9, metalness: 0.05 }));""",
"""  const m = new THREE.Mesh(geo, standard(wallColor, { map: facadeTex(wallColor, pattern), roughness: 0.9, metalness: 0.05 }));""")

# ---------------- tower: pattern, shop sign, rooftop clutter
rep("""  const shell = shellMesh(w, h, d, wallColor);
  shell.position.y = h / 2 + 0.35;
  g.add(shell);""",
"""  const pat = Math.floor(r() * 3);
  const shell = shellMesh(w, h, d, wallColor, pat);
  shell.position.y = h / 2 + 0.35;
  g.add(shell);
  const qd = QUALITY[quality] || QUALITY.medium;""")

rep("""  } else if (h > 20) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.4, 6), standard(0x8d949c, { metalness: 0.6 }));
    mast.position.set(0, h + 2.0, 0);
    g.add(mast);
  }""",
"""  } else if (h > 20) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.4, 6), standard(0x8d949c, { metalness: 0.6 }));
    mast.position.set(0, h + 2.0, 0);
    g.add(mast);
  }
  // rooftop clutter: a water tank and an air-con box
  if (r() < qd.roof) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 1.5, 10), standard(0x9aa0a6, { metalness: 0.35, roughness: 0.7 }));
    tank.position.set(-w * 0.22, h + 1.1, d * 0.18); g.add(tank);
    const ac = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 1.0), standard(0xb6bcc2, { metalness: 0.3, roughness: 0.6 }));
    ac.position.set(w * 0.2, h + 0.85, -d * 0.2); g.add(ac);
  }""")

rep("""    awning.position.set(0, 2.1, d / 2 + 0.45);
    g.add(awning);
  }""",
"""    awning.position.set(0, 2.1, d / 2 + 0.45);
    g.add(awning);
    // a lit shop sign, and sometimes a hanging vertical board
    if (r() < qd.signs) {
      const sc = SIGN_COLORS[Math.floor(r() * SIGN_COLORS.length)];
      const sign = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, 0.75, 0.16),
        standard(sc, { emissive: sc, emissiveIntensity: tod === 'day' ? 0.35 : 0.95 }));
      sign.position.set(0, 2.9, d / 2 + 0.14);
      g.add(sign);
      if (r() < 0.45) {
        const v = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 0.7),
          standard(sc, { emissive: sc, emissiveIntensity: tod === 'day' ? 0.3 : 0.85 }));
        v.position.set(w / 2 - 0.5, 3.4, d / 2 + 0.4);
        g.add(v);
      }
    }
  }""")

# ---------------- cheap parked car
rep("""function car(color) {""", """function car(color, cheap) {""")
rep("""  const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.18, 10);
  const wheelMat = standard(0x121214, { roughness: 0.9 });
  [[-0.82, 1.15], [0.82, 1.15], [-0.82, -1.15], [0.82, -1.15]].forEach(([x, z]) => {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.rotation.z = Math.PI / 2; w.position.set(x, 0.28, z);
    g.add(w);
  });
  g.add(body, cabin);""",
"""  if (cheap) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.42, 3.62), standard(0x1a1c20, { roughness: 0.95 }));
    skirt.position.y = 0.28;
    g.add(body, cabin, skirt);
    return g;
  }
  const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.18, 10);
  const wheelMat = standard(0x121214, { roughness: 0.9 });
  [[-0.82, 1.15], [0.82, 1.15], [-0.82, -1.15], [0.82, -1.15]].forEach(([x, z]) => {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.rotation.z = Math.PI / 2; w.position.set(x, 0.28, z);
    g.add(w);
  });
  g.add(body, cabin);""")

# ---------------- street furniture, trees, traffic lights
rep("""function pedestrian(seed) {""",
"""const SIGN_COLORS = [0xd94f4f, 0x3f6fbf, 0x2f9e6a, 0xe0a33c, 0x8a4fbf, 0xe0742c, 0x2f8fa8];

function streetProp(kind, x, z, side) {
  const g = new THREE.Group();
  if (kind === 'bench') {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.14, 0.6), standard(0x8a6a3f, { roughness: 0.9 }));
    seat.position.y = 0.52;
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.5, 0.12), standard(0x8a6a3f, { roughness: 0.9 }));
    back.position.set(0, 0.82, -0.26);
    g.add(seat, back);
  } else if (kind === 'bin') {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.9, 10), standard(0x3f6f5a, { metalness: 0.3, roughness: 0.7 }));
    b.position.y = 0.45;
    g.add(b);
  } else if (kind === 'hydrant') {
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.7, 8), standard(0xc0392b, { roughness: 0.6 }));
    h.position.y = 0.35;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), standard(0xc0392b, { roughness: 0.6 }));
    cap.position.y = 0.72;
    g.add(h, cap);
  } else {
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 1.1), standard(0x9a9c95, { roughness: 0.95 }));
    box.position.y = 0.28;
    const bush = new THREE.Mesh(new THREE.SphereGeometry(0.62, 8, 6), standard(P.plant, { roughness: 1 }));
    bush.position.y = 0.85;
    g.add(box, bush);
  }
  g.position.set(x, 0.2, z);
  g.rotation.y = side > 0 ? Math.PI : 0;
  return g;
}

function streetTree(x, z, seed) {
  const r = rnd(seed);
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 1.9, 6), standard(0x6b543a, { roughness: 0.95 }));
  trunk.position.y = 0.95;
  const crown = new THREE.Mesh(new THREE.SphereGeometry(1.05 + r() * 0.35, 8, 6), standard(P.plant, { roughness: 1 }));
  crown.position.y = 2.4;
  crown.castShadow = true;
  g.add(trunk, crown);
  g.position.set(x, 0.2, z);
  return g;
}

function trafficLight(x, z, rot) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 3.6, 6), standard(0x3a3f45, { metalness: 0.5 }));
  pole.position.y = 1.8;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.95, 0.28), standard(0x24282d, { roughness: 0.8 }));
  head.position.y = 3.5;
  const lamp = (y, c, on) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), standard(c, { emissive: c, emissiveIntensity: on ? 1.2 : 0.12 }));
    m.position.set(0, y, 0.16);
    return m;
  };
  g.add(pole, head, lamp(3.78, 0xd12b2b, true), lamp(3.5, 0xe0a33c, false), lamp(3.22, 0x2f9e6a, false));
  g.position.set(x, 0.2, z);
  g.rotation.y = rot || 0;
  return g;
}

function crossing(x, z, alongX) {
  const g = new THREE.Group();
  const mat = standard(0xf4f4f0, { roughness: 0.9 });
  for (let i = 0; i < 4; i++) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(alongX ? 0.9 : 6.6, 0.05, alongX ? 6.6 : 0.9), mat);
    stripe.position.set(alongX ? -3 + i * 2 : x, 0.13, alongX ? z : -3 + i * 2);
    if (alongX) stripe.position.x += x;
    g.add(stripe);
  }
  return g;
}

function pedestrian(seed) {""")

# ---------------- buildCity: place everything
rep("""  // parked cars along the kerbs""",
"""  // street trees and furniture along the central avenues
  const skip = (x, z) => Math.abs(x) < 16 && Math.abs(z) < 16;
  const blocked = (x, z, pad) => obstacles.some(o => Math.abs(x - o.x) < o.w + pad && Math.abs(z - o.z) < o.d + pad);
  for (let i = 0; i < q.trees; i++) {
    const along = ((i / Math.max(1, q.trees)) * 2 - 1) * GRID * CELL * 0.92;
    const side = i % 2 ? 1 : -1;
    const x = along, z = side * (ROADW / 2 + 4.6);
    if (skip(x, z) || blocked(x, z, 0.9)) continue;
    g.add(streetTree(x, z, 300 + i * 17));
    const x2 = side * (ROADW / 2 + 4.6), z2 = along + 7;
    if (!skip(x2, z2) && !blocked(x2, z2, 0.9)) g.add(streetTree(x2, z2, 900 + i * 23));
  }
  const PROP_KINDS = ['bench', 'bin', 'hydrant', 'planter'];
  for (let i = 0; i < q.props; i++) {
    const along = ((i / Math.max(1, q.props)) * 2 - 1) * GRID * CELL * 0.9 + 6;
    const side = i % 2 ? 1 : -1;
    const x = along, z = side * (ROADW / 2 + 2.9);
    if (skip(x, z) || blocked(x, z, 0.7)) continue;
    g.add(streetProp(PROP_KINDS[i % PROP_KINDS.length], x, z, side));
    const x2 = side * (ROADW / 2 + 2.9), z2 = along + 11;
    if (!skip(x2, z2) && !blocked(x2, z2, 0.7)) g.add(streetProp(PROP_KINDS[(i + 2) % PROP_KINDS.length], x2, z2, side));
  }

  // traffic lights and crossings at the junctions nearest the middle
  for (let k = 1; k <= q.lights; k++) {
    const ax = k * CELL;
    g.add(trafficLight(ax + ROADW / 2 + 1.1, ROADW / 2 + 1.1, Math.PI * 0.75));
    g.add(trafficLight(-ax - ROADW / 2 - 1.1, -ROADW / 2 - 1.1, -Math.PI * 0.25));
    if (k <= q.cross) {
      g.add(crossing(ax - 4.5, 0, false));
      g.add(crossing(0, -ax + 4.5, true));
    }
  }

  // parked cars along the kerbs""")

# parked cars: sit right against the kerb, cheap bodies on low
rep("""  for (let i = 0; i < q.parked; i++) {
    const c = car(P.car[Math.floor(r() * P.car.length)]);""",
"""  for (let i = 0; i < q.parked; i++) {
    const c = car(P.car[Math.floor(r() * P.car.length)], q.cheapCar);""")
rep("""    if (onX) { c.position.set(along, 0, side * 9.6); c.rotation.y = 0; }
    else { c.position.set(side * 9.6, 0, along); c.rotation.y = Math.PI / 2; }""",
"""    if (onX) { c.position.set(along, 0, side * (ROADW / 2 + 1.55)); c.rotation.y = 0; }
    else { c.position.set(side * (ROADW / 2 + 1.55), 0, along); c.rotation.y = Math.PI / 2; }""")
rep("""      const px = onX ? along : side * 9.6, pz = onX ? side * 9.6 : along;""",
"""      const px = onX ? along : side * (ROADW / 2 + 1.55), pz = onX ? side * (ROADW / 2 + 1.55) : along;""")

# parked cars must not park on a tree or a bench
rep("""    if (onX) { c.position.set(along, 0, side * (ROADW / 2 + 1.55)); c.rotation.y = 0; }""",
"""    if (Math.abs(along) < 15) continue;
    if (onX) { c.position.set(along, 0, side * (ROADW / 2 + 1.55)); c.rotation.y = 0; }""")

# ---------------- pedestrians walk along the pavement, with legs
rep("""function pedestrian(seed) {
  const r = rnd(seed);
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.7, 3, 8), standard(P.car[Math.floor(r() * P.car.length)], { roughness: 0.8 }));
  body.position.y = 0.85;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), standard(P.skin));
  head.position.y = 1.42;
  g.add(body, head);
  return g;
}""",
"""function pedestrian(seed) {
  const r = rnd(seed);
  const g = new THREE.Group();
  const coat = P.car[Math.floor(r() * P.car.length)];
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.62, 3, 8), standard(coat, { roughness: 0.8 }));
  body.position.y = 0.95;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), standard(P.skin));
  head.position.y = 1.5;
  const legMat = standard(0x24262b, { roughness: 0.9 });
  const legL = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.34, 3, 6), legMat);
  legL.position.set(-0.1, 0.4, 0);
  const legR = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.34, 3, 6), legMat);
  legR.position.set(0.1, 0.4, 0);
  g.add(body, head, legL, legR);
  g.userData.legs = [legL, legR];
  return g;
}""")

# pedestrians walk along the pavement instead of drifting
rep("""  for (let i = 0; i < q.peds; i++) {
    const p = pedestrian(700 + i * 13);
    const along = (r() - 0.5) * GRID * CELL * 1.6;
    const side = r() < 0.5 ? -1 : 1;
    p.position.set(along, 0.35, side * 11.5);
    g.add(p);
    peds.push({ mesh: p, phase: r() * 6.28, speed: 0.5 + r() * 0.6 });
  }""",
"""  for (let i = 0; i < q.peds; i++) {
    const p = pedestrian(700 + i * 13);
    const onX = r() < 0.5;
    const along = (r() - 0.5) * GRID * CELL * 1.7;
    const side = r() < 0.5 ? -1 : 1;
    const off = side * (ROADW / 2 + 3.4);
    if (onX) { p.position.set(along, 0.2, off); p.rotation.y = Math.PI / 2; }
    else { p.position.set(off, 0.2, along); p.rotation.y = 0; }
    g.add(p);
    peds.push({ mesh: p, phase: r() * 6.28, speed: 0.55 + r() * 0.7, onX, side, along, dir: r() < 0.5 ? 1 : -1 });
  }""")

rep("""  for (const p of peds) {
    p.phase += dt * p.speed;
    p.mesh.position.z += Math.sin(p.phase) * 0.02;
    p.mesh.position.x += Math.cos(p.phase * 0.7) * 0.03;
    p.mesh.rotation.y = Math.cos(p.phase * 0.7);
  }""",
"""  for (const p of peds) {
    p.phase += dt * p.speed;
    const walk = p.speed * dt * p.dir;
    if (p.onX) {
      p.mesh.position.x += walk;
      if (Math.abs(p.mesh.position.x) > GRID * CELL * 0.95) { p.dir *= -1; p.mesh.rotation.y = p.dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
      else p.mesh.rotation.y = p.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    } else {
      p.mesh.position.z += walk;
      if (Math.abs(p.mesh.position.z) > GRID * CELL * 0.95) { p.dir *= -1; p.mesh.rotation.y = p.dir > 0 ? 0 : Math.PI; }
      else p.mesh.rotation.y = p.dir > 0 ? 0 : Math.PI;
    }
    const legs = p.mesh.userData.legs;
    if (legs) {
      const sw = Math.sin(p.phase * 6) * 0.5;
      legs[0].rotation.x = sw; legs[1].rotation.x = -sw;
    }
  }""")

open(p, 'w').write(s)
print('patch30 ok')
