p='public/3d.js'; s=open(p).read()
def rep(a,b):
    global s
    assert a in s, 'MISS '+a[:70]
    s=s.replace(a,b,1)

# low preset: cheap materials, fewer blocks, sub-native resolution
rep("""  low:    { dpr: 1, aa: false, shadows: false, blocks: 26, fog: 90 },
  medium: { dpr: 1.5, aa: true, shadows: false, blocks: 40, fog: 130 },
  high:   { dpr: 2, aa: true, shadows: true, blocks: 58, fog: 190 }""",
"""  // dpr is deliberately below native on low: a low-end phone is fill-rate bound.
  low:    { dpr: 0.75, aa: false, shadows: false, blocks: 20, fog: 85, bands: 2, flat: true },
  medium: { dpr: 1.25, aa: true, shadows: true, blocks: 38, fog: 130, bands: 99, flat: false },
  high:   { dpr: 2, aa: true, shadows: true, blocks: 56, fog: 190, bands: 99, flat: false }""")

rep("""function standard(color, extra = {}) {
  return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.8, metalness: 0.1 }, extra));
}""",
"""// One material factory for the whole scene. On the low preset it returns the
// cheap Lambert shader, so the low-end phone never pays for PBR.
let FLAT = false;
function standard(color, extra = {}) {
  if (FLAT) {
    const e = {};
    if (extra.emissive !== undefined) e.emissive = extra.emissive;
    if (extra.emissiveIntensity !== undefined) e.emissive = extra.emissive;
    return new THREE.MeshLambertMaterial(Object.assign({ color }, e));
  }
  return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.8, metalness: 0.1 }, extra));
}""")

rep("""  const floors = Math.max(2, Math.floor(h / 3));
  for (let i = 1; i < floors; i++) {
    if (r() > 0.55) continue;""",
"""  const q = QUALITY[quality] || QUALITY.medium;
  const floors = Math.min(q.bands, Math.max(2, Math.floor(h / 3)));
  for (let i = 1; i < floors; i++) {
    if (r() > 0.55) continue;""")

rep("""  const q = QUALITY[quality] || QUALITY.medium;
  onNear = opts.onNear || null;""",
"""  const q = QUALITY[quality] || QUALITY.medium;
  FLAT = !!q.flat;
  onNear = opts.onNear || null;""")

# adaptive guard: if the device cannot hold ~26fps, drop resolution further
rep("""function frame() {
  raf = requestAnimationFrame(frame);
  const dt = Math.min(0.05, clock.getDelta());""",
"""let fpsFrames = 0, fpsClock = 0, fpsShown = 0, degraded = 0;
function frame() {
  raf = requestAnimationFrame(frame);
  const dt = Math.min(0.05, clock.getDelta());
  fpsFrames++; fpsClock += dt;
  if (fpsClock >= 2) {
    fpsShown = Math.round(fpsFrames / fpsClock);
    fpsFrames = 0; fpsClock = 0;
    if (fpsShown < 26 && degraded < 2 && renderer) {
      degraded++;
      renderer.setPixelRatio(degraded === 1 ? 0.6 : 0.5);
      resize();
      if (onFps) onFps(fpsShown, degraded);
    }
  }""")

rep("""let container = null, onNear = null, onReady = null;""",
"""let container = null, onNear = null, onReady = null, onFps = null;""")
rep("""  onNear = opts.onNear || null;""", """  onNear = opts.onNear || null;
  onFps = opts.onFps || null;""")
rep("""export function current() { return { quality, mode, insideId, nearId }; }""",
"""export function current() { return { quality, mode, insideId, nearId, fps: fpsShown, degraded }; }""")
open(p,'w').write(s)
print('low preset hardened')
