// CELL 2027 - playable character module (Steve).
//
// Original procedural implementation. Movement patterns (camera-relative
// WASD, smoothed third-person orbit camera that pulls in against walls,
// kinematic capsule-vs-AABB sliding) follow the general approach used by
// MIT-licensed Three.js explorable-character projects such as Neon City
// (ma67-ex/Neon-City, MIT) and Ocean Drive (StarKnightt/ocean-drive, MIT).
// No code or assets were copied from those projects; Steve is built from
// Three.js primitives here. Three.js itself is MIT (vendored locally).
// Fully offline: no network requests, no external assets.
//
// Usage:
//   import { createPlayer } from './player.js';
//   const player = createPlayer(THREE, scene, colliders, {
//     camera,                       // optional; one is created if omitted
//     canvas,                       // optional drag surface (else window)
//     spawn: [0, 0, 1.2],           // optional start position (metres)
//     interactives: [               // optional; see formats below
//       { id: 'bricks', label: 'Search the loose bricks',
//         position: [2.4, 0.8, -1.4], radius: 1.7,
//         onInteract: (item, player) => { /* open the puzzle */ } },
//     ],
//     onInteract: (item, player) => {},
//   });
//   // Per frame:
//   player.update(dt, input);       // input optional, see below
//
// Colliders accept any mix of:
//   THREE.Box3
//   { min: [x,y,z] | Vector3-like, max: [x,y,z] | Vector3-like }
//   { x, z, w, d, y?, h? }                    (centre + footprint)
//   { center: [x,y,z], size: [w,h,d] }
//   { position: [x,y,z], size: [w,h,d] }
//   THREE.Object3D                            (its world AABB is used)
// A collider may also be interactive: add { interactive: true, id, label,
// onInteract } and it doubles as an interactable at its centre.
//
// Input (all fields optional; merged with the built-in keyboard/drag
// listeners unless input.useKeyboard === false / usePointer === false):
//   { forward, back, left, right, sprint, interact }   booleans
//   { KeyW: true, ... } or { keys: Set|Array of codes }
//   { moveX, moveZ } or { joystick: { x, y } }         analog, -1..1
//   { lookDX, lookDY }                                 drag deltas in px
//   { cameraYaw, cameraPitch }                         absolute orbit angles
// Built-in controls: WASD / arrows move, Shift sprints, E interacts,
// mouse or touch drag orbits the camera, wheel zooms. Keys are ignored
// while typing in an input/textarea so puzzle terminals keep working.
//
// Returns { group, update(dt, input), position, camera, velocity,
//   nearestInteractive, setPosition, setColliders, setInteractives,
//   setCamera, dispose }. `position` is the live group.position vector.

const PALETTE = {
  ink: 0x05070a, mint: 0x2ee6c8, violet: 0x8b5cf6,
  alarm: 0xff2e88, paper: 0xe8f6f3,
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
// Frame-rate independent exponential smoothing factor.
const damp = (dt, rate) => 1 - Math.exp(-rate * dt);
// Shortest signed angle from a to b, in [-PI, PI].
function angleDelta(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
const isTypingTarget = el => !!el && (
  el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' ||
  el.tagName === 'SELECT' || el.isContentEditable);

export function createPlayer(THREE, scene, colliders = [], options = {}) {
  const opts = Object.assign({
    spawn: [0, 0, 1.2],
    facing: Math.PI,            // model faces +Z; PI faces -Z (into the cell)
    radius: 0.32,               // collision capsule radius (metres)
    height: 1.78,
    walkSpeed: 2.35,            // m/s, tuned for a small escape room
    sprintSpeed: 3.6,
    acceleration: 14,           // m/s^2 smoothing toward target velocity
    turnRate: 11,               // facing lerp rate (1/s)
    cameraDistance: 3.4,
    cameraMinDistance: 1.7,
    cameraMaxDistance: 5.6,
    cameraHeight: 1.62,         // look-at height above the floor
    cameraYaw: 0,               // 0 = camera behind Steve, looking -Z
    cameraPitch: 0.34,
    cameraLerp: 7.5,            // orbit smoothing rate (1/s)
    interactRadius: 1.65,
    prompt: true,               // show the "[E] ..." DOM prompt
    bounds: null,               // optional { minX, maxX, minZ, maxZ }
  }, options);

  /* ---------------- Steve: procedural model, facing +Z ---------------- */
  const std = (color, o = {}) => new THREE.MeshStandardMaterial(
    Object.assign({ color, roughness: 0.78, metalness: 0.06 }, o));
  const MAT = {
    hoodie: std(0x161c26, { roughness: 0.92 }),          // dark hoodie
    hoodieDark: std(0x0d1219, { roughness: 0.95 }),
    hoodieTrim: std(0x232f42, { roughness: 0.88 }),
    jeans: std(0x1b2a44, { roughness: 0.9 }),
    jeansDark: std(0x131f33, { roughness: 0.92 }),
    skin: std(0xd9a37e, { roughness: 0.62 }),
    hair: std(0x4a2e1c, { roughness: 0.85 }),            // brown hair
    hairDark: std(0x38220f, { roughness: 0.9 }),
    shoe: std(0x10151f, { roughness: 0.55, metalness: 0.15 }),
    sole: std(0xe8f6f3, { roughness: 0.6 }),
    dark: std(0x0a0d12, { roughness: 0.5 }),
    mintGlow: std(0x0a2a26, {
      emissive: PALETTE.mint, emissiveIntensity: 2.6, roughness: 0.35,
    }),
    violetGlow: std(0x1c1033, {
      emissive: PALETTE.violet, emissiveIntensity: 1.5, roughness: 0.4,
    }),
  };

  const group = new THREE.Group();
  group.name = 'Steve';
  const body = new THREE.Group();       // bob / lean live here, not on group
  group.add(body);

  function add(parent, geo, mat, x = 0, y = 0, z = 0, o = {}) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (o.rx) m.rotation.x = o.rx;
    if (o.ry) m.rotation.y = o.ry;
    if (o.rz) m.rotation.z = o.rz;
    if (o.s) m.scale.set(o.s[0], o.s[1], o.s[2]);
    m.castShadow = o.cast !== false;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  const box = (p, mat, w, h, d, x, y, z, o) =>
    add(p, new THREE.BoxGeometry(w, h, d), mat, x, y, z, o);
  const ball = (p, mat, r, x, y, z, o = {}) =>
    add(p, new THREE.SphereGeometry(r, o.seg || 24, 18), mat, x, y, z, o);
  const capsule = (p, mat, r, len, x, y, z, o) =>
    add(p, new THREE.CapsuleGeometry(r, len, 6, 14), mat, x, y, z, o);
  const cyl = (p, mat, r1, r2, h, x, y, z, o = {}) =>
    add(p, new THREE.CylinderGeometry(r1, r2, h, o.seg || 20), mat, x, y, z, o);
  const torus = (p, mat, r, tube, x, y, z, o = {}) =>
    add(p, new THREE.TorusGeometry(r, tube, 10, 36, o.arc || Math.PI * 2), mat, x, y, z, o);

  // Soft contact shadow so Steve stays grounded on any floor material.
  const blob = add(group, new THREE.CircleGeometry(0.34, 28),
    new THREE.MeshBasicMaterial({
      color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false,
    }), 0, 0.012, 0, { rx: -Math.PI / 2, cast: false });
  blob.renderOrder = 1;
  // Faint mint ring underfoot: reads as Kora's tracking marker in the dark.
  const ring = torus(group, MAT.mintGlow, 0.3, 0.008, 0, 0.02, 0,
    { rx: Math.PI / 2, cast: false });
  ring.material = MAT.mintGlow.clone();
  ring.material.emissiveIntensity = 0.9;
  ring.material.transparent = true;
  ring.material.opacity = 0.55;

  /* Legs: hip pivot -> thigh -> knee pivot -> shin -> sneaker. */
  function buildLeg(side) { // side: -1 left, +1 right
    const hip = new THREE.Group();
    hip.position.set(0.115 * side, 0.96, 0);
    body.add(hip);
    capsule(hip, MAT.jeans, 0.088, 0.26, 0, -0.21, 0, { s: [1, 1, 1.12] });
    box(hip, MAT.jeansDark, 0.1, 0.13, 0.03, 0.02 * side, -0.1, 0.085); // pocket
    const knee = new THREE.Group();
    knee.position.set(0, -0.44, 0);
    hip.add(knee);
    ball(knee, MAT.jeans, 0.075, 0, 0, 0.01);
    capsule(knee, MAT.jeansDark, 0.066, 0.24, 0, -0.2, -0.005);
    cyl(knee, MAT.jeans, 0.072, 0.078, 0.07, 0, -0.4, 0);              // cuff
    const shoe = new THREE.Group();
    shoe.position.set(0, -0.465, 0.045);
    knee.add(shoe);
    box(shoe, MAT.sole, 0.125, 0.035, 0.31, 0, 0.018, 0.02);           // sole
    box(shoe, MAT.mintGlow, 0.13, 0.012, 0.31, 0, 0.042, 0.02, { cast: false });
    ball(shoe, MAT.shoe, 0.085, 0, 0.075, 0.1, { s: [0.78, 0.62, 1.25] }); // toe
    box(shoe, MAT.shoe, 0.12, 0.1, 0.19, 0, 0.085, -0.045, { rx: 0.1 });
    for (let i = 0; i < 3; i++)                                        // laces
      box(shoe, MAT.sole, 0.085, 0.012, 0.02, 0, 0.125 - i * 0.012, 0.055 - i * 0.045,
        { rx: -0.5, cast: false });
    box(shoe, MAT.violetGlow, 0.02, 0.05, 0.012, 0, 0.08, -0.145, { cast: false });
    return { hip, knee, shoe };
  }
  const legL = buildLeg(-1);
  const legR = buildLeg(1);

  /* Torso: hips, tapered hoodie, kangaroo pocket, zipper, drawstrings. */
  const torso = new THREE.Group();
  torso.position.y = 0.94;
  body.add(torso);
  ball(torso, MAT.jeans, 0.19, 0, 0.03, 0, { s: [1.08, 0.72, 0.86] }); // hips
  box(torso, MAT.dark, 0.34, 0.055, 0.25, 0, 0.1, 0);                  // belt
  box(torso, MAT.mintGlow, 0.07, 0.035, 0.015, 0, 0.1, 0.13, { cast: false });
  const chest = capsule(torso, MAT.hoodie, 0.215, 0.3, 0, 0.36, 0,
    { s: [1.14, 1, 0.82] });
  chest.name = 'hoodie';
  ball(torso, MAT.hoodie, 0.2, 0, 0.56, 0, { s: [1.28, 0.62, 0.88] }); // shoulders
  cyl(torso, MAT.hoodieDark, 0.235, 0.255, 0.12, 0, 0.13, 0, { s: [1, 1, 0.8] }); // hem
  box(torso, MAT.hoodieDark, 0.27, 0.17, 0.055, 0, 0.2, 0.165, { rx: -0.08 });   // pocket
  box(torso, MAT.hoodieTrim, 0.29, 0.025, 0.06, 0, 0.29, 0.17, { rx: -0.08 });
  box(torso, MAT.dark, 0.022, 0.46, 0.014, 0, 0.42, 0.182, { cast: false });     // zipper
  for (let i = 0; i < 6; i++)
    box(torso, MAT.mintGlow, 0.03, 0.012, 0.01, 0, 0.24 + i * 0.075, 0.19,
      { cast: false });
  // Small mint diamond logo on the chest, violet seam across the back.
  add(torso, new THREE.OctahedronGeometry(0.032), MAT.mintGlow,
    -0.13, 0.52, 0.175, { s: [1, 1.35, 0.35], cast: false });
  box(torso, MAT.violetGlow, 0.3, 0.018, 0.012, 0, 0.5, -0.185, { cast: false });
  // Hood resting behind the neck, with its rim.
  const hood = ball(torso, MAT.hoodie, 0.17, 0, 0.55, -0.13,
    { s: [1.05, 0.95, 0.72] });
  torus(torso, MAT.hoodieTrim, 0.145, 0.032, 0, 0.59, -0.075,
    { rx: 0.55, s: [1, 1.15, 1] });
  // Drawstrings with mint tips.
  const strings = [];
  for (const side of [-1, 1]) {
    const s = new THREE.Group();
    s.position.set(0.055 * side, 0.56, 0.165);
    torso.add(s);
    capsule(s, MAT.sole, 0.011, 0.13, 0, -0.08, 0.01, { rz: 0.08 * side });
    ball(s, MAT.mintGlow, 0.018, 0.012 * side, -0.165, 0.015, { cast: false });
    strings.push(s);
  }

  /* Arms: shoulder pivot -> sleeve -> elbow pivot -> forearm -> hand. */
  function buildArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(0.265 * side, 0.55, 0);
    shoulder.rotation.z = 0.1 * side;      // relaxed A-pose
    torso.add(shoulder);
    ball(shoulder, MAT.hoodie, 0.095, 0, 0.01, 0);
    capsule(shoulder, MAT.hoodie, 0.078, 0.2, 0.012 * side, -0.17, 0);
    box(shoulder, MAT.violetGlow, 0.02, 0.2, 0.02, 0.082 * side, -0.17, 0,
      { cast: false });                    // violet sleeve stripe
    const elbow = new THREE.Group();
    elbow.position.set(0.02 * side, -0.33, 0);
    shoulder.add(elbow);
    ball(elbow, MAT.hoodie, 0.068, 0, 0, 0);
    capsule(elbow, MAT.hoodieDark, 0.062, 0.18, 0, -0.15, 0.005);
    cyl(elbow, MAT.hoodieTrim, 0.066, 0.07, 0.06, 0, -0.285, 0.008);   // cuff
    const hand = new THREE.Group();
    hand.position.set(0, -0.33, 0.01);
    elbow.add(hand);
    ball(hand, MAT.skin, 0.055, 0, -0.03, 0, { s: [0.82, 1.15, 0.95] });
    for (let i = 0; i < 4; i++)            // fingers
      capsule(hand, MAT.skin, 0.013, 0.045, -0.033 + i * 0.022, -0.105, 0.008,
        { rx: 0.25 });
    capsule(hand, MAT.skin, 0.014, 0.04, -0.052 * side, -0.055, 0.03,
      { rz: 0.7 * side });                 // thumb
    return { shoulder, elbow, hand, side };
  }
  const armL = buildArm(-1);
  const armR = buildArm(1);

  /* Head: face, brown hair, glowing mint earpiece (Kora's link). */
  const head = new THREE.Group();
  head.position.set(0, 0.57, 0.01);        // neck pivot, torso-local
  torso.add(head);
  cyl(head, MAT.skin, 0.055, 0.065, 0.11, 0, -0.02, 0);                // neck
  torus(head, MAT.hoodieTrim, 0.085, 0.028, 0, 0.015, 0, { rx: Math.PI / 2.25 });
  ball(head, MAT.skin, 0.145, 0, 0.13, 0, { s: [0.92, 1.08, 0.98] });  // skull
  ball(head, MAT.skin, 0.1, 0, 0.035, 0.045, { s: [0.95, 0.8, 0.9] }); // jaw
  capsule(head, MAT.skin, 0.02, 0.035, 0, 0.115, 0.145, { rx: 0.5 });  // nose
  for (const side of [-1, 1]) {
    ball(head, MAT.skin, 0.032, 0.135 * side, 0.13, 0, { s: [0.45, 0.8, 0.65] }); // ear
    ball(head, MAT.dark, 0.016, 0.052 * side, 0.155, 0.128, { cast: false });     // eye
    ball(head, MAT.mintGlow, 0.005, 0.058 * side, 0.162, 0.141, { cast: false });
    capsule(head, MAT.hairDark, 0.011, 0.045, 0.055 * side, 0.195, 0.128,
      { rz: Math.PI / 2 - 0.18 * side, cast: false });                 // brow
    ball(head, std(0xb97f5c, { roughness: 0.7 }), 0.028, 0.082 * side, 0.085, 0.105,
      { s: [1, 0.7, 0.5], cast: false });                              // cheek shade
  }
  box(head, std(0x8a5a44, { roughness: 0.7 }), 0.055, 0.011, 0.012, 0, 0.045, 0.128,
    { cast: false });                                                  // mouth
  // Hair: swept cap, fringe strands, sideburns, back volume.
  const hairCap = add(head,
    new THREE.SphereGeometry(0.156, 28, 18, 0, Math.PI * 2, 0, 1.32),
    MAT.hair, 0, 0.14, -0.018, { rx: -0.42, s: [0.96, 1.05, 1.02] });
  hairCap.name = 'hair';
  ball(head, MAT.hair, 0.14, 0, 0.16, -0.055, { s: [0.98, 1.02, 0.9] });
  for (let i = 0; i < 5; i++) {            // fringe, swept to Steve's left
    const x = -0.095 + i * 0.048;
    capsule(head, i % 2 ? MAT.hairDark : MAT.hair, 0.026, 0.075,
      x, 0.245 - Math.abs(i - 2) * 0.012, 0.108,
      { rx: 0.85, rz: 0.55 - i * 0.1 });
  }
  for (const side of [-1, 1]) {
    capsule(head, MAT.hair, 0.03, 0.09, 0.128 * side, 0.17, 0.045,
      { rz: 0.12 * side });                // side hair
    box(head, MAT.hairDark, 0.025, 0.09, 0.04, 0.125 * side, 0.09, 0.07); // sideburn
  }
  capsule(head, MAT.hair, 0.032, 0.08, 0.03, 0.265, -0.02, { rz: -0.5, rx: -0.3 }); // cowlick
  // Earpiece on the right ear: mint core, halo ring, tiny real light.
  const earpiece = new THREE.Group();
  earpiece.position.set(0.15, 0.135, 0.01);
  head.add(earpiece);
  ball(earpiece, MAT.dark, 0.026, 0, 0, 0, { s: [0.6, 1, 1] });
  const earCore = ball(earpiece, MAT.mintGlow, 0.016, 0.014, 0, 0, { cast: false });
  const earRing = torus(earpiece, MAT.mintGlow, 0.034, 0.005, 0.012, 0, 0,
    { ry: Math.PI / 2, cast: false });
  earRing.material = MAT.mintGlow.clone();
  earRing.material.transparent = true;
  const earLight = new THREE.PointLight(PALETTE.mint, 0.55, 0.9, 2);
  earLight.position.set(0.08, 0.02, 0.05);
  earpiece.add(earLight);

  group.position.fromArray(opts.spawn);
  group.rotation.y = opts.facing;
  if (scene) scene.add(group);

  /* ---------------- colliders & interactives ---------------- */
  const toVec3 = v => Array.isArray(v)
    ? new THREE.Vector3(v[0] || 0, v[1] || 0, v[2] || 0)
    : new THREE.Vector3(v.x || 0, v.y || 0, v.z || 0);

  function normalizeCollider(c) {
    if (!c) return null;
    let box3 = null;
    if (c.isBox3) box3 = c.clone();
    else if (c.isObject3D) box3 = new THREE.Box3().setFromObject(c);
    else if (c.min && c.max) box3 = new THREE.Box3(toVec3(c.min), toVec3(c.max));
    else if ((c.center || c.position) && c.size) {
      const centre = toVec3(c.center || c.position);
      const size = toVec3(c.size);
      box3 = new THREE.Box3(
        centre.clone().sub(size.clone().multiplyScalar(0.5)),
        centre.clone().add(size.clone().multiplyScalar(0.5)));
    } else if (typeof c.x === 'number' && typeof c.z === 'number') {
      const w = c.w ?? c.width ?? 1, d = c.d ?? c.depth ?? 1;
      const h = c.h ?? c.height ?? 3, y = c.y ?? h / 2;
      box3 = new THREE.Box3(
        new THREE.Vector3(c.x - w / 2, y - h / 2, c.z - d / 2),
        new THREE.Vector3(c.x + w / 2, y + h / 2, c.z + d / 2));
    }
    if (!box3 || box3.isEmpty()) return null;
    return { box: box3, source: c };
  }

  function normalizeInteractive(item, fallbackBox) {
    if (!item) return null;
    let pos = null;
    if (item.position) pos = toVec3(item.position);
    else if (item.isObject3D) pos = item.getWorldPosition(new THREE.Vector3());
    else if (typeof item.x === 'number') pos = new THREE.Vector3(item.x, item.y || 0, item.z || 0);
    else if (fallbackBox) pos = fallbackBox.getCenter(new THREE.Vector3());
    if (!pos) return null;
    return {
      id: item.id || item.name || 'interact',
      label: item.label || item.prompt || 'Interact',
      position: pos,
      radius: item.radius ?? item.range ?? opts.interactRadius,
      onInteract: item.onInteract || item.action || null,
      source: item,
      enabled: item.enabled !== false,
    };
  }

  let solids = [];
  let interactives = [];
  function setColliders(list = []) {
    solids = [];
    const fromColliders = [];
    for (const c of list || []) {
      const n = normalizeCollider(c);
      if (!n) continue;
      solids.push(n);
      if (c.interactive || c.onInteract || c.label) {
        const it = normalizeInteractive(c, n.box);
        if (it) fromColliders.push(it);
      }
    }
    // Keep explicitly-set interactives; refresh collider-derived ones.
    interactives = interactives.filter(i => !i.fromCollider)
      .concat(fromColliders.map(i => Object.assign(i, { fromCollider: true })));
  }
  function setInteractives(list = []) {
    const explicit = (list || []).map(i => normalizeInteractive(i)).filter(Boolean);
    interactives = interactives.filter(i => i.fromCollider).concat(explicit);
  }
  setColliders(colliders);
  if (options.interactives) setInteractives(options.interactives);

  /* ---------------- camera ---------------- */
  let camera = options.camera || null;
  if (!camera) {
    camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.05, 120);
  }
  let camYaw = opts.cameraYaw, camPitch = clamp(opts.cameraPitch, -0.08, 1.05);
  let targetYaw = camYaw, targetPitch = camPitch;
  let camDistance = opts.cameraDistance, targetDistance = camDistance;
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  let cameraReady = false;

  function desiredCamera(out) {
    const headPos = group.position.clone();
    headPos.y += opts.cameraHeight;
    const horiz = Math.cos(camPitch) * camDistance;
    out.set(
      headPos.x + Math.sin(camYaw) * horiz,
      headPos.y + Math.sin(camPitch) * camDistance,
      headPos.z + Math.cos(camYaw) * horiz);
    return headPos;
  }
  // Pull the camera in when a wall sits between it and Steve's head, so
  // orbiting inside a small cell never clips through the bars or walls.
  function pullInCamera(headPos, desired) {
    const dir = desired.clone().sub(headPos);
    const full = dir.length();
    if (full < 0.001) return desired;
    dir.divideScalar(full);
    let allowed = full;
    for (const { box: b } of solids) {
      // Slab test of the head->camera segment against the AABB.
      let tMin = 0, tMax = full, hit = true;
      for (const axis of ['x', 'y', 'z']) {
        const o = headPos[axis], d = dir[axis];
        if (Math.abs(d) < 1e-8) {
          if (o < b.min[axis] || o > b.max[axis]) { hit = false; break; }
        } else {
          let t1 = (b.min[axis] - o) / d, t2 = (b.max[axis] - o) / d;
          if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
          tMin = Math.max(tMin, t1);
          tMax = Math.min(tMax, t2);
          if (tMin > tMax) { hit = false; break; }
        }
      }
      if (hit && tMin > 0.12) allowed = Math.min(allowed, tMin - 0.08);
    }
    allowed = Math.max(allowed, 0.35);
    return headPos.clone().add(dir.multiplyScalar(allowed));
  }

  /* ---------------- built-in keyboard / pointer input ---------------- */
  const held = new Set();
  let interactQueued = false;
  let dragDX = 0, dragDY = 0, wheelDelta = 0;
  const hasWindow = typeof window !== 'undefined' && typeof document !== 'undefined';
  const dragSurface = options.canvas || options.domElement ||
    (hasWindow ? window : null);
  let dragging = false, lastPX = 0, lastPY = 0, activePointer = null;

  const onKeyDown = e => {
    if (isTypingTarget(e.target) || isTypingTarget(document.activeElement)) return;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown',
      'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      // Keep the page from scrolling while Steve is being driven; puzzle
      // modals use buttons/inputs, which are handled above.
      if (options.preventKeyDefault !== false) e.preventDefault();
    }
    if (e.code === 'KeyE' && !e.repeat) interactQueued = true;
    held.add(e.code);
  };
  const onKeyUp = e => held.delete(e.code);
  const onBlur = () => { held.clear(); dragging = false; };
  const onPointerDown = e => {
    if (activePointer !== null) return;
    if (e.target && e.target.closest &&
      e.target.closest('button, input, textarea, select, a, .modal')) return;
    dragging = true;
    activePointer = e.pointerId;
    lastPX = e.clientX; lastPY = e.clientY;
  };
  const onPointerMove = e => {
    if (!dragging || e.pointerId !== activePointer) return;
    dragDX += e.clientX - lastPX;
    dragDY += e.clientY - lastPY;
    lastPX = e.clientX; lastPY = e.clientY;
  };
  const onPointerUp = e => {
    if (e.pointerId === activePointer) { dragging = false; activePointer = null; }
  };
  const onWheel = e => { wheelDelta += e.deltaY; };

  if (hasWindow && options.listen !== false) {
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    if (dragSurface) {
      dragSurface.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerUp);
      if (options.canvas || options.domElement) {
        dragSurface.addEventListener('wheel', onWheel, { passive: true });
      }
    }
  }

  /* ---------------- interact prompt (DOM, optional) ---------------- */
  let promptEl = options.promptElement || null;
  let ownsPrompt = false;
  if (!promptEl && opts.prompt && hasWindow) {
    promptEl = document.createElement('div');
    promptEl.className = 'cell2027-interact-prompt';
    promptEl.setAttribute('aria-live', 'polite');
    Object.assign(promptEl.style, {
      position: 'fixed', left: '50%', bottom: '118px',
      transform: 'translateX(-50%) translateY(6px)',
      zIndex: '45', pointerEvents: 'none', opacity: '0',
      transition: 'opacity .16s ease, transform .16s ease',
      background: 'linear-gradient(160deg, rgba(46,230,200,.14), rgba(5,7,10,.88) 45%, rgba(139,92,246,.14))',
      border: '1px solid #2EE6C8', color: '#E8F6F3',
      padding: '10px 16px', font: '700 13px ui-monospace, Menlo, Consolas, monospace',
      letterSpacing: '1.5px', textShadow: '0 0 8px rgba(46,230,200,.8)',
      boxShadow: '0 0 22px rgba(46,230,200,.35)',
      clipPath: 'polygon(0 0, calc(100% - 12px) 0, 100% 12px, 100% 100%, 12px 100%, 0 calc(100% - 12px))',
      whiteSpace: 'nowrap', maxWidth: '92vw', overflow: 'hidden',
      textOverflow: 'ellipsis',
    });
    (options.promptParent || document.body).appendChild(promptEl);
    ownsPrompt = true;
  }
  let promptText = '';
  function setPrompt(item) {
    if (!promptEl) return;
    const text = item ? `[E]  ${item.label}` : '';
    if (text !== promptText) {
      promptText = text;
      promptEl.textContent = text;
    }
    promptEl.style.opacity = item ? '1' : '0';
    promptEl.style.transform = item
      ? 'translateX(-50%) translateY(0)'
      : 'translateX(-50%) translateY(6px)';
  }

  /* ---------------- movement & collision ---------------- */
  const velocity = new THREE.Vector3();
  let facing = opts.facing;
  let walkPhase = 0;
  let speedNow = 0;
  let elapsed = 0;
  let nearest = null;
  let interactWasDown = false;

  function collidesAt(x, z) {
    const r = opts.radius;
    const feetY = group.position.y, headY = feetY + opts.height;
    for (const { box: b } of solids) {
      if (b.max.y <= feetY + 0.25 || b.min.y >= headY - 0.1) continue;
      const cx = clamp(x, b.min.x, b.max.x);
      const cz = clamp(z, b.min.z, b.max.z);
      const dx = x - cx, dz = z - cz;
      if (dx * dx + dz * dz < r * r) return b;
    }
    return null;
  }
  // Axis-separated move: hitting a wall slides along it instead of sticking.
  function moveAxis(dx, dz) {
    if (dx !== 0) {
      const nx = group.position.x + dx;
      if (!collidesAt(nx, group.position.z)) group.position.x = nx;
      else velocity.x = 0;
    }
    if (dz !== 0) {
      const nz = group.position.z + dz;
      if (!collidesAt(group.position.x, nz)) group.position.z = nz;
      else velocity.z = 0;
    }
    if (opts.bounds) {
      const b = opts.bounds, r = opts.radius;
      group.position.x = clamp(group.position.x, b.minX + r, b.maxX - r);
      group.position.z = clamp(group.position.z, b.minZ + r, b.maxZ - r);
    }
  }
  // If a spawn/teleport lands inside a solid, push out along the
  // smallest XZ penetration so Steve never starts stuck in furniture.
  function depenetrate() {
    const b = collidesAt(group.position.x, group.position.z);
    if (!b) return;
    const r = opts.radius, p = group.position;
    const pushes = [
      { d: (p.x - (b.min.x - r)), x: b.min.x - r, z: p.z },
      { d: ((b.max.x + r) - p.x), x: b.max.x + r, z: p.z },
      { d: (p.z - (b.min.z - r)), x: p.x, z: b.min.z - r },
      { d: ((b.max.z + r) - p.z), x: p.x, z: b.max.z + r },
    ].sort((a, c) => a.d - c.d);
    for (const push of pushes) {
      if (!collidesAt(push.x, push.z)) { p.x = push.x; p.z = push.z; return; }
    }
  }
  depenetrate();

  function readInput(input) {
    const out = { x: 0, z: 0, sprint: false, interact: false };
    const useKeys = !input || input.useKeyboard !== false;
    const typing = hasWindow && isTypingTarget(document.activeElement);
    if (useKeys && !typing) {
      if (held.has('KeyW') || held.has('ArrowUp')) out.z += 1;
      if (held.has('KeyS') || held.has('ArrowDown')) out.z -= 1;
      if (held.has('KeyD') || held.has('ArrowRight')) out.x += 1;
      if (held.has('KeyA') || held.has('ArrowLeft')) out.x -= 1;
      if (held.has('ShiftLeft') || held.has('ShiftRight')) out.sprint = true;
    }
    if (input) {
      if (input.forward) out.z += 1;
      if (input.back || input.backward) out.z -= 1;
      if (input.right) out.x += 1;
      if (input.left) out.x -= 1;
      if (input.KeyW || input.w) out.z += 1;
      if (input.KeyS || input.s) out.z -= 1;
      if (input.KeyD || input.d) out.x += 1;
      if (input.KeyA || input.a) out.x -= 1;
      const keys = input.keys;
      if (keys) {
        const has = k => (typeof keys.has === 'function' ? keys.has(k) : keys.includes(k));
        if (has('KeyW') || has('ArrowUp')) out.z += 1;
        if (has('KeyS') || has('ArrowDown')) out.z -= 1;
        if (has('KeyD') || has('ArrowRight')) out.x += 1;
        if (has('KeyA') || has('ArrowLeft')) out.x -= 1;
        if (has('ShiftLeft') || has('ShiftRight')) out.sprint = true;
        if (has('KeyE')) out.interact = true;
      }
      if (typeof input.moveX === 'number') out.x += input.moveX;
      if (typeof input.moveZ === 'number') out.z += input.moveZ;
      if (input.joystick) {
        out.x += input.joystick.x || 0;
        out.z += -(input.joystick.y || 0);   // stick up = forward
      }
      if (input.sprint || input.shift) out.sprint = true;
      if (input.interact || input.KeyE || input.e) out.interact = true;
      if (typeof input.cameraYaw === 'number') targetYaw = input.cameraYaw;
      if (typeof input.cameraPitch === 'number') {
        targetPitch = clamp(input.cameraPitch, -0.08, 1.05);
      }
      if (typeof input.lookDX === 'number') targetYaw -= input.lookDX * 0.0052;
      if (typeof input.lookDY === 'number') {
        targetPitch = clamp(targetPitch + input.lookDY * 0.0042, -0.08, 1.05);
      }
    }
    if (!input || input.usePointer !== false) {
      if (dragDX || dragDY) {
        targetYaw -= dragDX * 0.0052;
        targetPitch = clamp(targetPitch + dragDY * 0.0042, -0.08, 1.05);
        dragDX = 0; dragDY = 0;
      }
      if (wheelDelta) {
        targetDistance = clamp(targetDistance + wheelDelta * 0.0035,
          opts.cameraMinDistance, opts.cameraMaxDistance);
        wheelDelta = 0;
      }
    }
    const len = Math.hypot(out.x, out.z);
    if (len > 1) { out.x /= len; out.z /= len; }
    out.magnitude = Math.min(1, len);
    return out;
  }

  /* ---------------- procedural walk / idle animation ---------------- */
  function animate(dt, moving, sprinting) {
    const speedRatio = clamp(speedNow / opts.walkSpeed, 0, 1.6);
    if (moving) walkPhase += dt * (sprinting ? 11.5 : 8.6) * Math.max(0.45, speedRatio);
    const swing = Math.sin(walkPhase);
    const swingB = Math.sin(walkPhase + Math.PI);
    const amp = moving ? clamp(speedRatio, 0.35, 1.25) : 0;
    const blend = damp(dt, moving ? 14 : 8);
    const set = (obj, prop, target) => {
      obj[prop] = lerp(obj[prop], target, blend);
    };
    // Legs swing opposite; knees bend most while the leg swings forward.
    set(legL.hip.rotation, 'x', swing * 0.62 * amp);
    set(legR.hip.rotation, 'x', swingB * 0.62 * amp);
    set(legL.knee.rotation, 'x',
      (0.08 + Math.max(0, -Math.cos(walkPhase)) * 0.85) * amp);
    set(legR.knee.rotation, 'x',
      (0.08 + Math.max(0, Math.cos(walkPhase)) * 0.85) * amp);
    set(legL.shoe.rotation, 'x', -swing * 0.3 * amp);
    set(legR.shoe.rotation, 'x', -swingB * 0.3 * amp);
    // Arms counter-swing with a natural elbow bend; idle sway when still.
    const idleSway = Math.sin(elapsed * 1.6) * 0.035;
    set(armL.shoulder.rotation, 'x', swingB * 0.5 * amp + idleSway);
    set(armR.shoulder.rotation, 'x', swing * 0.5 * amp - idleSway);
    set(armL.shoulder.rotation, 'z', -0.1 - amp * 0.05);
    set(armR.shoulder.rotation, 'z', 0.1 + amp * 0.05);
    set(armL.elbow.rotation, 'x', -0.28 - amp * (0.35 + Math.max(0, swing) * 0.3));
    set(armR.elbow.rotation, 'x', -0.28 - amp * (0.35 + Math.max(0, swingB) * 0.3));
    // Bob twice per stride, lean into the run, breathe when idle.
    const bob = moving
      ? Math.abs(Math.cos(walkPhase)) * 0.045 * amp
      : Math.sin(elapsed * 1.7) * 0.008;
    body.position.y = lerp(body.position.y, bob, damp(dt, 18));
    set(body.rotation, 'x', amp * (sprinting ? 0.14 : 0.07));
    set(body.rotation, 'z', moving ? Math.sin(walkPhase) * 0.035 * amp : 0);
    set(torso.rotation, 'y', moving ? swing * 0.09 * amp : Math.sin(elapsed * 0.8) * 0.02);
    // Head stays fairly level, glancing slightly toward travel.
    set(head.rotation, 'x', -amp * 0.05 + Math.sin(elapsed * 1.3) * 0.015);
    set(head.rotation, 'y', moving ? -swing * 0.05 * amp : Math.sin(elapsed * 0.55) * 0.08);
    set(hood.rotation, 'x', amp * 0.12 + Math.sin(walkPhase * 2) * 0.03 * amp);
    strings.forEach((s, i) => {
      s.rotation.x = amp * (0.35 + Math.sin(walkPhase * 2 + i * 1.4) * 0.22);
      s.rotation.z = Math.sin(elapsed * 2.1 + i * 2) * 0.05;
    });
    // Kora's earpiece breathes mint; faster pulse while sprinting.
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * (sprinting && moving ? 9 : 3.2));
    earCore.material = MAT.mintGlow;
    earRing.material.emissiveIntensity = 0.7 + pulse * 2.1;
    earRing.scale.setScalar(1 + pulse * 0.16);
    earLight.intensity = 0.35 + pulse * 0.55;
    ring.material.opacity = 0.35 + pulse * 0.3;
    ring.scale.setScalar(1 + (moving ? Math.sin(walkPhase * 2) * 0.05 : pulse * 0.04));
  }

  /* ---------------- main update ---------------- */
  function update(dtRaw, input) {
    const dt = clamp(typeof dtRaw === 'number' ? dtRaw : 0.016, 0, 0.05);
    elapsed += dt;
    const cmd = readInput(input);

    // Smooth the orbit first: movement is relative to where the camera
    // actually is this frame, which keeps WASD predictable while turning.
    const orbitBlend = damp(dt, opts.cameraLerp);
    camYaw += angleDelta(camYaw, targetYaw) * orbitBlend;
    camPitch = lerp(camPitch, targetPitch, orbitBlend);
    camDistance = lerp(camDistance, targetDistance, orbitBlend);

    // Camera-relative wish direction on the floor plane.
    const fwdX = -Math.sin(camYaw), fwdZ = -Math.cos(camYaw);
    const rightX = Math.cos(camYaw), rightZ = -Math.sin(camYaw);
    const wishX = rightX * cmd.x + fwdX * cmd.z;
    const wishZ = rightZ * cmd.x + fwdZ * cmd.z;
    const topSpeed = (cmd.sprint ? opts.sprintSpeed : opts.walkSpeed) *
      cmd.magnitude;
    const accelBlend = damp(dt, opts.acceleration / Math.max(topSpeed, 0.001) * 2.2);
    velocity.x = lerp(velocity.x, wishX * topSpeed, accelBlend);
    velocity.z = lerp(velocity.z, wishZ * topSpeed, accelBlend);
    if (cmd.magnitude === 0 && Math.hypot(velocity.x, velocity.z) < 0.02) {
      velocity.x = 0; velocity.z = 0;
    }
    // Substep so a fast frame can never tunnel through a thin wall.
    const steps = Math.max(1, Math.ceil(dt / 0.016));
    for (let i = 0; i < steps; i++) {
      moveAxis(velocity.x * dt / steps, velocity.z * dt / steps);
    }
    speedNow = Math.hypot(velocity.x, velocity.z);
    const moving = speedNow > 0.12;

    if (moving) {
      const targetFacing = Math.atan2(velocity.x, velocity.z);
      facing += angleDelta(facing, targetFacing) * damp(dt, opts.turnRate);
      group.rotation.y = facing;
    }
    animate(dt, moving, cmd.sprint);

    // Nearest enabled interactive in range (XZ distance, forgiving in Y).
    nearest = null;
    let best = Infinity;
    for (const item of interactives) {
      if (!item.enabled) continue;
      const dx = item.position.x - group.position.x;
      const dz = item.position.z - group.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= item.radius && dist < best) { best = dist; nearest = item; }
    }
    setPrompt(nearest);
    const interactPressed = interactQueued || (cmd.interact && !interactWasDown);
    interactQueued = false;
    interactWasDown = cmd.interact;
    if (interactPressed && nearest) {
      const item = nearest;
      if (item.onInteract) item.onInteract(item, api);
      if (options.onInteract) options.onInteract(item, api);
      api.lastInteraction = item;
    }

    // Third-person camera: smoothed position, pulled in against walls.
    const desired = new THREE.Vector3();
    const headPos = desiredCamera(desired);
    const safe = pullInCamera(headPos, desired);
    if (!cameraReady) {
      camPos.copy(safe);
      camLook.copy(headPos);
      cameraReady = true;
    } else {
      const follow = damp(dt, 10);
      camPos.lerp(safe, follow);
      camLook.lerp(headPos, damp(dt, 14));
    }
    if (camera) {
      camera.position.copy(camPos);
      // Look slightly past Steve so he sits low-centre, room ahead visible.
      const lookTarget = camLook.clone();
      lookTarget.x += fwdX * 0.55;
      lookTarget.z += fwdZ * 0.55;
      lookTarget.y -= 0.08;
      camera.lookAt(lookTarget);
    }

    return {
      position: group.position,
      velocity,
      moving,
      speed: speedNow,
      sprinting: cmd.sprint && moving,
      nearestInteractive: nearest,
      prompt: nearest ? `[E]  ${nearest.label}` : null,
    };
  }

  const api = {
    group,
    camera,
    position: group.position,
    velocity,
    update,
    lastInteraction: null,
    get nearestInteractive() { return nearest; },
    get facing() { return facing; },
    get cameraYaw() { return camYaw; },
    get cameraPitch() { return camPitch; },
    setPosition(x, y, z) {
      if (Array.isArray(x)) group.position.fromArray(x);
      else if (x && typeof x === 'object') group.position.set(x.x || 0, x.y || 0, x.z || 0);
      else group.position.set(x || 0, y || 0, z || 0);
      velocity.set(0, 0, 0);
      depenetrate();
      cameraReady = false;
      return api;
    },
    setFacing(angle) {
      facing = angle;
      group.rotation.y = angle;
      return api;
    },
    setCamera(nextCamera, yaw, pitch) {
      camera = nextCamera;
      api.camera = nextCamera;
      if (typeof yaw === 'number') { camYaw = targetYaw = yaw; }
      if (typeof pitch === 'number') {
        camPitch = targetPitch = clamp(pitch, -0.08, 1.05);
      }
      cameraReady = false;
      return api;
    },
    setColliders(list) { setColliders(list); depenetrate(); return api; },
    setInteractives(list) { setInteractives(list); return api; },
    addInteractive(item) {
      const n = normalizeInteractive(item);
      if (n) interactives.push(n);
      return api;
    },
    dispose() {
      if (hasWindow && options.listen !== false) {
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', onBlur);
        if (dragSurface) {
          dragSurface.removeEventListener('pointerdown', onPointerDown);
          window.removeEventListener('pointermove', onPointerMove);
          window.removeEventListener('pointerup', onPointerUp);
          window.removeEventListener('pointercancel', onPointerUp);
          if (options.canvas || options.domElement) {
            dragSurface.removeEventListener('wheel', onWheel);
          }
        }
      }
      if (ownsPrompt && promptEl && promptEl.parentNode) {
        promptEl.parentNode.removeChild(promptEl);
      }
      if (group.parent) group.parent.remove(group);
      group.traverse(obj => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          (Array.isArray(obj.material) ? obj.material : [obj.material])
            .forEach(m => m.dispose());
        }
      });
    },
  };

  // Place the camera correctly on the very first rendered frame.
  update(0.016, { useKeyboard: false, usePointer: false });
  return api;
}

export default createPlayer;
