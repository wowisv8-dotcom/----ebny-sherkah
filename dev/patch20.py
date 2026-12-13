p='public/3d.js'; s=open(p).read()
def rep(a,b):
    global s
    assert a in s, 'MISS '+a[:60]
    s=s.replace(a,b,1)
rep("""  const sun = new THREE.DirectionalLight(L.sun, L.sunI);
  sun.position.set(L.sunPos[0], L.sunPos[1], L.sunPos[2]);""",
"""  const sun = new THREE.DirectionalLight(L.sun, L.sunI);
  sun.position.set(L.sunPos[0], L.sunPos[1], L.sunPos[2]);
  // fill light from the opposite side so faces turned away from the sun stay
  // readable instead of collapsing to silhouettes
  if (tod === 'day') {
    const fill = new THREE.DirectionalLight(0xdfe9f5, 1.1);
    fill.position.set(-40, 50, -30);
    scene.add(fill);
  }""")
rep("""  renderer = new THREE.WebGLRenderer({ antialias: q.aa, powerPreference: 'low-power' });""",
"""  renderer = new THREE.WebGLRenderer({ antialias: q.aa, powerPreference: 'low-power' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;""")
open(p,'w').write(s)
print('fill light added')
