p='public/3d.js'; s=open(p).read()
def rep(a,b):
    global s
    assert a in s, 'MISS '+a[:70]
    s=s.replace(a,b,1)
rep("""    hemiSky: 0x9ec4e8, hemiGround: 0x241a08, hemi: 0.75,
    sun: 0xffe6b8, sunI: 1.7, sunPos: [46, 74, 28],""",
"""    hemiSky: 0xbcd4ee, hemiGround: 0x3a2e18, hemi: 1.5, ambient: 0.35,
    sun: 0xfff0cf, sunI: 2.1, sunPos: [46, 74, 28],""")
rep("""    ground: 0x232a36,""", """    ground: 0x2c3546,""")
rep("""  fog: { low: 90, medium: 140, high: 200 },""", """  fog: { low: 170, medium: 260, high: 340 },""")
rep("""  scene.fog = new THREE.Fog(ART.palette.fog, 45, ART.fog[quality] || q.fog);""",
"""  scene.fog = new THREE.Fog(ART.palette.fog, 120, ART.fog[quality] || q.fog);""")
rep("""  scene.add(new THREE.HemisphereLight(L.hemiSky, L.hemiGround, L.hemi));""",
"""  scene.add(new THREE.HemisphereLight(L.hemiSky, L.hemiGround, L.hemi));
  if (L.ambient) scene.add(new THREE.AmbientLight(0xffffff, L.ambient));""")
rep("""    const camDist = 9.5, camH = 5.4;""", """    const camDist = 8.6, camH = 4.3;""")
rep("""    camera.lookAt(player.position.x, 1.6, player.position.z);""",
"""    camera.lookAt(player.position.x, 1.7, player.position.z);""")
open(p,'w').write(s)
print('lighting lifted')
