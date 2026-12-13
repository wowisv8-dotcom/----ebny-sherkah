p='public/3d.js'; s=open(p).read()
def rep(a,b):
    global s
    assert a in s, 'MISS '+a[:60]
    s=s.replace(a,b,1)
rep("sky: 0x9db3c8, fog: 0xc2ceda, ground: 0x5f666e, pavement: 0xa9aeb5,\n    road: 0x4d535a, line: 0xf2e7c6,",
    "sky: 0x8fb6dd, fog: 0xd3dee9, ground: 0x6a7078, pavement: 0xb8bdc4,\n    road: 0x6a7078, line: 0xfff4d4,")
rep("day: { hemiSky: 0xdbe9f7, hemiGround: 0x6b6250, hemi: 1.9, ambient: 0.55, sun: 0xfff3da, sunI: 2.4, sunPos: [58, 86, 34] },",
    "day: { hemiSky: 0xeaf3ff, hemiGround: 0x7a7058, hemi: 2.1, ambient: 0.65, sun: 0xfff6e2, sunI: 2.7, sunPos: [58, 86, 34] },")
rep("    const camDist = 7.6, camH = 3.5;", "    const camDist = 7.8, camH = 4.0;")
rep("  yaw = 0; pitch = -0.16;", "  yaw = 0; pitch = -0.12;")
open(p,'w').write(s)
print('daylight lifted')
