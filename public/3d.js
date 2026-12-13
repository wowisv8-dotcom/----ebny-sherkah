// EBNY SHERKAH — optional 3D city. Read-only view over the same account data:
// companies come from /api/state, so anything bought in management mode is a
// building here. Nothing in this file is authoritative.
import * as THREE from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';

const QUALITY = {
  // Low is the Galaxy A05s floor: cheap shader, no shadows, below-native
  // resolution, fewer buildings, no pedestrians. Light is never cut.
  low:    { dpr: 0.75, aa: false, shadows: false, blocks: 42, bands: 2, lamps: 10, parked: 10, movers: 3, peds: 0, flat: true, fog: 210,
            props: 12, trees: 10, lights: 2, cross: 1, roof: 0, signs: 0.6, cheapCar: true },
  medium: { dpr: 1.25, aa: true, shadows: true, blocks: 72, bands: 99, lamps: 18, parked: 18, movers: 5, peds: 10, flat: false, fog: 300,
            props: 24, trees: 22, lights: 4, cross: 2, roof: 0.45, signs: 0.9, cheapCar: false },
  high:   { dpr: 2, aa: true, shadows: true, blocks: 100, bands: 99, lamps: 26, parked: 26, movers: 7, peds: 18, flat: false, fog: 380,
            props: 36, trees: 34, lights: 6, cross: 3, roof: 0.7, signs: 1, cheapCar: false }
};

// ---------------------------------------------------------------------------
// ART DIRECTION — every colour, light and surface lives here and nowhere else.
// Change these values and the whole city follows. Day is the default; night is
// kept as an option. Style target: the pale-blocks-and-labels look of the
// business-map reference, warmed up, at a cost a mid-range phone can pay.
// ---------------------------------------------------------------------------
const ART = {
  day: {
    sky: 0x8fb6dd, skyTop: 0x5e93c9, skyHorizon: 0xdfe4e6, fog: 0xdde3e6, ground: 0x5d636b, pavement: 0x9aa1a9,
    road: 0x5b6169, line: 0xf2ece0,
    building: [0xeceef1, 0xdadde1, 0xc7cbd1, 0xb9bec6],
    ownedWall: 0x8a6a3f, trim: 0xd4af37,
    window: 0x7f8b99, windowLit: 0xffe9b8,
    lampPost: 0x3a3f45, lampBulb: 0xfff6d8,
    car: [0xd94f4f, 0x3f6fbf, 0xe8e8ea, 0x2f2f33, 0x4a8f5a, 0xe0a33c],
    suit: 0x2c3a4d, skin: 0xd9b382, shoe: 0x14161a,
    wall: 0x2f2a25, floor: 0x241d18, desk: 0x4a3520, plant: 0x2f4a2f,
    pavementShades: [0x9aa1a9, 0xa5a89f, 0x8f959c], kerb: 0xa4aab0,
    pool: 0x37bfb4, houseWall: 0xf4eee3, houseRoof: 0xb8a794, garden: 0x6f8f5a
  },
  night: {
    sky: 0x141d2b, skyTop: 0x0b1420, skyHorizon: 0x22303f, fog: 0x1a2635, ground: 0x1c222b, pavement: 0x2a313b,
    road: 0x171c23, line: 0xd4af37,
    building: [0x2b3140, 0x242a36, 0x333a49, 0x1f2531],
    ownedWall: 0x4a3620, trim: 0xd4af37,
    window: 0x2b3340, windowLit: 0xffd98a,
    lampPost: 0x2a2f36, lampBulb: 0xffe6a8,
    car: [0x8a2f2f, 0x2f4f8a, 0xd8d8da, 0x22222a, 0x2f6a45, 0xb08a2f],
    suit: 0x1b1d22, skin: 0xd9b382, shoe: 0x101012,
    wall: 0x241f1a, floor: 0x1a1512, desk: 0x2a2010, plant: 0x1d2a1d,
    pavementShades: [0x2a313b, 0x2f3640, 0x262c35], kerb: 0x3a4149,
    pool: 0x1d7f7a, houseWall: 0x3a342c, houseRoof: 0x241f19, garden: 0x233020
  },
  light: {
    day: { hemiSky: 0xf2f8ff, hemiGround: 0x9a9078, hemi: 1.9, ambient: 0.6, sun: 0xfff1d6, sunI: 2.7, sunPos: [72, 54, 44] },
    night: { hemiSky: 0x3c5170, hemiGround: 0x141009, hemi: 0.75, ambient: 0.2, sun: 0xa8bede, sunI: 0.55, sunPos: [-70, 34, -46] }
  },
  shadows: { low: false, medium: true, high: true },
  shadowSize: { medium: 1024, high: 2048 },
  player: { radius: 0.34, height: 1.8, speed: 7.4 },
  drive: { maxF: 21, maxR: 7, accel: 11, brake: 18, drag: 4.5, turn: 1.7, reach: 8 }
};

const CELL = 30, GRID = 4;          // city grid: (2*GRID+1)^2 cells, roads between
const ROADW = 9;
const distToLine = v => Math.abs(v - Math.round(v / CELL) * CELL);
const onRoad = (x, z) => distToLine(x) < ROADW / 2 - 0.5 || distToLine(z) < ROADW / 2 - 0.5;

let renderer, scene, camera, clock, raf = 0;
let cityGroup, interiorGroup, player, keys = {}, owned = [], obstacles = [];
let movers = [], peds = [], limbs = null, walkPhase = 0;
let crowdWalkers = [], crowdMeshes = [], crowdUs = [], HERO_U = null;
let heroPhase = 0, heroAmp = 0;
let camPeek = null, camFreeze = null;   // debug cameras for animation capture
let poseLock = null;
const HERO_STRIDE = 3.05;        // metres per full cycle at the hero's pace
const CROWD_SWING = 0.5, CROWD_SPEED = 1.35;
const crowdM4 = new THREE.Matrix4(), crowdQ = new THREE.Quaternion(), crowdV = new THREE.Vector3(), crowdS = new THREE.Vector3(), CROWD_UP = new THREE.Vector3(0, 1, 0);
let streetThings = [];   // trees and street furniture, so people do not stand inside them
let trafficGroup = null;
let playerShade = null;
let playerCar = null, carWheels = [], carSpeed = 0, carHeading = 0, nearCar = false, keyLatch = {};
let onCar = null, wasOnRoad = true, kerbShake = 0, propsIn = [];
let forecourt = null, nearGarage = false, onGarage = null;
let quality = 'medium', tod = 'day', mode = 'city', insideId = null, nearId = null;
let container = null, onNear = null, onReady = null, onFps = null;
let yaw = 0, pitch = -0.16, dragging = false, lastX = 0, lastY = 0, touchId = null, playerYawTarget = 0;
let joy = { active: false, dx: 0, dy: 0 };
let FLAT = false, P = ART.day;

const rnd = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const hexOf = n => '#' + n.toString(16).padStart(6, '0');
// a few percent of drift per building kills the plastic look
function tint(col, k) {
  const r = Math.min(255, Math.round(((col >> 16) & 255) * k));
  const g = Math.min(255, Math.round(((col >> 8) & 255) * k));
  const b = Math.min(255, Math.round((col & 255) * k));
  return (r << 16) | (g << 8) | b;
}

let contactTex = null;
function contactShadowTexture() {
  if (contactTex) return contactTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const grd = x.createRadialGradient(32, 32, 1, 32, 32, 31);
  grd.addColorStop(0, 'rgba(0,0,0,0.45)');
  grd.addColorStop(0.5, 'rgba(0,0,0,0.22)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = grd;
  x.fillRect(0, 0, 64, 64);
  contactTex = new THREE.CanvasTexture(c);
  return contactTex;
}

// one dark patch under everything that touches the ground: the cheapest way to
// stop objects looking like they were dropped onto the picture
function addContactShadows(g, spots) {
  if (!spots || !spots.length) return;
  const geo = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.MeshBasicMaterial({ map: contactShadowTexture(), transparent: true, depthWrite: false });
  const inst = new THREE.InstancedMesh(geo, mat, spots.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  const v = new THREE.Vector3(), sc = new THREE.Vector3();
  spots.forEach((sp, i) => {
    v.set(sp.x, 0.02, sp.z);
    sc.set(sp.w || 1, sp.l || sp.w || 1, 1);
    m4.compose(v, q, sc);
    inst.setMatrixAt(i, m4);
  });
  inst.instanceMatrix.needsUpdate = true;
  inst.frustumCulled = false;
  inst.renderOrder = 2;
  g.add(inst);
}

function contactPatch(w, l) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), new THREE.MeshBasicMaterial({ map: contactShadowTexture(), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 2;
  return m;
}

// A vertical gradient sky on the inside of a big sphere: the horizon is warm and
// pale, the zenith is deeper, and the fog colour matches the horizon so distant
// blocks fade into it instead of ending on a hard edge.
function skyDome(P) {
  const c = document.createElement('canvas');
  c.width = 8; c.height = 128;
  const x = c.getContext('2d');
  const grd = x.createLinearGradient(0, 0, 0, 128);
  grd.addColorStop(0, hexOf(P.skyTop || P.sky));
  grd.addColorStop(0.55, hexOf(P.skyHorizon || P.fog));
  grd.addColorStop(1, hexOf(P.skyHorizon || P.fog));
  x.fillStyle = grd;
  x.fillRect(0, 0, 8, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(520, 16, 12),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, depthWrite: false, fog: false })
  );
  dome.renderOrder = -1;
  return dome;
}
const matCache = new Map();
function standard(color, extra = {}) {
  const key = `${color}|${FLAT ? 'l' : 's'}|${extra.emissive || 0}|${extra.emissiveIntensity || 0}|${extra.metalness || 0}|${extra.opacity === undefined ? 1 : extra.opacity}|${extra.map ? extra.map.uuid : ''}`;
  if (matCache.has(key)) return matCache.get(key);
  let m;
  if (FLAT) {
    const e = {};
    if (extra.emissive !== undefined) e.emissive = extra.emissive;
    // the facade texture is a few tiny 64px canvases, so even the low preset keeps it:
    // without windows the blocks read as blank cardboard
    if (extra.map) e.map = extra.map;
    m = new THREE.MeshLambertMaterial(Object.assign({ color }, e));
  } else {
    m = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.82, metalness: 0.08 }, extra));
  }
  matCache.set(key, m);
  return m;
}

function label(text, sub, subColor) {
  const c = document.createElement('canvas');
  const pad = 26, fs = 42, ss = 30;
  const probe = c.getContext('2d');
  probe.font = `bold ${fs}px Tahoma, Arial, sans-serif`;
  const w1 = probe.measureText(text).width;
  probe.font = `bold ${ss}px Tahoma, Arial, sans-serif`;
  const w2 = sub ? probe.measureText(sub).width : 0;
  const w = Math.ceil(Math.max(w1, w2)) + pad * 2;
  const h = sub ? fs + ss + pad * 2 : fs + pad * 1.6;
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(252,252,253,0.97)';
  g.strokeStyle = 'rgba(20,26,38,0.22)'; g.lineWidth = 2;
  g.beginPath(); g.roundRect(2, 2, c.width - 4, c.height - 4, 12); g.fill(); g.stroke();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `bold ${fs}px Tahoma, Arial, sans-serif`;
  g.fillStyle = '#12161f';
  g.fillText(text, c.width / 2, sub ? pad + fs * 0.55 : c.height / 2);
  if (sub) {
    g.font = `bold ${ss}px Tahoma, Arial, sans-serif`;
    g.fillStyle = subColor || '#1d7a3a';
    g.fillText(sub, c.width / 2, pad + fs + ss * 0.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  spr.scale.set(c.width / 92, c.height / 92, 1);
  return spr;
}

// ---------------------------------------------------------------- the player
// ---------------------------------------------------------------------------
// LIFE — real scanned people in the streets, and the hero dressed in cloth
// shells cut from his own body mesh (no floating costume geometry).
const gltfLoader = new GLTFLoader();
const LIFE = { people: [], hero: null, ready: false, crowd: null };
const TAXI = { scene: null };
const CROWD = { low: 12, medium: 22, high: 30 };
// ---------------------------------------------------------------------------
// WALK — the scans are single fused meshes with no skeleton, so instead of
// cutting them into parts (which opens a gap at every joint) each vertex is
// rotated about analytic hip, knee and shoulder pivots in the vertex shader,
// with smooth blend weights, so the surface bends rather than tears. No extra
// draw calls, and the scanned geometry and texture are untouched.
const WALK_FUNCS = `
vec3 wkRotX(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }
vec3 wkRotY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
`;
const WALK_DECL = `
uniform float uPhase; uniform float uAmp; uniform float uIdle;
uniform float uHipY; uniform float uKneeY; uniform float uShY; uniform float uShX;
uniform float uSwing; uniform float uKnee; uniform float uArm; uniform float uLean; uniform float uFront;
`;
const WALK_BODY = `
  vec3 wo = position;
  float wph = uPhase + WPH;
  float wleg = wph + (wo.x > 0.0 ? 0.0 : 3.14159265);
  float wamp = uAmp;
  float wlegW = smoothstep(uHipY + 0.14, uHipY - 0.05, wo.y);
  float wkneeW = smoothstep(uKneeY + 0.10, uKneeY - 0.04, wo.y);
  float whipA = -sin(wleg) * uSwing * wlegW * wamp * uFront;
  vec3 whipP = vec3(0.0, uHipY, 0.0);
  transformed = wkRotX(transformed - whipP, whipA) + whipP;
  vec3 wkneeP = wkRotX(vec3(0.0, uKneeY, 0.0) - whipP, whipA) + whipP;
  float wkneeA = max(0.0, sin(wleg + 1.15)) * uKnee * wkneeW * wamp * uFront;
  transformed = wkRotX(transformed - wkneeP, wkneeA) + wkneeP;
  // the arm band needs a floor as well as a ceiling: without one the outer edge
  // of the feet and the shoe soles get dragged along with the hands
  float warmW = smoothstep(uShX - 0.01, uShX + 0.075, abs(wo.x))
              * smoothstep(uShY + 0.10, uShY - 0.03, wo.y)
              * smoothstep(uHipY - 0.34, uHipY - 0.16, wo.y);
  float warmA = sin(wleg) * uArm * warmW * wamp * uFront;
  vec3 wshP = vec3(wo.x < 0.0 ? -uShX : uShX, uShY, 0.0);
  transformed = wkRotX(transformed - wshP, warmA) + wshP;
  float wupW = smoothstep(uHipY - 0.05, uShY + 0.15, wo.y);
  transformed = wkRotY(transformed, sin(wph) * 0.05 * wupW * wamp);
  transformed = wkRotX(transformed - whipP, uLean * wupW * wamp * uFront) + whipP;
  float widle = 1.0 - clamp(wamp, 0.0, 1.0);
  transformed = wkRotY(transformed, sin(uIdle * 0.7) * 0.03 * wupW * widle);
  transformed.y += sin(uIdle * 1.5) * 0.005 * wupW * widle;
`;

function walkUniforms(m) {
  return {
    uPhase: { value: 0 }, uAmp: { value: 0 }, uIdle: { value: 0 },
    uHipY: { value: m.hipY }, uKneeY: { value: m.kneeY },
    uShY: { value: m.shY }, uShX: { value: m.shX },
    uSwing: { value: m.swing }, uKnee: { value: m.knee },
    uArm: { value: m.arm }, uLean: { value: m.lean },
    uFront: { value: m.front }
  };
}

// patch a material so its vertices follow the walk rig. Guarded, because the
// hero's body and his cloth pieces share materials.
function walkify(mat, U, instanced) {
  if (!mat || mat.userData.walkU) return mat;
  mat.userData.walkU = U;
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, U);
    shader.vertexShader = WALK_FUNCS + WALK_DECL +
      (instanced ? 'attribute float aPhaseOff;\n#define WPH aPhaseOff\n' : '#define WPH 0.0\n') +
      shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + WALK_BODY);
  };
  mat.customProgramCacheKey = () => (instanced ? 'walk-inst' : 'walk-obj');
  mat.needsUpdate = true;
  return mat;
}

// the shadow pass needs the same deformation or the shadow keeps the standing pose
function walkDepth(U, instanced) {
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  return walkify(d, U, instanced);
}


function glb(url) {
  return new Promise(res => gltfLoader.load(url, g => res(g), undefined, () => res(null)));
}

// A model is one mesh with one material, so it can be baked flat and instanced.
function bakeGLB(gltf) {
  if (!gltf || !gltf.scene) return null;
  gltf.scene.updateMatrixWorld(true);
  let mesh = null;
  gltf.scene.traverse(o => { if (o.isMesh && !mesh) mesh = o; });
  if (!mesh) return null;
  const geo = mesh.geometry.clone();
  geo.applyMatrix4(mesh.matrixWorld);
  // the scans ship without vertex normals; without them every surface renders unlit
  if (!geo.attributes.normal) geo.computeVertexNormals();
  geo.computeBoundingBox();
  const mat = mesh.material;
  if (mat && mat.isMeshStandardMaterial) { mat.metalness = 0; mat.roughness = 0.88; mat.side = THREE.FrontSide; }
  // frontSign was never actually called, so every model kept the -1 default and
  // everyone faced away from the way they were walking
  return { geo, mat, front: frontSign(geo), yMin: geo.boundingBox.min.y, tall: geo.boundingBox.max.y - geo.boundingBox.min.y };
}

// glTF forward is -Z, but toes stick out on the front side, so measure it.
// Which way does this scan face? The old test compared the furthest sole vertex
// on each side, which the scans' splayed feet defeat: it picked the heel of one
// foot against the toe of the other and got the answer backwards on the hero and
// inconsistently across the six people, so everyone walked away from their own
// nose. The feet always extend forward of the ankle, so compare the centroid of
// the soles with the centroid of the ankles. All seven models agree.
function frontSign(geo) {
  const p = geo.attributes.position;
  if (!geo.boundingBox) geo.computeBoundingBox();
  const lo = geo.boundingBox.min.y;
  let fz = 0, fn = 0, az = 0, an = 0;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), z = p.getZ(i);
    if (y < lo + 0.06) { fz += z; fn++; }
    else if (y > lo + 0.13 && y < lo + 0.21) { az += z; an++; }
  }
  if (!fn || !an) return 1;
  return fz / fn > az / an ? 1 : -1;
}

function loadLife() {
  const urls = [1, 2, 3, 4, 5, 6].map(i => `assets/people/person-0${i}.glb`);
  Promise.all([...urls.map(glb), glb('assets/hero/hero-body.glb'), glb('assets/vehicles/taxi.glb')]).then(all => {
    const people = all.slice(0, 6).filter(Boolean).map(bakeGLB).filter(Boolean);
    const hero = all[6] ? bakeGLB(all[6]) : null;
    const taxi = all[7];
    if (taxi && taxi.scene) {
      TAXI.scene = taxi.scene;
      TAXI.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
      const box = new THREE.Box3().setFromObject(TAXI.scene);
      TAXI.yOff = -box.min.y + 0.02;
    }
    LIFE.people = people;
    LIFE.hero = hero;
    LIFE.ready = people.length > 0;
    if (cityGroup) refreshCrowd();
    if (cityGroup) refreshTraffic();
    if (player && hero) attachHero(player);
  }).catch(() => {});
}

// Where people stand: pavements near intersections, in little groups, never in
// the road and never on top of the player.
function crowdSpots() {
  const r = rnd(4242);
  const want = CROWD[quality] || CROWD.medium;
  const spots = [];
  let guard = 0;
  while (spots.length < want && guard++ < 600) {
    const onX = r() < 0.5;
    const along = (Math.round((r() - 0.5) * 8) * CELL) + (r() - 0.5) * 18;
    const side = r() < 0.5 ? -1 : 1;
    const off = side * (ROADW / 2 + 1.9 + r() * 1.7);
    const group = 1 + Math.floor(r() * 3);
    for (let k = 0; k < group && spots.length < want; k++) {
      const x = onX ? along + (r() - 0.5) * 2.2 : off + (r() - 0.5) * 1.4;
      const z = onX ? off + (r() - 0.5) * 1.4 : along + (r() - 0.5) * 2.2;
      if (Math.hypot(x - 3.5, z - 15) < 3.4) continue;
      if (streetThings.some(t => Math.hypot(t.x - x, t.z - z) < 1.2)) continue;
      if (distToLine(x) < ROADW / 2 + 1.2 || distToLine(z) < ROADW / 2 + 1.2) continue;
      const face = onX ? (side > 0 ? Math.PI : 0) : (side > 0 ? -Math.PI / 2 : Math.PI / 2);
      spots.push({ x, z, ry: face + (r() - 0.5) * 1.1, m: Math.floor(r() * 6), s: 0.93 + r() * 0.14 });
    }
  }
  return spots;
}

function buildCrowd() {
  const g = new THREE.Group();
  const q = QUALITY[quality] || QUALITY.medium;
  crowdWalkers = []; crowdMeshes = []; crowdUs = [];
  if (!LIFE.ready) {
    // placeholder figures until the scans finish loading
    const r = rnd(77);
    for (let i = 0; i < 8; i++) {
      const p = pedestrian(900 + i * 17);
      const onX = r() < 0.5;
      const along = (r() - 0.5) * GRID * CELL * 1.5;
      const off = (r() < 0.5 ? -1 : 1) * (ROADW / 2 + 2.6);
      if (onX) { p.position.set(along, 0.12, off); p.rotation.y = Math.PI / 2; }
      else { p.position.set(off, 0.12, along); p.rotation.y = 0; }
      g.add(p);
    }
    return g;
  }
  placeTaxis(g);
  const spots = crowdSpots();
  const byModel = LIFE.people.map(() => []);
  spots.forEach(s => byModel[s.m % LIFE.people.length].push(s));
  const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const cadence = CROWD_SPEED / (4 * 0.85 * Math.sin(CROWD_SWING));   // cycles per second
  LIFE.people.forEach((model, i) => {
    const list = byModel[i];
    if (!list.length) return;
    const h = model.tall || 1.75, y0 = model.yMin || 0;
    const U = walkUniforms({
      hipY: y0 + h * 0.56, kneeY: y0 + h * 0.30, shY: y0 + h * 0.83, shX: h * 0.115,
      swing: CROWD_SWING, knee: 0.9, arm: 0.42, lean: 0.02,
      front: model.front === -1 ? -1 : 1
    });
    crowdUs.push(U);
    // a private copy of the geometry, because the per-instance phase lives on it
    const geo = model.geo.clone();
    const offs = new Float32Array(list.length);
    list.forEach((s, k) => { offs[k] = rnd(i * 31 + k * 7 + 3)() * Math.PI * 2; });
    geo.setAttribute('aPhaseOff', new THREE.InstancedBufferAttribute(offs, 1));
    const mat = walkify(model.mat.clone(), U, true);
    const inst = new THREE.InstancedMesh(geo, mat, list.length);
    inst.castShadow = !!q.shadows;
    inst.receiveShadow = false;
    inst.frustumCulled = false;
    if (q.shadows) inst.customDepthMaterial = walkDepth(U, true);
    const flip = model.front === -1 ? Math.PI : 0;
    const r = rnd(900 + i * 13);
    list.forEach((s, k) => {
      // people walk the pavement, parallel to the nearest road, on the block they
      // were already standing on. The segment never crosses a road.
      const axis = Math.abs(s.x - Math.round(s.x / CELL) * CELL) > Math.abs(s.z - Math.round(s.z / CELL) * CELL) ? 'x' : 'z';
      const base = axis === 'x' ? s.x : s.z;
      const perp = axis === 'x' ? s.z : s.x;
      const k0 = Math.floor(base / CELL);
      const lo = Math.max(base - 11, k0 * CELL + ROADW / 2 + 1.4);
      const hi = Math.min(base + 11, (k0 + 1) * CELL - ROADW / 2 - 1.4);
      const w = {
        inst, i: k, axis, perp, base, s: s.s, flip, y0: y0 + 0.11,
        speed: CROWD_SPEED, dir: r() < 0.5 ? -1 : 1,
        tMin: Math.min(lo - base, -1.2), tMax: Math.max(hi - base, 1.2),
        t: (lo - base) + r() * Math.max(1, hi - lo)
      };
      // do not walk through a tree, a lamp post or a parked car
      for (const th of streetThings) {
        const pth = axis === 'x' ? th.z : th.x;
        const ath = axis === 'x' ? th.x : th.z;
        if (Math.abs(pth - perp) > 1.0) continue;
        const at = ath - base;
        if (at > w.tMin && at < w.tMax) {
          if (at > 0) w.tMax = Math.max(w.tMin + 1.0, at - 1.0);
          else w.tMin = Math.min(w.tMax - 1.0, at + 1.0);
        }
      }
      w.t = Math.max(w.tMin, Math.min(w.tMax, w.t));
      w.ry = w.ryT = (axis === 'x' ? (w.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (w.dir > 0 ? 0 : Math.PI));
      crowdWalkers.push(w);
      v.set(axis === 'x' ? base + w.t : perp, y0 + 0.11, axis === 'x' ? perp : base + w.t);
      qt.setFromAxisAngle(up, w.ry + flip);
      sc.setScalar(s.s);
      m4.compose(v, qt, sc);
      inst.setMatrixAt(k, m4);
    });
    inst.instanceMatrix.needsUpdate = true;
    crowdMeshes.push(inst);
    g.add(inst);
  });
  return g;
}

// The taxi is the hero vehicle tier: 16.6k triangles and ten materials, so it
// parks at the kerb on medium and above and never runs on low.
function placeTaxis(g) {
  if (!TAXI.scene || quality === 'low') return;
  const spots = [[18, 6.05, Math.PI / 2], [-6.05, 22, 0]];
  spots.forEach(([x, z, ry]) => {
    const c = TAXI.scene.clone(true);
    c.position.set(x, TAXI.yOff || 0, z);
    c.rotation.y = ry;
    g.add(c);
  });
}

function refreshCrowd() {
  if (LIFE.crowd && LIFE.crowd.parent) LIFE.crowd.parent.remove(LIFE.crowd);
  LIFE.crowd = buildCrowd();
  if (cityGroup && LIFE.crowd) cityGroup.add(LIFE.crowd);
}

// The hero: his body mesh kept as skin, with cloth shells cut from the same
// triangles and pushed out along their normals, so nothing floats or clips.
function buildHero(model) {
  const src = model.geo;
  const pos = src.attributes.position, nor = src.attributes.normal, uvs = src.attributes.uv;
  const idx = src.index;
  const tri = idx ? idx.count / 3 : pos.count / 3;
  const at = j => (idx ? idx.getX(j) : j);

  // private copies: `standard()` memoises by colour, so a shared material would
  // drag the walk shader onto whatever else happens to use the same colour
  const priv = m => m.clone();
  const jacketMat = priv(standard(0x343a44, { roughness: 0.72, metalness: 0.08 }));
  const teeMat = priv(standard(0x3a3f47, { roughness: 0.95 }));     // dark shirt at the throat, never white
  const trimMat = priv(standard(0x687385, { roughness: 0.7 }));      // hem, yoke and arm seams
  const jeanMat = priv(standard(0x1f2530, { roughness: 0.92 }));
  const shoeMat = priv(standard(0x141519, { roughness: 0.55, metalness: 0.1 }));
  const soleMat = priv(standard(0xdcd8ce, { roughness: 0.85 }));
  const goldMat = priv(standard(P.trim, { metalness: 0.75, roughness: 0.3, emissive: 0x3a2f0c }));
  const hairMat = priv(standard(0x161310, { roughness: 0.92 }));

  // ONE surface only: the body's own triangles, regrouped by material. Nothing is
  // duplicated, so cloth can never fight the skin. The clothing silhouette comes
  // from a handful of pieces that sit in clear air (collar, cuffs, belt, soles).
  const kindAt = (y, ax, ny, z) => {
    if (y < 0.105) return 'shoes';
    if (y < 1.42) {
      if (ax > 0.20 && y < 0.90) return 'skin';              // hands hanging at the hips
      if (ax > 0.215) {                                        // sleeves
        if (ax > 0.285 && y > 0.98 && y < 1.48) return 'trim';  // seam down the outside of the arm
        return 'jacket';
      }
      if (y < 0.99) return 'jeans';
      if (y > 0.96 && y < 1.02) return 'trim';                 // hem line at the hip, all the way round
      if (y > 1.39 && y < 1.43) return 'trim';                 // yoke across the shoulders
      if (ax < 0.016 && z < -0.09 && y > 1.02) return 'gold';  // zip line down the front
      if (ax < 0.014 && z > 0.04 && y > 1.02) return 'trim';   // centre seam down the back
      return 'jacket';
    }
    if (y < 1.60) return ax < 0.075 ? 'tee' : 'jacket';       // narrow dark shirt at the throat
    if (y > 1.735 && (ny > 0.2 || z > 0.005)) return 'hair';
    return 'skin';
  };
  const order = { skin: [], jacket: [], trim: [], gold: [], tee: [], jeans: [], shoes: [], hair: [] };
  for (let t = 0; t < tri; t++) {
    const a = at(t * 3), b = at(t * 3 + 1), c = at(t * 3 + 2);
    const cx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
    const cy = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3;
    const cz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
    const ny = (nor.getY(a) + nor.getY(b) + nor.getY(c)) / 3;
    order[kindAt(cy, Math.abs(cx), ny, cz)].push(a, b, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', pos);
  geo.setAttribute('normal', nor);
  if (uvs) geo.setAttribute('uv', uvs);
  const indices = [];
  const mats = [];
  const matOf = name => (name === 'skin' ? model.mat : name === 'jacket' ? jacketMat : name === 'trim' ? trimMat : name === 'gold' ? goldMat : name === 'tee' ? teeMat : name === 'jeans' ? jeanMat : name === 'shoes' ? shoeMat : hairMat);
  for (const name of Object.keys(order)) {
    const tris = order[name];
    if (!tris.length) continue;
    const start = indices.length;
    for (const v of tris) indices.push(v);
    mats.push(matOf(name));
    geo.addGroup(start, tris.length, mats.length - 1);
  }
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  const body = new THREE.Mesh(geo, mats);
  body.castShadow = true;
  const g = new THREE.Group();
  g.add(body);

  // pieces that sit in clear air, measured off the mesh itself
  let footL = [9, -9], footR = [9, -9], fzL = [9, -9], fzR = [9, -9];
  let hx = 0, hz = 0, hipY = 1, nk = 0, neckY = 1.57;
  let wrL = null, wrR = null, neckN = 0;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (y < 0.075) {
      // each foot is measured on its own: the scan is posed with one foot
      // forward, so one shared z span puts each sole half a step off its shoe
      if (x < 0) {
        footL[0] = Math.min(footL[0], x); footL[1] = Math.max(footL[1], x);
        fzL[0] = Math.min(fzL[0], z); fzL[1] = Math.max(fzL[1], z);
      } else {
        footR[0] = Math.min(footR[0], x); footR[1] = Math.max(footR[1], x);
        fzR[0] = Math.min(fzR[0], z); fzR[1] = Math.max(fzR[1], z);
      }
    }
    if (y > 0.96 && y < 1.03) { hx = Math.max(hx, Math.abs(x)); hz = Math.max(hz, Math.abs(z)); hipY = y; }
    if (y > 1.585 && y < 1.635) { nk += Math.abs(x); neckN++; neckY = y; }
    if (y > 0.84 && y < 0.92 && Math.abs(x) > 0.20) {
      const side = x < 0 ? 'L' : 'R';
      const rec = side === 'L' ? wrL : wrR;
      if (!rec) { if (side === 'L') wrL = { x, y, z, n: 1 }; else wrR = { x, y, z, n: 1 }; }
      else { rec.x += x; rec.y += y; rec.z += z; rec.n++; }
    }
  }
  [[footL, fzL], [footR, fzR]].forEach(([span, fz]) => {
    const w = Math.max(0.09, span[1] - span[0] + 0.04);
    const l = Math.max(0.2, fz[1] - fz[0] + 0.05);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(w, 0.035, l), soleMat);
    sole.position.set((span[0] + span[1]) / 2, 0.018, (fz[0] + fz[1]) / 2);
    sole.castShadow = true;
    g.add(sole);
  });


  const front = model.front === -1 ? -1 : 1;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.032, 0.014), goldMat);
  buckle.position.set(0, hipY, front * (hz + 0.03));
  g.add(buckle);

  const neckR = neckN ? nk / neckN : 0.07;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(neckR + 0.012, 0.011, 6, 20), jacketMat);
  collar.rotation.x = Math.PI / 2;
  collar.scale.set(1, 0.75, 1);
  collar.position.y = neckY;
  g.add(collar);
  const collarEdge = new THREE.Mesh(new THREE.TorusGeometry(neckR + 0.013, 0.004, 5, 20), trimMat);
  collarEdge.rotation.x = Math.PI / 2;
  collarEdge.scale.set(1, 0.75, 1);
  collarEdge.position.y = neckY + 0.013;
  g.add(collarEdge);

  [wrL, wrR].forEach(w => {
    if (!w) return;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.05, 10), jacketMat);
    cuff.position.set(w.x / w.n, w.y / w.n, w.z / w.n);
    g.add(cuff);
  });

  const zip = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.4, 0.01), goldMat);
  zip.position.set(0, 1.2, front * (hz + 0.02));
  g.add(zip);
  const tag = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.018, 0.01), goldMat);
  tag.position.set(0.08, 1.3, front * (hz + 0.018));
  g.add(tag);

  // the walk rig works on body-space positions, so every loose piece bakes its
  // own transform into its geometry and shares the body's uniform set
  HERO_U = walkUniforms({
    hipY, kneeY: hipY * 0.50, shY: 1.44, shX: 0.185,
    swing: 0.78, knee: 1.0, arm: 0.62, lean: 0.10, front
  });
  const bodyMats = Array.isArray(body.material) ? body.material : [body.material];
  bodyMats.forEach(m => walkify(m, HERO_U, false));
  body.customDepthMaterial = walkDepth(HERO_U, false);
  g.children.forEach(c => {
    if (c === body || !c.geometry) return;
    c.updateMatrix();
    c.geometry = c.geometry.clone().applyMatrix4(c.matrix);
    c.position.set(0, 0, 0);
    c.rotation.set(0, 0, 0);
    c.scale.set(1, 1, 1);
    if (c.material) walkify(c.material, HERO_U, false);
  });

  g.position.y = -0.09;
  return g;
}

function attachHero(group) {
  if (!group || !LIFE.hero || group.userData.hero) return;
  const built = buildHero(LIFE.hero);
  if (!built) return;
  group.userData.hero = built;
  group.children.forEach(c => { c.visible = false; });
  // the player group points its own -Z along the direction of travel, so a scan
  // whose face is +Z has to be turned round or he runs the city backwards
  built.rotation.y = LIFE.hero.front === 1 ? Math.PI : 0;
  group.add(built);
}


// ---------------------------------------------------------------------------
// TRAFFIC — cars run a loop of junctions on their own side of the road. No
// pathfinding graph and no physics: a car holds a lane offset, turns at a
// waypoint, and slows or stops for whatever is in front of it.
const LANE = 3.1;
const CIRCUITS = [
  [[30, 0], [30, -30], [0, -30], [0, 0]],
  [[0, 0], [0, 30], [30, 30], [30, 0]],
  [[-30, 0], [0, 0], [0, 30], [-30, 30]],
  [[0, 0], [-30, 0], [-30, -30], [0, -30]]
];

function aimSegment(m) {
  const n = m.circuit.length;
  const a = m.circuit[(m.seg - 1 + n) % n];
  const b = m.circuit[m.seg];
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const len = Math.hypot(dx, dz) || 1;
  const ux = dx / len, uz = dz / len;
  const rx = -uz, rz = ux;                     // right-hand side of travel
  m.target.set(b[0] + rx * LANE, 0, b[1] + rz * LANE);
  m.dirx = ux; m.dirz = uz;
  return { a, b, ux, uz, rx, rz, len };
}

function buildTraffic() {
  const q = QUALITY[quality] || QUALITY.medium;
  const g = new THREE.Group();
  movers = [];
  const r = rnd(5150);
  const count = Math.max(2, q.movers);
  const withTaxi = quality !== 'low' && !!TAXI.scene;
  for (let i = 0; i < count; i++) {
    let mesh;
    if (withTaxi && i === 0) {
      mesh = TAXI.scene.clone(true);
      mesh.position.y = TAXI.yOff || 0;
      mesh.traverse(o => { if (o.isMesh) o.castShadow = !!q.shadows; });
    } else {
      mesh = car(P.car[Math.floor(r() * P.car.length)], q.cheapCar);
    }
    const circuit = CIRCUITS[i % CIRCUITS.length];
    const m = {
      mesh, circuit, seg: 1, heading: 0, speed: 0,
      max: 7 + r() * 4, target: new THREE.Vector3(), dirx: 0, dirz: 0
    };
    const s = aimSegment(m);
    // spread cars out along the first leg so they do not start on top of each other
    const along = (i * 7 + r() * 3) % s.len;
    mesh.position.set(s.a[0] + s.rx * LANE + s.ux * along, mesh.position.y, s.a[1] + s.rz * LANE + s.uz * along);
    m.heading = Math.atan2(-s.ux, -s.uz);
    mesh.rotation.y = m.heading;
    const patch = contactPatch(2.1, 4.1);
    patch.position.y = 0.02 - (mesh.position.y || 0);
    mesh.add(patch);
    g.add(mesh);
    movers.push(m);
  }
  return g;
}

function refreshTraffic() {
  if (trafficGroup && trafficGroup.parent) trafficGroup.parent.remove(trafficGroup);
  trafficGroup = buildTraffic();
  if (cityGroup && trafficGroup) cityGroup.add(trafficGroup);
}

// Something in the lane ahead: another car, the player's car, or the player on
// foot. Returning true means stop, not collide.
function trafficBlocked(m) {
  const px = m.mesh.position.x, pz = m.mesh.position.z;
  const look = 7.5 + m.speed * 0.55;
  const check = (x, z) => {
    const dx = x - px, dz = z - pz;
    const d = Math.hypot(dx, dz);
    if (d > look || d < 0.01) return false;
    return (dx / d) * m.dirx + (dz / d) * m.dirz > 0.55;
  };
  for (const o of movers) if (o !== m && check(o.mesh.position.x, o.mesh.position.z)) return true;
  if (playerCar && check(playerCar.position.x, playerCar.position.z)) return true;
  if (player && check(player.position.x, player.position.z)) return true;
  return false;
}

function driveTraffic(dt) {
  for (const m of movers) {
    let dx = m.target.x - m.mesh.position.x, dz = m.target.z - m.mesh.position.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    dx /= dist; dz /= dist;
    const want = Math.atan2(-dx, -dz);
    let diff = want - m.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const turn = 2.6 * dt;
    m.heading += Math.max(-turn, Math.min(turn, diff));
    let target = m.max;
    if (Math.abs(diff) > 0.45) target = Math.min(target, 4.2);   // ease into the corner
    if (trafficBlocked(m)) target = 0;
    m.speed += Math.max(-10 * dt, Math.min(6 * dt, target - m.speed));
    if (m.speed < 0) m.speed = 0;
    m.mesh.position.x += dx * m.speed * dt;
    m.mesh.position.z += dz * m.speed * dt;
    m.mesh.rotation.y = m.heading;
    if (dist < 1.1) {
      m.seg = (m.seg + 1) % m.circuit.length;
      aimSegment(m);
    }
  }
}

function makePlayer() {
  const g = new THREE.Group();
  const suit = standard(P.suit, { roughness: 0.62, metalness: 0.22 });
  const skin = standard(P.skin, { roughness: 0.95, metalness: 0 });
  const shoe = standard(P.shoe, { roughness: 0.7 });

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.55, 4, 10), suit);
  torso.position.y = 1.2; torso.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 10), skin);
  head.position.y = 1.72;
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.215, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), standard(0x151515));
  hair.position.y = 1.74;
  const tie = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.34, 0.04), standard(P.trim, { metalness: 0.6, roughness: 0.4, emissive: 0x3a2f0c }));
  tie.position.set(0, 1.3, 0.29);

  const armGeo = new THREE.CapsuleGeometry(0.075, 0.42, 3, 8);
  const legGeo = new THREE.CapsuleGeometry(0.095, 0.5, 3, 8);
  const armL = new THREE.Mesh(armGeo, suit); armL.position.set(-0.34, 1.25, 0);
  const armR = new THREE.Mesh(armGeo, suit); armR.position.set(0.34, 1.25, 0);
  const legL = new THREE.Mesh(legGeo, suit); legL.position.set(-0.13, 0.62, 0);
  const legR = new THREE.Mesh(legGeo, suit); legR.position.set(0.13, 0.62, 0);
  const shoeL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.3), shoe); shoeL.position.set(0, -0.31, 0.05);
  const shoeR = shoeL.clone(); shoeR.position.set(0, -0.31, 0.05);
  legL.add(shoeL); legR.add(shoeR);
  [armL, armR, legL, legR].forEach(m => { m.castShadow = true; });

  g.add(torso, head, hair, tie, armL, armR, legL, legR);
  limbs = { armL, armR, legL, legR };
  return g;
}

function walk(t, moving) {
  const hero = player && player.userData.hero;
  if (hero && HERO_U && poseLock) {
    HERO_U.uPhase.value = poseLock[0]; HERO_U.uAmp.value = poseLock[1]; HERO_U.uIdle.value = clock ? clock.elapsedTime : 0;
    return;
  }
  if (hero && HERO_U) {
    // phase comes from distance travelled, not from the clock: the feet then
    // move at the speed of the ground and nothing skates
    const cad = ART.player.speed / HERO_STRIDE;
    if (moving) heroPhase += t * Math.PI * 2 * cad;
    else {
      // settle the legs together instead of freezing mid-stride
      const rest = Math.round(heroPhase / Math.PI) * Math.PI;
      heroPhase += (rest - heroPhase) * Math.min(1, t * 6);
    }
    heroAmp += ((moving ? 1 : 0) - heroAmp) * Math.min(1, t * 12);
    HERO_U.uPhase.value = heroPhase;
    HERO_U.uAmp.value = heroAmp;
    HERO_U.uIdle.value = clock ? clock.elapsedTime : 0;
    hero.position.y = -0.09 + heroAmp * 0.024 * (0.5 - 0.5 * Math.cos(heroPhase * 2));
  }
  if (!limbs) return;
  walkPhase = moving ? walkPhase + t * 9 : 0;
  const swing = moving ? Math.sin(walkPhase) * 0.62 : 0;
  const swing2 = moving ? Math.sin(walkPhase + Math.PI) * 0.62 : 0;
  limbs.legL.rotation.x = swing;
  limbs.legR.rotation.x = swing2;
  limbs.armL.rotation.x = swing2 * 0.8;
  limbs.armR.rotation.x = swing * 0.8;
}

// ---------------------------------------------------------------- the city
function blockSlab(x, z, size) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(size, 0.35, size), standard(P.pavement, { roughness: 0.95, metalness: 0 }));
  m.position.set(x, 0.17, z);
  m.receiveShadow = true;
  return m;
}

const texCache = new Map();
function facadeTex(wallColor, pattern) {
  const pat = pattern || 0;
  const k = `${wallColor}|${tod}|${pat}`;
  if (texCache.has(k)) return texCache.get(k);
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const x = c.getContext('2d');
  const hex = n => '#' + n.toString(16).padStart(6, '0');
  x.fillStyle = hex(wallColor); x.fillRect(0, 0, 64, 64);
  // two windows per tile, with a sill shadow under each
  const win = tod === 'day' ? hex(P.window) : hex(P.windowLit);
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
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 2;
  texCache.set(k, t);
  return t;
}

function shellMesh(w, h, d, wallColor, pattern, rough) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const ru = Math.max(1, w / 4.4), rv = Math.max(1, h / 4.4);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ru, uv.getY(i) * rv);
  const m = new THREE.Mesh(geo, standard(wallColor, { map: facadeTex(wallColor, pattern), roughness: rough || 0.9, metalness: 0.05 }));
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

function tower(x, z, w, d, h, seed, wallColor, withShops) {
  const r = rnd(seed);
  const g = new THREE.Group();
  const pat = Math.floor(r() * 3);
  const shade = 0.9 + r() * 0.2;
  const rough = 0.78 + r() * 0.2;
  wallColor = tint(wallColor, shade);
  const shell = shellMesh(w, h, d, wallColor, pat, rough);
  shell.position.y = h / 2 + 0.35;
  g.add(shell);
  const qd = QUALITY[quality] || QUALITY.medium;

  // silhouette variety: a setback top, a rooftop plant room, or an antenna
  const kind = r();
  if (kind < 0.42 && h > 10) {
    const cw = w * (0.5 + r() * 0.25), cd = d * (0.5 + r() * 0.25), ch = 1.6 + r() * 3.4;
    const cap = shellMesh(cw, ch, cd, wallColor);
    cap.position.set(0, h + 0.35 + ch / 2, 0);
    g.add(cap);
  } else if (kind < 0.62) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(w * 0.34, 1.1, d * 0.34), standard(P.trim, { metalness: 0.4, roughness: 0.6 }));
    box.position.set(w * 0.18, h + 0.9, -d * 0.15);
    g.add(box);
  } else if (h > 20) {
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
  }

  // window bands: alternating dark strips, lit ones on the sunny side
  const q = QUALITY[quality] || QUALITY.medium;
  const floors = Math.min(q.bands, Math.max(2, Math.floor(h / 3.2)));
  for (let i = 1; i < floors; i++) {
    if (r() > 0.6) continue;
    const band = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 0.22, d * 0.88),
      standard(P.window, { metalness: 0.25, roughness: 0.5 }));
    band.position.y = 0.35 + i * (h / floors);
    g.add(band);
  }
  if (withShops) {
    // shop front: lit ground floor and an awning
    const shop = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 1.5, 0.2),
      standard(P.window, { emissive: P.windowLit, emissiveIntensity: 0.45 }));
    shop.position.set(0, 1.15, d / 2 + 0.06);
    g.add(shop);
    const awning = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.12, 0.9),
      standard(P.trim, { metalness: 0.4, roughness: 0.5 }));
    awning.position.set(0, 2.1, d / 2 + 0.45);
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
  }
  g.position.set(x, 0, z);
  obstacles.push({ x, z, w: w / 2 + 0.7, d: d / 2 + 0.7 });
  return g;
}

function car(color, cheap) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.5, 3.6), standard(color, { metalness: 0.5, roughness: 0.4 }));
  body.position.y = 0.55; body.castShadow = true;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.45, 1.8), standard(0x22262c, { metalness: 0.4, roughness: 0.3 }));
  cabin.position.set(0, 0.98, -0.1);
  if (cheap) {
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
  g.add(body, cabin);
  return g;
}

function lamp(x, z) {
  const g = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.6, 6), standard(P.lampPost, { metalness: 0.5, roughness: 0.5 }));
  post.position.y = 2.3;
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), standard(P.lampBulb, { emissive: P.lampBulb, emissiveIntensity: 1.1 }));
  bulb.position.y = 4.6;
  g.add(post, bulb);
  g.position.set(x, 0.35, z);
  return g;
}

const SIGN_COLORS = [0xd94f4f, 0x3f6fbf, 0x2f9e6a, 0xe0a33c, 0x8a4fbf, 0xe0742c, 0x2f8fa8];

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

function crossing(cx, cz, roadAlongX) {
  const g = new THREE.Group();
  const mat = standard(0xf4f4f0, { roughness: 0.9 });
  for (let i = 0; i < 4; i++) {
    const off = -3 + i * 2;
    const m = new THREE.Mesh(new THREE.BoxGeometry(roadAlongX ? 6.6 : 0.9, 0.05, roadAlongX ? 0.9 : 6.6), mat);
    m.position.set(roadAlongX ? cx : cx + off, 0.13, roadAlongX ? cz + off : cz);
    g.add(m);
  }
  return g;
}

function pedestrian(seed) {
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
}

function ownedBuilding(k, i) {
  const seed = 1000 + Number(k.id) * 37;
  const r = rnd(seed);
  const w = 8 + r() * 3, d = 8 + r() * 3;
  const h = 9 + Number(k.level) * 2.8;
  const angle = (i / Math.max(1, owned.length)) * Math.PI * 2 + 0.45;
  const rad = 30 + r() * 10;
  const x = Math.round((Math.cos(angle) * rad) / CELL) * CELL;
  const z = Math.round((Math.sin(angle) * rad) / CELL) * CELL;
  const g = new THREE.Group();
  const b = tower(x, z, w, d, h, seed, P.ownedWall, true);
  g.add(b);
  const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 1.05, 0.4, d * 1.05), standard(P.trim, { metalness: 0.7, roughness: 0.35, emissive: 0x3a2f0c }));
  crown.position.set(x, h + 0.35, z);
  g.add(crown);
  const flag = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8),
    standard(Number(k.last_profit) < 0 ? 0xd12b2b : P.trim, { emissive: Number(k.last_profit) < 0 ? 0x400808 : 0x3a2f0c }));
  flag.position.set(x, h + 1.15, z);
  g.add(flag);
  const perHour = Math.round(Number(k.last_profit) || 0);
  const lab = label(k.name, `${perHour.toLocaleString('ar-EG')} ج.م/ساعة`, perHour < 0 ? '#b3261e' : '#1d7a3a');
  lab.position.set(x, h + 3.4, z);
  g.add(lab);
  return { group: g, id: Number(k.id), x, z, h };
}

function buildCity(companies, propsIn) {
  const q = QUALITY[quality] || QUALITY.medium;
  const g = new THREE.Group();
  const r = rnd(20261213);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(560, 560), standard(P.pavement, { roughness: 1, metalness: 0 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  g.add(ground);

  // streets: one strip per grid line, laid slightly above the pavement
  const roadMat = standard(P.road, { roughness: 1, metalness: 0 });
  for (let k = -GRID; k <= GRID; k++) {
    const along = k * CELL;
    const a = new THREE.Mesh(new THREE.BoxGeometry(GRID * CELL * 2 + CELL, 0.12, ROADW), roadMat);
    a.position.set(0, 0.06, along); a.receiveShadow = true; g.add(a);
    const b = new THREE.Mesh(new THREE.BoxGeometry(ROADW, 0.12, GRID * CELL * 2 + CELL), roadMat);
    b.position.set(along, 0.06, 0); b.receiveShadow = true; g.add(b);
  }

  // kerbs along the roads near the middle of town: the car feels them
  const kerbMat = standard(P.kerb, { roughness: 0.95, metalness: 0 });
  const kerbRange = quality === 'low' ? 1 : 2;
  for (let k = -kerbRange; k <= kerbRange; k++) {
    const along = k * CELL;
    const len = GRID * CELL * 2 + CELL;
    [-1, 1].forEach(side => {
      const a = new THREE.Mesh(new THREE.BoxGeometry(len, 0.26, 0.42), kerbMat);
      a.position.set(0, 0.13, along + side * (ROADW / 2 + 0.21)); g.add(a);
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, len), kerbMat);
      b.position.set(along + side * (ROADW / 2 + 0.21), 0.13, 0); g.add(b);
    });
  }

  // pavement shades so a long avenue is not one flat grey
  const paveMats = P.pavementShades.map(c => standard(c, { roughness: 1, metalness: 0 }));
  for (let gx = -1; gx <= 1; gx++) for (let gz = -1; gz <= 1; gz++) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(CELL - ROADW, 0.1, CELL - ROADW), paveMats[(Math.abs(gx) + Math.abs(gz) + (gz > 0 ? 1 : 0)) % paveMats.length]);
    slab.position.set(gx * CELL, 0.05, gz * CELL);
    slab.receiveShadow = true; g.add(slab);
  }

  // lane markings on the two main avenues
  const laneMat = standard(P.line, { emissive: P.line, emissiveIntensity: tod === 'night' ? 0.5 : 0.15 });
  for (let i = -GRID * CELL; i <= GRID * CELL; i += 6) {
    const a = new THREE.Mesh(new THREE.BoxGeometry(3, 0.05, 0.35), laneMat);
    a.position.set(i, 0.06, 0); g.add(a);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.05, 3), laneMat);
    b.position.set(0, 0.06, i); g.add(b);
  }

  // city blocks on a grid, with streets between them
  const cells = [];
  for (let gx = -GRID; gx <= GRID; gx++) for (let gz = -GRID; gz <= GRID; gz++) cells.push([gx, gz]);
  const center = cells.filter(([x, z]) => x === 0 && z === 0);
  const rest = cells.filter(([x, z]) => !(x === 0 && z === 0)).sort(() => r() - 0.5);
  const want = Math.min(q.blocks, rest.length);
  const chosen = rest.slice(0, want);

  const reserved = new Set(['1,1', '2,1', '1,2', '-1,1']);
  for (const [gx, gz] of chosen) {
    if (reserved.has(`${gx},${gz}`)) continue;
    const cx = gx * CELL, cz = gz * CELL;
    const towers = r() < 0.5 ? 2 : 1;
    for (let t = 0; t < towers; t++) {
      const w = 7 + r() * 6, d = 7 + r() * 6;
      const h = 6 + Math.pow(r(), 1.7) * 30;
      const ox = towers === 2 ? (t === 0 ? -5.5 : 5.5) : 0;
      const oz = towers === 2 ? (r() - 0.5) * 4 : 0;
      const shade = P.building[Math.floor(r() * P.building.length)];
      g.add(tower(cx + ox, cz + oz, w, d, h, Math.floor(r() * 99999), shade, r() < 0.5));
    }
  }

  // lamps along the avenues
  for (let i = 0; i < q.lamps; i++) {
    const t = (i / q.lamps) * 2 - 1;
    const along = t * GRID * CELL;
    g.add(lamp(along, i % 2 ? 9 : -9));
    g.add(lamp(i % 2 ? 9 : -9, along));
  }

  // street trees and furniture along the central avenues
  streetThings = [];
  const skip = (x, z) => Math.abs(x) < 16 && Math.abs(z) < 16;
  const blocked = (x, z, pad) => obstacles.some(o => Math.abs(x - o.x) < o.w + pad && Math.abs(z - o.z) < o.d + pad);
  for (let i = 0; i < q.trees; i++) {
    const along = ((i / Math.max(1, q.trees)) * 2 - 1) * GRID * CELL * 0.92;
    const side = i % 2 ? 1 : -1;
    const x = along, z = side * (ROADW / 2 + 4.6);
    if (skip(x, z) || blocked(x, z, 0.9)) continue;
    g.add(streetTree(x, z, 300 + i * 17));
    streetThings.push({ x, z });
    const x2 = side * (ROADW / 2 + 4.6), z2 = along + 7;
    if (!skip(x2, z2) && !blocked(x2, z2, 0.9)) { g.add(streetTree(x2, z2, 900 + i * 23)); streetThings.push({ x: x2, z: z2 }); }
  }
  const PROP_KINDS = ['bench', 'bin', 'hydrant', 'planter'];
  for (let i = 0; i < q.props; i++) {
    const along = ((i / Math.max(1, q.props)) * 2 - 1) * GRID * CELL * 0.9 + 6;
    const side = i % 2 ? 1 : -1;
    const x = along, z = side * (ROADW / 2 + 2.9);
    if (skip(x, z) || blocked(x, z, 0.7)) continue;
    g.add(streetProp(PROP_KINDS[i % PROP_KINDS.length], x, z, side));
    streetThings.push({ x, z });
    const x2 = side * (ROADW / 2 + 2.9), z2 = along + 11;
    if (!skip(x2, z2) && !blocked(x2, z2, 0.7)) { g.add(streetProp(PROP_KINDS[(i + 2) % PROP_KINDS.length], x2, z2, side)); streetThings.push({ x: x2, z: z2 }); }
  }

  // traffic lights and crossings at the junctions nearest the middle
  for (let k = 1; k <= q.lights; k++) {
    const ax = k * CELL;
    g.add(trafficLight(ax + ROADW / 2 + 1.1, ROADW / 2 + 1.1, Math.PI * 0.75));
    g.add(trafficLight(-ax - ROADW / 2 - 1.1, -ROADW / 2 - 1.1, -Math.PI * 0.25));
    if (k <= q.cross) {
      g.add(crossing(ax - 4.5, 0, true));
      g.add(crossing(0, -ax + 4.5, false));
    }
  }

  // parked cars along the kerbs
  const SPAWN = { x: 3.5, z: 15 };
  const parkedSpots = [];
  for (let i = 0; i < q.parked; i++) {
    const c = car(P.car[Math.floor(r() * P.car.length)], q.cheapCar);
    let along = (r() - 0.5) * GRID * CELL * 1.7;
    const side = r() < 0.5 ? -1 : 1;
    const onX = r() < 0.5;
    // never park in the player's own doorway: that puts a car in the camera
    for (let tries = 0; tries < 8; tries++) {
      const px = onX ? along : side * (ROADW / 2 + 1.55), pz = onX ? side * (ROADW / 2 + 1.55) : along;
      if (Math.hypot(px - SPAWN.x, pz - SPAWN.z) > 24) break;
      along = along + (along < 0 ? -8 : 8);
      if (Math.abs(along) > GRID * CELL * 0.85) along = -along;
    }
    if (Math.abs(along) < 15) continue;
    if (onX) { c.position.set(along, 0, side * (ROADW / 2 + 1.55)); c.rotation.y = 0; }
    else { c.position.set(side * (ROADW / 2 + 1.55), 0, along); c.rotation.y = Math.PI / 2; }
    g.add(c);
    parkedSpots.push({ x: c.position.x, z: c.position.z });
  }

  // moving traffic: lanes and junctions, built by buildTraffic()
  trafficGroup = buildTraffic();
  if (trafficGroup) g.add(trafficGroup);

  // people on the pavements: the scanned figures once they have loaded
  peds = [];
  LIFE.crowd = buildCrowd();
  if (LIFE.crowd) g.add(LIFE.crowd);

  // one dark patch under every tree, prop, parked car and person
  const shadeSpots = [];
  streetThings.forEach(t => shadeSpots.push({ x: t.x, z: t.z, w: 1.7, l: 1.7 }));
  parkedSpots.forEach(p => shadeSpots.push({ x: p.x, z: p.z, w: 2.3, l: 4.3 }));
  if (LIFE.ready) crowdSpots().forEach(c => shadeSpots.push({ x: c.x, z: c.z, w: 1.0, l: 1.0 }));
  if (TAXI.scene && quality !== 'low') [[18, 6.05], [-6.05, 22]].forEach(([x, z]) => shadeSpots.push({ x, z, w: 2.5, l: 6.0 }));
  addContactShadows(g, shadeSpots);

  owned = (companies || []).map((k, i) => ownedBuilding(k, i));
  const props = buildProperty(propsIn);
  if (props) g.add(props);
  owned.forEach(o => g.add(o.group));
  return g;
}

function makePlayerCar() {
  const g = new THREE.Group();
  const paint = standard(0xc0392b, { metalness: 0.55, roughness: 0.35 });
  const glass = standard(0x1d2733, { metalness: 0.5, roughness: 0.25 });
  const tyre = standard(0x121214, { roughness: 0.95 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.52, 4.2), paint);
  body.position.y = 0.62; body.castShadow = true;
  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.24, 4.1), standard(0x2a2f36, { roughness: 0.8 }));
  lower.position.y = 0.34;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.52, 2.1), glass);
  cabin.position.set(0, 1.12, 0.1); cabin.castShadow = true;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 1.7), paint);
  roof.position.set(0, 1.42, 0.1);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.06, 4.22), standard(P.trim, { metalness: 0.7, roughness: 0.3, emissive: 0x2a2208 }));
  stripe.position.y = 0.5;
  const headMat = standard(0xfff4d0, { emissive: 0xfff4d0, emissiveIntensity: tod === 'day' ? 0.35 : 1.4 });
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 0.1), headMat);
  head.position.set(0, 0.72, -2.12);
  const tailMat = standard(0xd12b2b, { emissive: 0xd12b2b, emissiveIntensity: tod === 'day' ? 0.25 : 1.1 });
  const tail = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.08), tailMat);
  tail.position.set(0, 0.74, 2.12);
  g.add(body, lower, cabin, roof, stripe, head, tail);
  carWheels = [];
  const wg = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 12);
  [[-0.92, -1.35], [0.92, -1.35], [-0.92, 1.35], [0.92, 1.35]].forEach(([x, z]) => {
    const w = new THREE.Mesh(wg, tyre);
    w.rotation.z = Math.PI / 2;
    w.position.set(x, 0.36, z);
    w.castShadow = true;
    g.add(w); carWheels.push(w);
  });
  return g;
}

function interiorPalette() {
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
  worker.position.set(-3.4, 0.02, 1.1);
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

// his own cars and property, standing in the world
function homeBlock(g, a, x, z, scale) {
  const w = 8 * scale, d = 7 * scale, h = 3.4 * scale;
  const body = shellMesh(w, h, d, P.houseWall);
  body.position.set(x, h / 2 + 0.2, z);
  g.add(body);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 1.12, 0.35, d * 1.12), standard(P.houseRoof, { roughness: 0.9 }));
  roof.position.set(x, h + 0.4, z); roof.castShadow = true; g.add(roof);
  const garden = new THREE.Mesh(new THREE.BoxGeometry(w * 1.3, 0.08, d * 0.7), standard(P.garden, { roughness: 1 }));
  garden.position.set(x, 0.06, z + d * 0.95); g.add(garden);
  const pool = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, 0.1, d * 0.42),
    standard(P.pool, { metalness: 0.3, roughness: 0.15, emissive: P.pool, emissiveIntensity: tod === 'day' ? 0.15 : 0.5 }));
  pool.position.set(x, 0.12, z + d * 0.95); g.add(pool);
  const gate = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.2, 0.3), standard(P.trim, { metalness: 0.6, roughness: 0.4, emissive: 0x2a2208 }));
  gate.position.set(x - w / 2 - 1.1, 1.1, z + d * 0.95); g.add(gate);
  const nm = { villa: 'فيلا', palace: 'قصر', apartment: 'شقة' }[a.kind] || 'ملكك';
  const lab = label(nm, 'ملكك', '#1d7a3a');
  lab.position.set(x, h + 2.4, z);
  g.add(lab);
  obstacles.push({ x, z, w: w / 2 + 1, d: d / 2 + 1 });
}

function buildProperty(assets) {
  const list = (assets || []).filter(a => a && a.mode !== 'rent');
  if (!list.length) return null;
  const g = new THREE.Group();
  const cars = list.filter(a => a.kind === 'car');
  const homes = list.filter(a => a.kind === 'villa' || a.kind === 'apartment' || a.kind === 'palace');

  // the estate stands in the plaza he spawns facing, so it is the first thing he sees
  homes.slice(0, 2).forEach((a, i) => {
    homeBlock(g, a, i === 0 ? -7 : 7, -11, a.kind === 'palace' ? 1.15 : 1);
  });
  // anything else goes into a reserved block further out
  homes.slice(2, 4).forEach((a, i) => {
    const spot = [[1, 1], [-1, 1]][i] || [1, 1];
    homeBlock(g, a, spot[0] * CELL, spot[1] * CELL, a.kind === 'palace' ? 1.3 : 1);
  });

  // trees along the way to the estate
  for (let i = 0; i < 4; i++) {
    const tx = -12 + i * 8, tz = -3.6;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.8, 6), standard(0x6b543a, { roughness: 0.95 }));
    trunk.position.set(tx, 0.9, tz); g.add(trunk);
    const crown = new THREE.Mesh(new THREE.SphereGeometry(1.15, 8, 6), standard(P.plant, { roughness: 1 }));
    crown.position.set(tx, 2.3, tz); crown.castShadow = true; g.add(crown);
    obstacles.push({ x: tx, z: tz, w: 0.6, d: 0.6 });
  }

  // his cars sit in a forecourt beside the plaza, and that forecourt is a garage you can enter
  forecourt = null;
  if (cars.length) {
    const fx = 11.2, fz = 5;
    cars.slice(0, 4).forEach((a, i) => {
      const c = car(P.car[i % P.car.length]);
      c.position.set(fx, 0.12, fz - 4.6 + i * 3.1);
      c.rotation.y = Math.PI / 2;
      g.add(c);
      obstacles.push({ x: fx, z: fz - 4.6 + i * 3.1, w: 2.0, d: 2.0 });
    });
    const pad = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.06, 13.2), standard(P.kerb, { roughness: 0.95 }));
    pad.position.set(fx, 0.03, fz - 0.2); g.add(pad);
    const sign = label('جراج عربياتك', `${cars.length} عربية · ادخل`, '#1d7a3a');
    sign.position.set(fx, 3.4, fz + 5.2);
    g.add(sign);
    forecourt = { x: fx, z: fz };
  }
  return g;
}

// a simple garage interior with his cars parked inside
function buildGarage(assets) {
  const C = interiorPalette();
  const g = new THREE.Group();
  const floorCol = tod === 'day' ? 0x8b8f94 : 0x1c1e21;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(22, 16), standard(floorCol, { roughness: 0.85, metalness: 0.05 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  floor.userData.noBlock = true; g.add(floor);
  const wallMat = standard(tod === 'day' ? 0xb9bcbf : 0x2a2d31, { roughness: 0.95 });
  [[22, 5, 0.4, 0, 2.5, -8], [22, 5, 0.4, 0, 2.5, 8], [0.4, 5, 16, -11, 2.5, 0], [0.4, 5, 16, 11, 2.5, 0]]
    .forEach(([w, h, d, x, y, z]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      m.position.set(x, y, z); m.receiveShadow = true; m.userData.noBlock = true; g.add(m);
    });
  const roof = new THREE.Mesh(new THREE.BoxGeometry(22.4, 0.3, 16.4), standard(tod === 'day' ? 0xd7d9db : 0x23262a, { roughness: 1 }));
  roof.position.set(0, 5.15, 0); g.add(roof);
  for (let i = -1; i <= 1; i++) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(11, 0.1, 0.45), standard(C.bright, { emissive: C.bright, emissiveIntensity: 0.5 }));
    strip.position.set(0, 4.96, i * 3.6); g.add(strip);
  }
  const lamp = new THREE.PointLight(0xffe9c8, 22, 40, 2);
  lamp.position.set(0, 4.2, 1); g.add(lamp);

  // painted bays
  const paint = standard(0xf2f2f0, { roughness: 0.9, emissive: 0xffffff, emissiveIntensity: 0.05 });
  [-7.2, -2.4, 2.4, 7.2].forEach(x => {
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 6.4), paint);
    line.position.set(x, 0.03, -3.4); g.add(line);
  });
  const bayBack = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.04, 0.12), paint);
  bayBack.position.set(0, 0.03, -6.6); g.add(bayBack);

  // his cars, parked nose-out
  const owned = (assets || []).filter(a => a && a.kind === 'car' && a.mode !== 'rent').slice(0, 4);
  const spots = [-4.8, 0, 4.8, 9.6];
  owned.forEach((a, i) => {
    const c = car(P.car[i % P.car.length]);
    c.position.set(spots[i] - 2.4, 0.12, -3.2);
    c.rotation.y = 0;
    g.add(c);
  });
  // bench, tyres, tool chest
  const bench = new THREE.Mesh(new THREE.BoxGeometry(6, 0.16, 1.2), standard(0x8a6a3f, { roughness: 0.85 }));
  bench.position.set(-6.4, 1.0, 4.6); g.add(bench);
  [[-8.9, 0.5], [-3.9, 0.5]].forEach(([x, y]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.0, 0.14), standard(0x3a3f46, { metalness: 0.5 }));
    leg.position.set(x, 0.5, 4.6); g.add(leg);
  });
  for (let i = 0; i < 6; i++) {
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.26, 12), standard(0x141416, { roughness: 0.95 }));
    tyre.position.set(7.9, 0.14 + Math.floor(i / 2) * 0.28, 4.4 + (i % 2) * 0.9);
    tyre.rotation.x = Math.PI / 2; g.add(tyre);
  }
  const chest = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.5, 0.9), standard(0xb8332b, { metalness: 0.35, roughness: 0.5 }));
  chest.position.set(8.8, 0.75, -6.8); chest.castShadow = true; g.add(chest);
  // tool board on the back wall
  const board = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.6, 0.1), standard(0x8a6a3f, { roughness: 0.9 }));
  board.position.set(-6.4, 2.5, -7.7); g.add(board);
  const plate = label('جراج عربياتك', `${owned.length} عربية`, '#1d7a3a');
  plate.position.set(0, 4.2, -7.6); plate.scale.multiplyScalar(1.5);
  g.add(plate);
  return g;
}

// --- interior info boards -------------------------------------------------
// Real numbers from the account, painted on a canvas and repainted when the
// data changes, so a board never freezes at what it said when he walked in.
let interiorLive = [];
// a room he can actually walk in: what blocks him, who is in it, and how long
// since he last crossed the threshold
let interiorObstacles = [], interiorStaffMeshes = [], doorLock = 0, streetSpot = null;
let boardClock = 0;
const FACTORY_PRODUCT = {
  industry: 'خط إنتاج المصنع',
  food: 'خط إنتاج الأغذية',
  clothes: 'خط إنتاج الملابس',
  retail: 'مخزن البضاعة',
  transport: 'ورشة الأسطول',
  tech: 'غرفة الأجهزة'
};

function makeInfoBoard(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
  return { canvas, ctx, tex, mesh };
}

function paintBoard(b, lines) {
  const { ctx, canvas } = b;
  ctx.fillStyle = '#12151c';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#d4af37';
  ctx.fillRect(0, 0, canvas.width, 5);
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  let y = 24;
  for (const l of lines) {
    const size = l.size || 32;
    ctx.font = `bold ${size}px Tahoma, Arial, sans-serif`;
    ctx.fillStyle = l.color || '#f1eee5';
    ctx.fillText(l.text, canvas.width - 22, y);
    y += size + 16;
  }
  b.tex.needsUpdate = true;
}

function boardLines(kind, k) {
  const roles = Object.values(k.staff || {}).reduce((a, b) => a + Number(b), 0);
  const staff = Number(k.employees) || roles;   // hiring fills employees, roles fills staff
  const profit = Math.round(Number(k.last_profit) || 0);
  const money = n => Number(n || 0).toLocaleString('en-US');
  const profitColor = profit < 0 ? '#e0736a' : '#8fd6a1';
  if (kind === 'factory') {
    return [
      { text: FACTORY_PRODUCT[k.sector] || 'خط الإنتاج', size: 38, color: '#d4af37' },
      { text: `على الخط: ${money(staff)} عامل`, size: 32 },
      { text: `خطوط الإنتاج: ${money((k.sites && k.sites.factory) || 0)}`, size: 32 },
      { text: `الربح/ساعة: ${money(profit)} ج.م`, size: 32, color: profitColor }
    ];
  }
  return [
    { text: `الفريق: ${money(staff)} موظف`, size: 34 },
    { text: `الفروع: ${money((k.sites && k.sites.branch) || 0)}`, size: 34 },
    { text: `الربح/ساعة: ${money(profit)} ج.م`, size: 34, color: profitColor },
    { text: `قيمة الشركة: ${money(Math.round(Number(k.value) || 0))}`, size: 30, color: '#b9c2d0' }
  ];
}

function addInfoBoard(g, k, kind) {
  const b = makeInfoBoard(7.2, 3.4);
  b.mesh.position.set(0, 2.55, -7.72);
  g.add(b.mesh);
  const entry = { id: Number(k && k.id), kind, board: b, sig: '' };
  const first = (window.__EBNY_COMPANIES || []).find(c => Number(c.id) === entry.id) || k;
  if (first) {
    entry.sig = JSON.stringify([first.staff, first.sites, first.last_profit, first.value]);
    paintBoard(b, boardLines(kind, first));
  }
  interiorLive.push(entry);
}

function tickBoards(dt) {
  if (!interiorLive.length) return;
  boardClock += dt;
  if (boardClock < 1) return;
  boardClock = 0;
  const list = window.__EBNY_COMPANIES || [];
  for (const it of interiorLive) {
    const k = list.find(c => Number(c.id) === it.id);
    if (!k) continue;
    const sig = JSON.stringify([k.staff, k.sites, k.last_profit, k.value]);
    if (sig === it.sig) continue;
    it.sig = sig;
    paintBoard(it.board, boardLines(it.kind, k));
  }
}

// the people who work here: the same scanned figures, standing at their posts
function interiorStaff(g, kind) {
  if (!LIFE.ready || !LIFE.people.length) return;
  const spots = kind === 'factory'
    ? [[-4.6, -0.2, 1], [-1.6, -4.4, 0], [3.4, 1.4, 3]]
    : [[-5.6, -5.4, 1], [0, -5.4, 1], [5.6, -5.4, 1], [3.4, 3.0, 2]];
  spots.forEach(([x, z, i], n) => {
    const model = LIFE.people[(i + n) % LIFE.people.length];
    const mesh = new THREE.Mesh(model.geo, model.mat);
    // 1 faces the camera (+z), 0 faces the wall, 2 faces the side
    const ry = i === 1 ? Math.PI : i === 2 ? Math.PI / 2 : 0;
    mesh.position.set(x, 0.02, z);
    mesh.rotation.y = ry;
    mesh.castShadow = true;
    mesh.userData.staff = { home: new THREE.Vector3(x, 0.02, z), ry, seed: n * 1.7, to: null, t: 0 };
    interiorStaffMeshes.push(mesh);
    g.add(mesh);
  });
}

function buildInterior(k) {
  const C = interiorPalette();
  const sector = k && k.sector ? String(k.sector) : '';
  const industrial = sector === 'industry' || sector === 'food';
  const g = new THREE.Group();
  const floorCol = industrial ? (tod === 'day' ? 0xa8a294 : 0x17130f) : C.floor;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(22, 16), standard(floorCol, { roughness: 0.94, metalness: 0.02 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  floor.userData.noBlock = true;
  g.add(floor);
  const wallMat = standard(C.wall, { roughness: 0.95 });
  [[22, 5, 0.4, 0, 2.5, -8], [22, 5, 0.4, 0, 2.5, 8], [0.4, 5, 16, -11, 2.5, 0], [0.4, 5, 16, 11, 2.5, 0]]
    .forEach(([w, h, d, x, y, z]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      m.position.set(x, y, z); m.receiveShadow = true; m.userData.noBlock = true; g.add(m);
    });
  // a real ceiling, so the sky does not show over the walls
  const roof = new THREE.Mesh(new THREE.BoxGeometry(22.4, 0.3, 16.4), standard(0xf2eee6, { roughness: 1, metalness: 0 }));
  roof.position.set(0, 5.15, 0); roof.userData.noBlock = true; g.add(roof);
  // the street wall: glass either side of a doorway he can walk through
  const glassMat = standard(0x9db3c8, { emissive: 0x9db3c8, emissiveIntensity: tod === 'day' ? 1.0 : 0.22 });
  [[-6.2, 8.8], [6.2, 8.8]].forEach(([x, w]) => {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(w, 3.2), glassMat);
    win.position.set(x, 2.9, 7.78); win.rotation.y = Math.PI; win.userData.noBlock = true; g.add(win);
  });
  const frameMat = standard(C.bright, { roughness: 0.6, metalness: 0.2 });
  [[-1.75, 2.55], [1.75, 2.55], [0, 5.05]].forEach(([x, y]) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(x === 0 ? 3.9 : 0.22, x === 0 ? 0.3 : 5.1, 0.5), frameMat);
    post.position.set(x, y, 7.9); post.userData.noBlock = true; g.add(post);
  });
  const mat0 = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.04, 1.5), standard(0xd9d2c4, { roughness: 0.9 }));
  mat0.position.set(0, 0.02, 7.1); mat0.userData.noBlock = true; g.add(mat0);
  for (let i = -1; i <= 1; i++) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(9, 0.1, 0.5), standard(C.bright, { emissive: C.bright, emissiveIntensity: 0.4 }));
    strip.position.set(0, 4.96, i * 3.4); strip.userData.noBlock = true; g.add(strip);
  }
  const lamp = new THREE.PointLight(0xffe9c8, industrial ? 15 : 24, 40, 2);
  lamp.position.set(0, 4.3, 0.5); g.add(lamp);

  if (industrial) factoryFurniture(g, C);
  else if (sector === 'clothes') shopFurniture(g, C);
  else officeFurniture(g, C);

  const plate = label(k.name || 'شركتي');
  plate.position.set(0, 4.55, -7.6); plate.scale.multiplyScalar(1.2);
  plate.userData.noBlock = true; g.add(plate);

  // the wall board with this company's real numbers, and the staff on the floor
  addInfoBoard(g, k || {}, industrial ? 'factory' : 'office');
  interiorStaff(g, industrial ? 'factory' : 'office');

  // everything in the room that is not the shell becomes something he walks
  // around, measured from the real geometry rather than guessed from the layout
  g.updateMatrixWorld(true);
  interiorObstacles = [];
  const box = new THREE.Box3();
  g.traverse(o => {
    if (!o.isMesh || o.userData.noBlock) return;
    box.setFromObject(o);
    const w = (box.max.x - box.min.x) / 2, d = (box.max.z - box.min.z) / 2;
    if (w < 0.12 || d < 0.12) return;
    interiorObstacles.push({ x: (box.max.x + box.min.x) / 2, z: (box.max.z + box.min.z) / 2, w: w + 0.3, d: d + 0.3 });
  });
  return g;
}

let fpsFrames = 0, fpsClock = 0, fpsShown = 0, degraded = 0;
function frame() {
  raf = requestAnimationFrame(frame);
  const dt = Math.min(0.05, clock.getDelta());
  const t = clock.elapsedTime;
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
  }

  // world animation runs in both walking and driving
  driveTraffic(dt);
  tickBoards(dt);
  for (const p of peds) {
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
  }
  // the crowd walks the pavement: the instance matrix carries them, the shader
  // cycles their legs from the same clock, so nothing glides
  if (crowdWalkers.length) {
    const cadence = CROWD_SPEED / (4 * 0.85 * Math.sin(CROWD_SWING));
    for (const u of crowdUs) { u.uPhase.value = t * Math.PI * 2 * cadence; u.uAmp.value = 1; u.uIdle.value = t; }
    for (const w of crowdWalkers) {
      w.t += w.speed * w.dir * dt;
      if (w.t >= w.tMax) { w.t = w.tMax; w.dir = -1; }
      else if (w.t <= w.tMin) { w.t = w.tMin; w.dir = 1; }
      const want = w.axis === 'x' ? (w.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (w.dir > 0 ? 0 : Math.PI);
      if (want !== w.ryT) w.ryT = want;
      let d = w.ryT - w.ry;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      w.ry += d * Math.min(1, dt * 6);          // ease the turn, never snap
      const x = w.axis === 'x' ? w.base + w.t : w.perp;
      const z = w.axis === 'x' ? w.perp : w.base + w.t;
      crowdV.set(x, w.y0, z);
      crowdQ.setFromAxisAngle(CROWD_UP, w.ry + w.flip);
      crowdS.setScalar(w.s);
      crowdM4.compose(crowdV, crowdQ, crowdS);
      w.inst.setMatrixAt(w.i, crowdM4);
    }
    for (const inst of crowdMeshes) inst.instanceMatrix.needsUpdate = true;
  }

  // the people in the room: idle sway, the odd turn, and short walks between
  // two spots, so a room with staff in it is never a still photograph
  for (const m of interiorStaffMeshes) {
    const st = m.userData.staff;
    if (!st) continue;
    if (st.to) {
      const dx = st.to.x - m.position.x, dz = st.to.z - m.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.12) { st.to = null; st.wait = 4 + Math.random() * 7; }
      else {
        const step = Math.min(d, dt * 0.85);
        m.position.x += dx / d * step;
        m.position.z += dz / d * step;
        const face = Math.atan2(dx, dz);
        let df = face - m.rotation.y;
        while (df > Math.PI) df -= Math.PI * 2;
        while (df < -Math.PI) df += Math.PI * 2;
        m.rotation.y += df * Math.min(1, dt * 6);
        m.position.y = 0.02 + Math.abs(Math.sin(t * 7 + st.seed)) * 0.035;
      }
    } else {
      m.position.y = 0.02 + Math.abs(Math.sin(t * 1.5 + st.seed)) * 0.012;
      m.rotation.y = st.ry + Math.sin(t * 0.45 + st.seed) * 0.4;
      st.wait = (st.wait === undefined ? 3 + Math.random() * 6 : st.wait) - dt;
      if (st.wait <= 0) {
        const a = Math.random() * Math.PI * 2, r = 0.8 + Math.random() * 1.6;
        st.to = { x: Math.max(-9.4, Math.min(9.4, st.home.x + Math.cos(a) * r)),
                  z: Math.max(-6.4, Math.min(6.4, st.home.z + Math.sin(a) * r)) };
        st.wait = undefined;
      }
    }
  }

  // E toggles the car, edge-triggered
  if (keys.KeyE && !keyLatch.KeyE) carToggle();
  keyLatch.KeyE = !!keys.KeyE;

  if (mode === 'drive' && playerCar) {
    const D = ART.drive;
    let thr = 0, st = 0;
    if (keys.KeyW || keys.ArrowUp) thr += 1;
    if (keys.KeyS || keys.ArrowDown) thr -= 1;
    if (keys.KeyA || keys.ArrowLeft) st += 1;
    if (keys.KeyD || keys.ArrowRight) st -= 1;
    if (joy.active) { thr -= joy.dy; st -= joy.dx; }
    if (thr > 0.05) carSpeed = Math.min(D.maxF, carSpeed + D.accel * thr * dt);
    else if (thr < -0.05) carSpeed = Math.max(-D.maxR, carSpeed - D.brake * -thr * dt);
    else carSpeed -= Math.sign(carSpeed) * Math.min(Math.abs(carSpeed), D.drag * dt);
    // steering only bites once the car is actually rolling
    carHeading += st * D.turn * dt * Math.min(1, Math.abs(carSpeed) / 9) * (carSpeed < -0.1 ? -1 : 1);
    const nx = playerCar.position.x - Math.sin(carHeading) * carSpeed * dt;
    const nz = playerCar.position.z - Math.cos(carHeading) * carSpeed * dt;
    let hit = false;
    for (const o of obstacles) {
      if (Math.abs(nx - o.x) < o.w + 0.6 && Math.abs(nz - o.z) < o.d + 0.6) { hit = true; break; }
    }
    if (!hit && Math.abs(nx) < 228 && Math.abs(nz) < 228) {
      playerCar.position.x = nx; playerCar.position.z = nz;
      // a kerb bites: crossing off the tarmac costs speed and shakes the car
      const road = onRoad(nx, nz);
      if (wasOnRoad && !road) { carSpeed *= 0.55; kerbShake = 0.5; }
      if (!road) carSpeed *= Math.max(0, 1 - 1.1 * dt);
      wasOnRoad = road;
    } else {
      carSpeed *= -0.18;
    }
    kerbShake = Math.max(0, kerbShake - dt * 2.2);
    playerCar.rotation.y = carHeading;
    for (const w of carWheels) w.rotation.x += (carSpeed * dt) / 0.36;
    playerCar.position.y = 0.12 + Math.sin(clock.elapsedTime * 9) * 0.004 * Math.min(1, Math.abs(carSpeed) / 6)
      + Math.sin(clock.elapsedTime * 34) * 0.05 * kerbShake;

    const camDist = 11, camH = 5.4;
    camera.position.set(
      playerCar.position.x + Math.sin(carHeading) * camDist,
      camH,
      playerCar.position.z + Math.cos(carHeading) * camDist
    );
    camera.lookAt(playerCar.position.x, 1.7, playerCar.position.z);
  } else if (mode === 'interior' && camFreeze) {
    // a fixed camera inside a room, for capture
    camera.position.set(camFreeze[0], camFreeze[1], camFreeze[2]);
    camera.lookAt(camFreeze[3], camFreeze[4], camFreeze[5]);
  } else if ((mode === 'city' || mode === 'interior') && player) {
    const indoors = mode === 'interior';
    const speed = ART.player.speed;
    let f = 0, s = 0;
    if (keys.KeyW || keys.ArrowUp) f += 1;
    if (keys.KeyS || keys.ArrowDown) f -= 1;
    if (keys.KeyA || keys.ArrowLeft) s -= 1;
    if (keys.KeyD || keys.ArrowRight) s += 1;
    if (joy.active) { f -= joy.dy; s += joy.dx; }
    const len = Math.hypot(f, s);
    const moving = len > 0.05;
    if (moving) {
      f /= Math.max(1, len); s /= Math.max(1, len);
      const sin = Math.sin(yaw), cos = Math.cos(yaw);
      const nx = player.position.x + (f * -sin + s * cos) * speed * dt;
      const nz = player.position.z + (f * -cos - s * sin) * speed * dt;
      let blocked = false;
      for (const o of (indoors ? interiorObstacles : obstacles)) {
        if (Math.abs(nx - o.x) < o.w && Math.abs(nz - o.z) < o.d) { blocked = true; break; }
      }
      const inBounds = indoors
        ? (Math.abs(nx) < 10.3 && (Math.abs(nz) < 7.3 || (nz > 0 && Math.abs(nx) < 1.65 && nz < 9)))
        : (Math.abs(nx) < 230 && Math.abs(nz) < 230);
      if (!blocked && inBounds) { player.position.x = nx; player.position.z = nz; }
      playerYawTarget = Math.atan2(-sin * f + cos * s, -cos * f - sin * s) + Math.PI;
      let dy = playerYawTarget - player.rotation.y;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      player.rotation.y += dy * Math.min(1, dt * 9);   // ease into the turn
    }
    walk(dt, moving);

    // indoors the camera pulls back and rises, and stays inside the room so a
    // wall never ends up between him and the lens
    const camDist = indoors ? 6.4 : 8.2, camH = indoors ? 4.15 : 4.6;
    let wantX = player.position.x + Math.sin(yaw) * camDist;
    let wantY = camH + pitch * 6;
    let wantZ = player.position.z + Math.cos(yaw) * camDist;
    if (indoors) {
      wantX = Math.max(-9.8, Math.min(9.8, wantX));
      wantZ = Math.max(-6.9, Math.min(7.25, wantZ));
      wantY = Math.max(wantY, 3.5);
    }
    const k = 1 - Math.exp(-dt * 7);   // damped follow, so the camera trails him
    camera.position.x += (wantX - camera.position.x) * k;
    camera.position.y += (wantY - camera.position.y) * k;
    camera.position.z += (wantZ - camera.position.z) * k;
    // indoors he looks a little ahead of himself, so the shot shows the room he
    // is walking into instead of the floor at his feet
    const ahead = indoors ? 2.4 : 0;
    camera.lookAt(player.position.x - Math.sin(yaw) * ahead, indoors ? 1.5 : 1.55, player.position.z - Math.cos(yaw) * ahead);
    if (camPeek) {
      camera.position.set(player.position.x + camPeek[0], camPeek[1], player.position.z + camPeek[2]);
      camera.lookAt(player.position.x, camPeek[3], player.position.z);
    } else if (camFreeze) {
      camera.position.set(camFreeze[0], camFreeze[1], camFreeze[2]);
      camera.lookAt(camFreeze[3], camFreeze[4], camFreeze[5]);
    }
    if (playerShade) {
      playerShade.position.set(player.position.x, 0.03, player.position.z);
      playerShade.visible = true;
    }

    // the doorway is the way out: walk through it and he is on the street again
    if (indoors && clock && clock.elapsedTime > doorLock && player.position.z > 6.5 && Math.abs(player.position.x) < 1.65) {
      exit();
    }

    if (indoors) { renderer.render(scene, camera); return; }

    // the forecourt is a garage door
    const ng = !!(forecourt && Math.hypot(player.position.x - forecourt.x, player.position.z - forecourt.z) < 10.5);
    if (ng !== nearGarage) { nearGarage = ng; if (onGarage) onGarage(ng); }

    // walking up to the car offers a drive
    const dCar = playerCar ? Math.hypot(player.position.x - playerCar.position.x, player.position.z - playerCar.position.z) : 99;
    const nc = dCar < ART.drive.reach;
    if (nc !== nearCar) { nearCar = nc; if (onCar) onCar(nearCar ? 'near' : null); }

    let best = null, bestD = 1e9;
    for (const o of owned) {
      const d = Math.hypot(player.position.x - o.x, player.position.z - o.z) - (o.h / 5);
      if (d < bestD) { bestD = d; best = o; }
    }
    const id = bestD < 7 ? best.id : null;
    if (id !== nearId) { nearId = id; if (onNear) onNear(id, owned.find(o => o.id === id)); }
  }
  renderer.render(scene, camera);
}

function resize() {
  if (!renderer || !container) return;
  const w = container.clientWidth || 1, h = container.clientHeight || 1;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

export function start(el, companies, opts = {}) {
  stop();
  container = el;
  quality = opts.quality || quality;
  tod = opts.timeOfDay || tod;
  const q = QUALITY[quality] || QUALITY.medium;
  FLAT = !!q.flat;
  P = ART[tod] || ART.day;
  matCache.clear();
  onNear = opts.onNear || null;
  onFps = opts.onFps || null;
  onCar = opts.onCar || null;
  onGarage = opts.onGarage || null;
  mode = 'city'; nearId = null; insideId = null; degraded = 0;

  renderer = new THREE.WebGLRenderer({ antialias: q.aa, powerPreference: 'low-power' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.dpr));
  el.appendChild(renderer.domElement);
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.touchAction = 'none';
  if (q.shadows) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }

  scene = new THREE.Scene();
  scene.background = new THREE.Color(P.skyHorizon || P.sky);
  scene.fog = new THREE.Fog(P.skyHorizon || P.fog, 90, q.fog);
  scene.add(skyDome(P));
  camera = new THREE.PerspectiveCamera(60, 1, 0.1, 600);

  const L = ART.light[tod] || ART.light.day;
  scene.add(new THREE.HemisphereLight(L.hemiSky, L.hemiGround, L.hemi));
  if (L.ambient) scene.add(new THREE.AmbientLight(0xffffff, L.ambient));
  const sun = new THREE.DirectionalLight(L.sun, L.sunI);
  sun.position.set(L.sunPos[0], L.sunPos[1], L.sunPos[2]);
  // fill light from the opposite side so faces turned away from the sun stay
  // readable instead of collapsing to silhouettes
  if (tod === 'day') {
    const fill = new THREE.DirectionalLight(0xdfe9f5, 0.7);
    fill.position.set(-40, 50, -30);
    scene.add(fill);
  }
  const wantShadows = !!ART.shadows[quality];
  if (wantShadows) {
    sun.castShadow = true;
    const size = ART.shadowSize[quality] || 1024;
    sun.shadow.mapSize.set(size, size);
    sun.shadow.camera.left = -90; sun.shadow.camera.right = 90;
    sun.shadow.camera.top = 90; sun.shadow.camera.bottom = -90;
    sun.shadow.bias = -0.0009;
  }
  scene.add(sun);

  propsIn = Array.isArray(opts.assets) ? opts.assets : [];
  cityGroup = buildCity(Array.isArray(companies) ? companies : [], propsIn);
  scene.add(cityGroup);
  player = makePlayer();
  attachHero(player);
  playerShade = contactPatch(1.3, 1.3);
  scene.add(playerShade);
  player.position.set(3.5, 0.12, 15);
  scene.add(player);
  playerCar = makePlayerCar();
  // parked at the kerb, clear of the lane: the roadway is for driving, and a car
  // sitting in the middle of it blocks the one road a player wants to run
  playerCar.position.set(ROADW / 2 + 2.3, 0.12, 11);
  carHeading = -Math.PI / 2; carSpeed = 0; nearCar = false; wasOnRoad = true; kerbShake = 0; nearGarage = false;
  playerCar.rotation.y = carHeading;
  scene.add(playerCar);
  yaw = 0; pitch = -0.2;

  clock = new THREE.Clock();
  resize();
  window.addEventListener('resize', resize);
  frame();
  if (opts.onReady) opts.onReady({ buildings: owned.length, quality, timeOfDay: tod });
}

export function stop() {
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
  window.removeEventListener('resize', resize);
  if (renderer) {
    renderer.dispose();
    if (renderer.domElement && renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
  }
  renderer = null; scene = null; camera = null; player = null;
  cityGroup = null; interiorGroup = null; owned = []; obstacles = [];
  movers = []; peds = []; limbs = null; trafficGroup = null; interiorLive = [];
  interiorObstacles = []; interiorStaffMeshes = []; streetSpot = null;
  mode = 'city'; nearId = null; insideId = null;
}

export function enter(id) {
  if (mode === 'drive') return false;
  const o = owned.find(x => x.id === Number(id));
  if (!o || !scene) return false;
  const k = (window.__EBNY_COMPANIES || []).find(c => Number(c.id) === Number(id));
  if (interiorGroup) scene.remove(interiorGroup);
  interiorLive = [];
  interiorStaffMeshes = [];
  interiorObstacles = [];
  interiorGroup = buildInterior(k || { name: 'شركتي' });
  scene.add(interiorGroup);
  cityGroup.visible = false;
  if (player) {
    // remember where he stood on the pavement, so the way out puts him back there
    streetSpot = { x: player.position.x, z: player.position.z, ry: player.rotation.y, yaw };
    player.visible = true;
    player.position.set(0, 0.12, 3.6);
    player.rotation.y = Math.PI;          // facing into the room, not the door
  }
  yaw = 0;                                 // camera behind him, looking the same way
  mode = 'interior';
  insideId = Number(id);
  doorLock = (clock ? clock.elapsedTime : 0) + 1.1;
  if (onCar) onCar(null);
  camera.position.set(0, 4.15, 6.9);
  camera.lookAt(0, 1.5, 2.1);
  return true;
}

export function enterGarage() {
  if (!scene || mode !== 'city') return false;
  if (interiorGroup) { scene.remove(interiorGroup); interiorGroup = null; }
  interiorLive = [];
  interiorGroup = buildGarage(propsIn);
  scene.add(interiorGroup);
  cityGroup.visible = false;
  if (player) player.visible = false;
  mode = 'garage';
  insideId = 'garage';
  if (onGarage) onGarage(false);
  if (onCar) onCar(null);
  camera.position.set(0, 3.4, 6.9);
  camera.lookAt(0, 1.4, -2.6);
  return true;
}

export function carToggle() {
  if (!playerCar || !player) return false;
  if (mode === 'drive') {
    // step out beside the car
    mode = 'city';
    player.visible = true;
    player.position.set(
      playerCar.position.x + Math.cos(carHeading) * 1.9,
      0.12,
      playerCar.position.z - Math.sin(carHeading) * 1.9
    );
    carSpeed = 0;
    nearCar = true;
    if (onCar) onCar('near');
    return true;
  }
  if (mode !== 'city') return false;
  const d = Math.hypot(player.position.x - playerCar.position.x, player.position.z - playerCar.position.z);
  if (d > ART.drive.reach) return false;
  mode = 'drive';
  player.visible = false;
  carSpeed = 0;
  yaw = carHeading;
  if (onCar) onCar('in');
  return true;
}

export function exit() {
  if (!scene) return;
  const wasInside = mode === 'interior';
  if (interiorGroup) { scene.remove(interiorGroup); interiorGroup = null; }
  interiorObstacles = []; interiorStaffMeshes = [];
  if (cityGroup) cityGroup.visible = true;
  if (player) {
    player.visible = true;
    if (wasInside && streetSpot) {
      player.position.set(streetSpot.x, 0.12, streetSpot.z);
      player.rotation.y = streetSpot.ry;
      yaw = streetSpot.yaw;
    }
  }
  streetSpot = null;
  mode = 'city'; insideId = null;
  doorLock = (clock ? clock.elapsedTime : 0) + 1.1;
  if (onCar) onCar(null);
}

export function setQuality(q) {
  if (!QUALITY[q]) return;
  quality = q;
  if (container) start(container, window.__EBNY_COMPANIES || [], { quality: q, timeOfDay: tod, assets: propsIn, onNear, onFps });
}

export function setTimeOfDay(t) {
  if (!ART[t]) return;
  tod = t;
  if (container) start(container, window.__EBNY_COMPANIES || [], { quality, timeOfDay: t, assets: propsIn, onNear, onFps });
}

export function joystick(active, dx, dy) { joy.active = !!active; joy.dx = dx || 0; joy.dy = dy || 0; }
export function current() {
  return { quality, timeOfDay: tod, mode, insideId, nearId, nearCar, carSpeed: Math.round(carSpeed * 3.6), fps: fpsShown, degraded,
    hero: player ? { x: Math.round(player.position.x * 100) / 100, z: Math.round(player.position.z * 100) / 100, visible: player.visible } : null,
    cam: camera ? { x: Math.round(camera.position.x * 100) / 100, y: Math.round(camera.position.y * 100) / 100, z: Math.round(camera.position.z * 100) / 100 } : null,
    blockers: interiorObstacles.length, staff: interiorStaffMeshes.map(m => [Math.round(m.position.x * 10) / 10, Math.round(m.position.z * 10) / 10]) };
}
export const qualities = Object.keys(QUALITY);
export const timesOfDay = Object.keys(ART).filter(k => k === 'day' || k === 'night');

if (typeof window !== 'undefined') {
  setTimeout(loadLife, 0);
  window.EBNY3D = { start, stop, enter, exit, enterGarage, carToggle, setQuality, setTimeOfDay, joystick, current, qualities, timesOfDay,
    traffic: () => movers.map(m => ({ x: +m.mesh.position.x.toFixed(1), z: +m.mesh.position.z.toFixed(1), v: +m.speed.toFixed(1), parts: m.mesh.children.length })) };
  // Capture tooling: a fixed camera, a teleport and a company list are cheats and
  // a way to look inside other people's rooms, so they are not part of the public
  // API. They are attached only when the server says this session is an admin, and
  // that check is re-made on every page load. An ordinary player has no such
  // functions on window.EBNY3D at all, so there is nothing to call.
  const DEBUG_API = {
    peek: (x, y, z, ty) => { camPeek = x == null ? null : [x, y, z, ty]; },
    freeze: (p, t) => { camFreeze = p == null ? null : [p[0], p[1], p[2], t[0], t[1], t[2]]; },
    tp: (x, z) => { if (player) { player.position.x = x; player.position.z = z; } },
    companies: () => owned.map(o => ({ id: o.id, name: o.name, x: +o.x.toFixed(1), z: +o.z.toFixed(1), h: o.h })),
    pos: () => (player ? { x: +player.position.x.toFixed(2), z: +player.position.z.toFixed(2),
      ry: +player.rotation.y.toFixed(3), yaw: +yaw.toFixed(3),
      heroFront: LIFE.hero ? LIFE.hero.front : null,
      heroRotY: player.userData.hero ? +player.userData.hero.rotation.y.toFixed(3) : null } : null),
    hero: () => ({ phase: HERO_U ? +HERO_U.uPhase.value.toFixed(2) : null, amp: HERO_U ? +HERO_U.uAmp.value.toFixed(2) : null,
      y: player && player.userData.hero ? +player.userData.hero.position.y.toFixed(3) : null }),
    pose: (ph, amp) => { poseLock = ph == null ? null : [ph, amp]; },
    crowd: () => crowdWalkers.map(w => ({ x: +(w.axis === 'x' ? w.base + w.t : w.perp).toFixed(2), z: +(w.axis === 'x' ? w.perp : w.base + w.t).toFixed(2), axis: w.axis, dir: w.dir }))
  };
  fetch('/api/admin/hooks', { credentials: 'same-origin' })
    .then(r => { if (r.ok) Object.assign(window.EBNY3D, DEBUG_API); })
    .catch(() => {});
  window.dispatchEvent(new Event('ebny3d-ready'));

  window.addEventListener('keydown', e => { keys[e.code] = true; });
  window.addEventListener('keyup', e => { keys[e.code] = false; });
  const hook = () => {
    const c = renderer && renderer.domElement;
    if (!c || c.dataset.hooked) return;
    c.dataset.hooked = '1';
    c.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') { touchId = e.pointerId; dragging = true; lastX = e.clientX; lastY = e.clientY; return; }
      dragging = true; lastX = e.clientX; lastY = e.clientY;
    });
    c.addEventListener('pointermove', e => {
      if (!dragging || (e.pointerType === 'touch' && e.pointerId !== touchId)) return;
      yaw -= (e.clientX - lastX) * 0.006;
      pitch = Math.max(-0.5, Math.min(0.35, pitch - (e.clientY - lastY) * 0.004));
      lastX = e.clientX; lastY = e.clientY;
    });
    const up = () => { dragging = false; touchId = null; };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('pointerleave', up);
  };
  setInterval(hook, 500);
}
