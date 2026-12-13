p='public/3d.js'; s=open(p).read()
def rep(a,b):
    global s
    assert a in s, 'MISS '+a[:70]
    s=s.replace(a,b,1)
# unlit faces were reading as black; lift the sky bounce so shade stays pale
rep("day: { hemiSky: 0xeaf3ff, hemiGround: 0x7a7058, hemi: 2.1, ambient: 0.65, sun: 0xfff6e2, sunI: 2.7, sunPos: [58, 86, 34] },",
    "day: { hemiSky: 0xf2f8ff, hemiGround: 0x9a9078, hemi: 2.6, ambient: 1.0, sun: 0xfff6e2, sunI: 2.4, sunPos: [58, 86, 34] },")
rep("    window: 0x53616f, windowLit: 0xffe9b8,", "    window: 0x7f8b99, windowLit: 0xffe9b8,")
rep("    const camDist = 7.8, camH = 4.0;", "    const camDist = 8.2, camH = 4.6;")
rep("  yaw = 0; pitch = -0.12;", "  yaw = 0; pitch = -0.2;")
open(p,'w').write(s)
print('shade lifted')
