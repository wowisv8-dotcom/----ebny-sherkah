p='public/3d.js'; s=open(p).read()
def rep(a,b):
    global s
    assert a in s, 'MISS '+a[:70]
    s=s.replace(a,b,1)
rep("""  const plate = label(k.name);""",
"""  // the room needs its own light: the city sun is outside the walls
  const lamp = new THREE.PointLight(0xffe2b0, 22, 34, 2);
  lamp.position.set(0, 4.2, 1.5);
  g.add(lamp);
  const ceil = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.16, 20),
    standard(0x1a1408, { emissive: 0xffe2b0, emissiveIntensity: 1.2 }));
  ceil.position.set(0, 4.9, 1.5);
  g.add(ceil);
  const plate = label(k.name);""")
rep("""  camera.position.set(0, 6.5, 13);
  camera.lookAt(0, 1.8, -2);""",
"""  camera.position.set(0, 3.0, 9.6);
  camera.lookAt(0, 1.9, -3.2);""")
rep("""    wall: 0x1c1c1c,""", """    wall: 0x2a2622,""")
rep("""    floor: 0x141110,""", """    floor: 0x1a1512,""")
open(p,'w').write(s)
print('interior lit and framed')
