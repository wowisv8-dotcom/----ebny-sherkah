p='public/3d.js'; s=open(p).read()
def rep(a,b):
    global s
    assert a in s, 'MISS '+a[:70]
    s=s.replace(a,b,1)

rep("""const GOLD = 0xd4af37, RED = 0xd12b2b, INK = 0x0b0b0b, CARD = 0x171717, WALL = 0x1c1c1c;""",
"""// ---------------------------------------------------------------------------
// ART DIRECTION — every colour, light and surface lives here and nowhere else.
// The look is meant to be swapped: change these values (or the material
// factories below) and the whole city follows. Style target: the composition
// and warmth of a modern open-world city game, rendered cheaply enough for a
// mid-range Android phone. Hassan's reference images fold in here.
// ---------------------------------------------------------------------------
const ART = {
  palette: {
    gold: 0xd4af37,
    red: 0xd12b2b,
    sky: 0x14222f,
    fog: 0x16242f,
    ground: 0x121212,
    road: 0x1a1a1a,
    roadLine: 0xd4af37,
    building: 0x1d1d1f,
    window: 0x120f06,
    ownedWall: 0x4a3620,
    ownedTrim: 0xd4af37,
    wall: 0x1c1c1c,
    floor: 0x141110,
    desk: 0x2a2010,
    plant: 0x1d2a1d,
    suit: 0x1b1d22,
    skin: 0xd9b382
  },
  light: {
    hemiSky: 0x9ec4e8, hemiGround: 0x241a08, hemi: 0.75,
    sun: 0xffe6b8, sunI: 1.7, sunPos: [46, 74, 28],
    shadows: { low: false, medium: true, high: true },
    shadowSize: { medium: 1024, high: 2048 }
  },
  fog: { low: 90, medium: 140, high: 200 },
  player: { height: 1.8, radius: 0.35 }
};
const GOLD = ART.palette.gold, RED = ART.palette.red, INK = ART.palette.sky,
  CARD = ART.palette.building, WALL = ART.palette.wall;

function standard(color, extra = {}) {
  return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.8, metalness: 0.1 }, extra));
}""")

rep("""function buildingBlock(x, z, w, d, h, seed) {
  const r = rnd(seed);
  const g = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color: CARD, roughness: 0.85, metalness: 0.15 }));""",
"""function buildingBlock(x, z, w, d, h, seed, wallColor) {
  const r = rnd(seed);
  const g = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
    standard(wallColor || ART.palette.building, { roughness: 0.88, metalness: 0.08 }));""")

rep("""    const band = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.16, d * 0.86),
      new THREE.MeshStandardMaterial({ color: 0x120f06, emissive: GOLD, emissiveIntensity: 0.55 }));""",
"""    const band = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.16, d * 0.86),
      standard(ART.palette.window, { emissive: GOLD, emissiveIntensity: 0.5, metalness: 0.3 }));""")

rep("""  const g = buildingBlock(x, z, w, d, h, seed);""",
"""  const g = buildingBlock(x, z, w, d, h, seed, ART.palette.ownedWall);""")

rep("""  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070707);
  scene.fog = new THREE.Fog(0x070707, 40, q.fog);
  camera = new THREE.PerspectiveCamera(60, 1, 0.1, 500);

  scene.add(new THREE.HemisphereLight(0x2a2a2a, 0x000000, 1.1));
  const sun = new THREE.DirectionalLight(0xffe9b0, 1.15);
  sun.position.set(30, 60, 20);
  if (q.shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -60; sun.shadow.camera.right = 60;
    sun.shadow.camera.top = 60; sun.shadow.camera.bottom = -60;
  }
  scene.add(sun);""",
"""  scene = new THREE.Scene();
  scene.background = new THREE.Color(ART.palette.sky);
  scene.fog = new THREE.Fog(ART.palette.fog, 45, ART.fog[quality] || q.fog);
  camera = new THREE.PerspectiveCamera(60, 1, 0.1, 500);

  const L = ART.light;
  scene.add(new THREE.HemisphereLight(L.hemiSky, L.hemiGround, L.hemi));
  const sun = new THREE.DirectionalLight(L.sun, L.sunI);
  sun.position.set(L.sunPos[0], L.sunPos[1], L.sunPos[2]);
  const wantShadows = !!L.shadows[quality];
  if (wantShadows) {
    sun.castShadow = true;
    const size = L.shadowSize[quality] || 1024;
    sun.shadow.mapSize.set(size, size);
    sun.shadow.camera.left = -70; sun.shadow.camera.right = 70;
    sun.shadow.camera.top = 70; sun.shadow.camera.bottom = -70;
    sun.shadow.bias = -0.0008;
  }
  scene.add(sun);
  if (wantShadows && renderer) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }""")

rep("""  const ground = new THREE.Mesh(new THREE.PlaneGeometry(420, 420),
    new THREE.MeshStandardMaterial({ color: 0x080808, roughness: 1 }));""",
"""  const ground = new THREE.Mesh(new THREE.PlaneGeometry(420, 420),
    standard(ART.palette.ground, { roughness: 1, metalness: 0 }));""")
rep("""    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d),
      new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 1 }));""",
"""    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d),
      standard(ART.palette.road, { roughness: 1, metalness: 0 }));""")
rep("""    const line = new THREE.Mesh(new THREE.BoxGeometry(w > d ? w : 0.18, 0.07, w > d ? 0.18 : d),
      new THREE.MeshStandardMaterial({ color: 0x120f06, emissive: GOLD, emissiveIntensity: 0.5 }));""",
"""    const line = new THREE.Mesh(new THREE.BoxGeometry(w > d ? w : 0.18, 0.07, w > d ? 0.18 : d),
      standard(ART.palette.roadLine, { emissive: GOLD, emissiveIntensity: 0.35 }));""")

rep("""  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 0.9, 4, 10),
    new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.7, metalness: 0.2 }));""",
"""  const body = new THREE.Mesh(new THREE.CapsuleGeometry(ART.player.radius, 0.9, 4, 10),
    standard(ART.palette.suit, { roughness: 0.65, metalness: 0.25 }));""")
rep("""  const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0xd9b382, roughness: 0.9 }));""",
"""  const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12),
    standard(ART.palette.skin, { roughness: 0.95, metalness: 0 }));""")
rep("""  const desk = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.18, 1.8),
    new THREE.MeshStandardMaterial({ color: 0x241d0c, metalness: 0.4, roughness: 0.5 }));""",
"""  const desk = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.18, 1.8),
    standard(ART.palette.desk, { metalness: 0.4, roughness: 0.5 }));""")
rep("""  const plant = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.36, 1.5, 8),
    new THREE.MeshStandardMaterial({ color: 0x1d2a1d }));""",
"""  const plant = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.36, 1.5, 8),
    standard(ART.palette.plant, { roughness: 1 }));""")
rep("""  const wallMat = new THREE.MeshStandardMaterial({ color: WALL, roughness: 0.9 });""",
"""  const wallMat = standard(ART.palette.wall, { roughness: 0.92 });""")
rep("""  const floor = new THREE.Mesh(new THREE.PlaneGeometry(22, 16),
    new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 }));""",
"""  const floor = new THREE.Mesh(new THREE.PlaneGeometry(22, 16),
    standard(ART.palette.floor, { roughness: 0.9 }));""")
open(p,'w').write(s)
print('art direction centralised')
