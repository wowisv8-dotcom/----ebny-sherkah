p = 'public/3d.js'
s = open(p).read()
def rep(a, b):
    global s
    assert a in s, 'MISS ' + a[:70]
    s = s.replace(a, b, 1)

# --- tuning block for the drivable car
rep("  player: { radius: 0.34, height: 1.8, speed: 7.4 }",
    "  player: { radius: 0.34, height: 1.8, speed: 7.4 },\n"
    "  drive: { maxF: 21, maxR: 7, accel: 11, brake: 18, drag: 4.5, turn: 1.7, reach: 6.5 }")

# --- state
rep("let movers = [], peds = [], limbs = null, walkPhase = 0;",
    "let movers = [], peds = [], limbs = null, walkPhase = 0;\n"
    "let playerCar = null, carWheels = [], carSpeed = 0, carHeading = 0, nearCar = false, keyLatch = {};\n"
    "let onCar = null;")

# --- the car model + drive physics
rep("function buildInterior(k) {",
"""function makePlayerCar() {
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

function buildInterior(k) {""")

# --- start(): spawn the car
rep("""  player = makePlayer();
  player.position.set(3.5, 0.12, 15);
  scene.add(player);
  yaw = 0; pitch = -0.2;""",
"""  player = makePlayer();
  player.position.set(3.5, 0.12, 15);
  scene.add(player);
  playerCar = makePlayerCar();
  playerCar.position.set(0.5, 0.12, 9);
  carHeading = 0; carSpeed = 0; nearCar = false;
  scene.add(playerCar);
  yaw = 0; pitch = -0.2;""")

rep("  onNear = opts.onNear || null;\n  onFps = opts.onFps || null;",
    "  onNear = opts.onNear || null;\n  onFps = opts.onFps || null;\n  onCar = opts.onCar || null;")

# --- frame(): shared world animation, then city or drive branch
rep("""  if (mode === 'city' && player) {
    const speed = ART.player.speed;""",
"""  // world animation runs in both walking and driving
  for (const m of movers) {
    m.t += dt * m.speed * m.dir;
    if (m.t > 1.1) m.t = -1.1;
    if (m.t < -1.1) m.t = 1.1;
    const pos = m.t * GRID * CELL * 1.1;
    if (m.axis === 'x') m.mesh.position.set(pos, 0, m.lane);
    else m.mesh.position.set(m.lane, 0, pos);
  }
  for (const p of peds) {
    p.phase += dt * p.speed;
    p.mesh.position.z += Math.sin(p.phase) * 0.02;
    p.mesh.position.x += Math.cos(p.phase * 0.7) * 0.03;
    p.mesh.rotation.y = Math.cos(p.phase * 0.7);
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
    } else {
      carSpeed *= -0.18;
    }
    playerCar.rotation.y = carHeading;
    for (const w of carWheels) w.rotation.x += (carSpeed * dt) / 0.36;
    playerCar.position.y = 0.12 + Math.sin(clock.elapsedTime * 9) * 0.004 * Math.min(1, Math.abs(carSpeed) / 6);

    const camDist = 11, camH = 5.4;
    camera.position.set(
      playerCar.position.x + Math.sin(carHeading) * camDist,
      camH,
      playerCar.position.z + Math.cos(carHeading) * camDist
    );
    camera.lookAt(playerCar.position.x, 1.7, playerCar.position.z);
  } else if (mode === 'city' && player) {
    const speed = ART.player.speed;""")

# remove the old duplicate movers/peds animation from the walking branch
rep("""    for (const m of movers) {
      m.t += dt * m.speed * m.dir;
      if (m.t > 1.1) m.t = -1.1;
      if (m.t < -1.1) m.t = 1.1;
      const pos = m.t * GRID * CELL * 1.1;
      if (m.axis === 'x') m.mesh.position.set(pos, 0, m.lane);
      else m.mesh.position.set(m.lane, 0, pos);
    }
    for (const p of peds) {
      p.phase += dt * p.speed;
      p.mesh.position.z += Math.sin(p.phase) * 0.02;
      p.mesh.position.x += Math.cos(p.phase * 0.7) * 0.03;
      p.mesh.rotation.y = Math.cos(p.phase * 0.7);
    }

    let best = null""",
"""    // walking up to the car offers a drive
    const dCar = playerCar ? Math.hypot(player.position.x - playerCar.position.x, player.position.z - playerCar.position.z) : 99;
    const nc = dCar < ART.drive.reach;
    if (nc !== nearCar) { nearCar = nc; if (onCar) onCar(nearCar ? 'near' : null); }

    let best = null""")

# --- carToggle + current()
rep("export function exit() {",
"""export function carToggle() {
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

export function exit() {""")

rep("export function current() { return { quality, timeOfDay: tod, mode, insideId, nearId, fps: fpsShown, degraded }; }",
    "export function current() { return { quality, timeOfDay: tod, mode, insideId, nearId, nearCar, carSpeed: Math.round(carSpeed * 3.6), fps: fpsShown, degraded }; }")

# entering a building must not fight the car
rep("""export function enter(id) {""", """export function enter(id) {
  if (mode === 'drive') return false;""")

open(p, 'w').write(s)
print('3d ok')

# ---------------- app.js: car prompt + action
p = 'public/app.js'
s = open(p).read()
def rep2(a, b):
    global s
    assert a in s, 'MISS2 ' + a[:70]
    s = s.replace(a, b, 1)
rep2("""    <div id="nearBox" class="prompt" style="display:none"></div>""",
     """    <div id="nearBox" class="prompt" style="display:none"></div>
    <div id="carBox" class="prompt" style="display:none;bottom:64px"></div>""")
rep2("""    onNear: (id, o) => {""",
     """    onCar: (st) => {
      const box = document.getElementById('carBox');
      if (!box) return;
      if (st === 'near') {
        box.innerHTML = `العربية واقفة هنا <button data-act="car">اركب</button>`;
        box.style.display = 'block';
      } else if (st === 'in') {
        box.innerHTML = `سايق <span class="mut">· WASD أو الأسهم · <b>E</b> تنزل</span> <button data-act="car">انزل</button>`;
        box.style.display = 'block';
      } else box.style.display = 'none';
    },
    onNear: (id, o) => {""")
rep2("""    case 'exit3d': {""",
     """    case 'car': { if (window.EBNY3D) window.EBNY3D.carToggle(); return; }
    case 'exit3d': {""")
open(p, 'w').write(s)
print('app ok')
