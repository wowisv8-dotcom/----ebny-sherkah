p='public/3d.js'; s=open(p).read()
def rep(a,b):
    global s
    assert a in s, 'MISS '+a[:70]
    s=s.replace(a,b,1)

# pavement is the whole ground; the streets are strips laid on top. Cheaper
# than a slab per cell and it reads as a proper block grid.
rep("""  const ground = new THREE.Mesh(new THREE.PlaneGeometry(560, 560), standard(P.road, { roughness: 1, metalness: 0 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  g.add(ground);""",
"""  const ground = new THREE.Mesh(new THREE.PlaneGeometry(560, 560), standard(P.pavement, { roughness: 1, metalness: 0 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  g.add(ground);

  // streets: one strip per grid line, laid slightly above the pavement
  const roadMat = standard(P.road, { roughness: 1, metalness: 0 });
  const ROADW = 9;
  for (let k = -GRID; k <= GRID; k++) {
    const along = k * CELL;
    const a = new THREE.Mesh(new THREE.BoxGeometry(GRID * CELL * 2 + CELL, 0.12, ROADW), roadMat);
    a.position.set(0, 0.06, along); a.receiveShadow = true; g.add(a);
    const b = new THREE.Mesh(new THREE.BoxGeometry(ROADW, 0.12, GRID * CELL * 2 + CELL), roadMat);
    b.position.set(along, 0.06, 0); b.receiveShadow = true; g.add(b);
  }""")

rep("""  for (const [gx, gz] of chosen) {
    const cx = gx * CELL, cz = gz * CELL;
    g.add(blockSlab(cx, cz, CELL - 7));
    const towers = r() < 0.45 ? 2 : 1;""",
"""  for (const [gx, gz] of chosen) {
    const cx = gx * CELL, cz = gz * CELL;
    const towers = r() < 0.5 ? 2 : 1;""")

rep("""  g.add(blockSlab(x, z, CELL - 6));
  const b = tower(x, z, w, d, h, seed, P.ownedWall, true);""",
"""  const b = tower(x, z, w, d, h, seed, P.ownedWall, true);""")

rep("""  low:    { dpr: 0.75, aa: false, shadows: false, blocks: 34,""",
"""  low:    { dpr: 0.75, aa: false, shadows: false, blocks: 42,""")
rep("""  medium: { dpr: 1.25, aa: true, shadows: true, blocks: 62,""",
"""  medium: { dpr: 1.25, aa: true, shadows: true, blocks: 72,""")
rep("""  high:   { dpr: 2, aa: true, shadows: true, blocks: 92,""",
"""  high:   { dpr: 2, aa: true, shadows: true, blocks: 100,""")

# player starts on the pavement corner so the first frame shows buildings
rep("""  player.position.set(0, 0.35, 16);""", """  player.position.set(3.5, 0.12, 15);""")
open(p,'w').write(s)
print('streets as strips, denser blocks')
