p = 'public/3d.js'
s = open(p).read()
def rep(a, b):
    global s
    assert a in s, 'MISS ' + a[:70]
    s = s.replace(a, b, 1)

rep("""|${extra.metalness || 0}|${extra.map ? extra.map.uuid : ''}`;""",
    """|${extra.metalness || 0}|${extra.opacity === undefined ? 1 : extra.opacity}|${extra.map ? extra.map.uuid : ''}`;""")

start = s.index("function buildInterior(k) {")
end = s.index("let fpsFrames = 0")
new_fn = '''function interiorPalette() {
  return tod === 'day'
    ? { wall: 0xe9e5dd, floor: 0xd2cabd, metal: 0x8d949c, glass: 0xbcd4e6, dark: 0x3a3f46, accent: 0xd4af37, screen: 0x2a3f57, bright: 0xfff6e0 }
    : { wall: 0x2a241e, floor: 0x1e1915, metal: 0x4a4f57, glass: 0x2c3d4d, dark: 0x1a1a1c, accent: 0xd4af37, screen: 0x1a2636, bright: 0xffe6a8 };
}

function officeFurniture(g, C) {
  // two rows of desks, each with a monitor and a chair
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      const x = -5.6 + col * 5.6, z = -3.4 + row * 4.6;
      const top = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 1.7), standard(0xb98a52, { roughness: 0.6, metalness: 0.1 }));
      top.position.set(x, 1.02, z); top.castShadow = true; g.add(top);
      [[-1.6, -0.7], [1.6, -0.7], [-1.6, 0.7], [1.6, 0.7]].forEach(([dx, dz]) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.0, 0.12), standard(C.metal, { metalness: 0.5 }));
        leg.position.set(x + dx, 0.51, z + dz); g.add(leg);
      });
      const screen = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.66, 0.06), standard(C.screen, { emissive: C.screen, emissiveIntensity: tod === 'day' ? 0.45 : 0.9 }));
      screen.position.set(x, 1.42, z - 0.5); g.add(screen);
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.1), standard(C.dark));
      stand.position.set(x, 1.2, z - 0.5); g.add(stand);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.14, 1.0), standard(C.dark, { roughness: 0.9 }));
      seat.position.set(x, 0.58, z + 1.3); g.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.7, 0.12), standard(C.dark, { roughness: 0.9 }));
      back.position.set(x, 0.95, z + 1.78); g.add(back);
    }
  }
  // glass meeting room in the far corner
  const glass = standard(C.glass, { transparent: true, opacity: 0.26, metalness: 0.2, roughness: 0.1 });
  [[-6.6, 0.3], [-6.6, 4.3], [-2.6, 2.3]].forEach(([x, z]) => {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.2, 4.0), glass);
    pane.position.set(x, 1.9, z); g.add(pane);
  });
  const table = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 1.4), standard(0xf0ece4, { roughness: 0.4 }));
  table.position.set(-4.6, 0.82, 2.3); g.add(table);
  // whiteboard + clock on the back wall
  const board = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.2, 0.1), standard(0xfbfbf8, { roughness: 0.5 }));
  board.position.set(5.4, 2.3, -7.75); g.add(board);
  const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.08, 18), standard(C.accent, { metalness: 0.6, emissive: 0x2a2208 }));
  clock.rotation.x = Math.PI / 2; clock.position.set(-1.6, 3.6, -7.75); g.add(clock);
}

function factoryFurniture(g, C) {
  // conveyor line down the middle with crates on it
  const belt = new THREE.Mesh(new THREE.BoxGeometry(13, 0.3, 1.6), standard(C.dark, { roughness: 0.85 }));
  belt.position.set(-1.5, 0.95, -2.2); belt.castShadow = true; g.add(belt);
  for (let i = 0; i < 9; i++) {
    const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.5, 8), standard(C.metal, { metalness: 0.6 }));
    roller.rotation.z = Math.PI / 2; roller.position.set(-7.6 + i * 1.5, 0.82, -2.2); g.add(roller);
  }
  for (let i = 0; i < 5; i++) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.8, 0.9), standard(0xc08a4a, { roughness: 0.9 }));
    box.position.set(-6.6 + i * 2.6, 1.5, -2.2); box.castShadow = true; g.add(box);
  }
  // two machines with hoppers
  for (let i = 0; i < 2; i++) {
    const x = 5.4, z = -4.6 + i * 5.2;
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 2.6), standard(C.metal, { metalness: 0.45, roughness: 0.55 }));
    base.position.set(x, 1.45, z); base.castShadow = true; g.add(base);
    const hopper = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 1.2, 10), standard(0x5c6670, { metalness: 0.5 }));
    hopper.position.set(x, 3.1, z); g.add(hopper);
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), standard(0x36d17a, { emissive: 0x36d17a, emissiveIntensity: 1.4 }));
    light.position.set(x + 1.1, 2.3, z + 1.35); g.add(light);
  }
  // stacked crates in the corner
  [[-8.2, 0.45, 5.4], [-8.2, 1.35, 5.4], [-7.1, 0.45, 5.4], [-8.2, 0.45, 6.6]].forEach(([x, y, z]) => {
    const c = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.9, 1.05), standard(0xb07c3f, { roughness: 0.95 }));
    c.position.set(x, y, z); g.add(c);
  });
  // a worker in a hi-vis vest
  const worker = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.72, 3, 8), standard(0xf0a71c, { roughness: 0.8 }));
  body.position.y = 0.92;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), standard(P.skin));
  head.position.y = 1.52;
  worker.add(body, head);
  worker.position.set(0.6, 0.02, 1.6);
  g.add(worker);
  // painted safety lines on the floor
  const lineMat = standard(0xe0b52a, { emissive: 0xe0b52a, emissiveIntensity: 0.2 });
  [[13, 0.08, 0.18, -1.5, 0.04, -0.6], [0.18, 0.08, 9, -8.4, 0.04, -0.4]].forEach(([w, h, d, x, y, z]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lineMat);
    m.position.set(x, y, z); g.add(m);
  });
}

function shopFurniture(g, C) {
  // three clothing racks with hanging items
  for (let r = 0; r < 3; r++) {
    const x = -6 + r * 5.6, z = -3;
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.6, 8), standard(C.metal, { metalness: 0.7 }));
    rail.rotation.z = Math.PI / 2; rail.position.set(x, 1.8, z); g.add(rail);
    [-1.7, 1.7].forEach(dx => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.8, 8), standard(C.metal, { metalness: 0.7 }));
      post.position.set(x + dx, 0.9, z); g.add(post);
    });
    for (let i = 0; i < 6; i++) {
      const col = P.car[(i + r) % P.car.length];
      const item = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.9, 0.1), standard(col, { roughness: 0.85 }));
      item.position.set(x - 1.35 + i * 0.54, 1.35, z); g.add(item);
    }
  }
  const counter = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.0, 1.2), standard(0xf0ece4, { roughness: 0.5 }));
  counter.position.set(0, 0.5, 5.6); counter.castShadow = true; g.add(counter);
  const till = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.4, 0.5), standard(C.dark));
  till.position.set(1.4, 1.2, 5.6); g.add(till);
  const mirror = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3), standard(0xdfeaf3, { metalness: 0.7, roughness: 0.15 }));
  mirror.position.set(9.6, 2.2, 2.2); mirror.rotation.y = -Math.PI / 2; g.add(mirror);
}

function buildInterior(k) {
  const C = interiorPalette();
  const g = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(22, 16), standard(C.floor, { roughness: 0.92, metalness: 0.02 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  g.add(floor);
  const wallMat = standard(C.wall, { roughness: 0.95 });
  [[22, 5, 0.4, 0, 2.5, -8], [22, 5, 0.4, 0, 2.5, 8], [0.4, 5, 16, -11, 2.5, 0], [0.4, 5, 16, 11, 2.5, 0]]
    .forEach(([w, h, d, x, y, z]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      m.position.set(x, y, z); m.receiveShadow = true; g.add(m);
    });
  // a real ceiling, so the sky does not show over the walls
  const roof = new THREE.Mesh(new THREE.BoxGeometry(22.4, 0.3, 16.4), standard(0xf2eee6, { roughness: 1, metalness: 0 }));
  roof.position.set(0, 5.15, 0); g.add(roof);
  // window wall behind the camera, plus strip lights on the ceiling
  const win = new THREE.Mesh(new THREE.PlaneGeometry(11, 3.2), standard(0x9db3c8, { emissive: 0x9db3c8, emissiveIntensity: tod === 'day' ? 1.0 : 0.22 }));
  win.position.set(0, 2.9, 7.78); win.rotation.y = Math.PI; g.add(win);
  for (let i = -1; i <= 1; i++) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(9, 0.1, 0.5), standard(C.bright, { emissive: C.bright, emissiveIntensity: 1.0 }));
    strip.position.set(0, 4.96, i * 3.4); g.add(strip);
  }
  const lamp = new THREE.PointLight(0xffe9c8, 30, 40, 2);
  lamp.position.set(0, 4.3, 0.5); g.add(lamp);

  const sector = k && k.sector ? String(k.sector) : '';
  if (sector === 'industry' || sector === 'food') factoryFurniture(g, C);
  else if (sector === 'clothes') shopFurniture(g, C);
  else officeFurniture(g, C);

  const plate = label(k.name || 'شركتي');
  plate.position.set(0, 4.2, -7.6); plate.scale.multiplyScalar(1.5);
  g.add(plate);
  return g;
}

'''
s = s[:start] + new_fn + s[end:]
open(p, 'w').write(s)
print('patch24 ok')
