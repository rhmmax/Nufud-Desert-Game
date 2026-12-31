import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

// NUFUD — desert driving prototype with a simple, tunable vehicle dynamics model.
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xd9a766);
scene.fog = new THREE.Fog(0xd9a766, 55, 210);

const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.1, 350);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xffe4bd, 0x8a5834, 2));
const sun = new THREE.DirectionalLight(0xffefcf, 2.1);
sun.position.set(-35, 55, 25);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
scene.add(sun);

const sandMat = new THREE.MeshStandardMaterial({ color: 0xc78a4b, roughness: 1 });
function terrainHeight(x, z) {
  return 1.7 * Math.sin(x * 0.075 + Math.sin(z * 0.035)) * Math.cos(z * 0.065)
    + 0.65 * Math.sin(x * 0.17 + z * 0.09)
    + 0.25 * Math.cos(z * 0.22 - x * 0.11);
}
const terrainSize = 240, divisions = 140, vertices = [], indices = [];
for (let iz = 0; iz <= divisions; iz++) {
  for (let ix = 0; ix <= divisions; ix++) {
    const x = (ix / divisions - 0.5) * terrainSize;
    const z = (iz / divisions - 0.5) * terrainSize;
    vertices.push(x, terrainHeight(x, z), z);
    if (ix < divisions && iz < divisions) {
      const a = iz * (divisions + 1) + ix, b = a + 1;
      const c = a + divisions + 1, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
}
const groundGeo = new THREE.BufferGeometry();
groundGeo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
groundGeo.setIndex(indices);
groundGeo.computeVertexNormals();
const ground = new THREE.Mesh(groundGeo, sandMat);
ground.receiveShadow = true;
scene.add(ground);

// Vehicle body
const truck = new THREE.Group();
scene.add(truck);
const body = new THREE.Group();
truck.add(body);
const bodyMat = new THREE.MeshStandardMaterial({ color: 0xe9e9e4, roughness: 0.62 });
const darkMat = new THREE.MeshStandardMaterial({ color: 0x202329, roughness: 0.85 });
const glassMat = new THREE.MeshStandardMaterial({ color: 0x42606a, metalness: 0.2, roughness: 0.22 });
const trimMat = new THREE.MeshStandardMaterial({ color: 0x77736b, metalness: 0.25, roughness: 0.55 });
function cube(parent, material, x, y, z, sx, sy, sz) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}
cube(body, bodyMat, 0, 0.82, 0, 1.72, 0.55, 3.15);
cube(body, bodyMat, 0, 1.34, 0.48, 1.5, 0.72, 1.5);
cube(body, glassMat, 0, 1.4, 0.49, 1.52, 0.53, 1.43);
cube(body, darkMat, 0, 0.55, -1.3, 1.78, 0.2, 0.42);
cube(body, trimMat, 0, 0.75, 1.59, 1.72, 0.16, 0.12);

const wheelMeshes = [];
const wheelLocal = [
  { x: -0.9, z: -1.0 }, { x: 0.9, z: -1.0 },
  { x: -0.9, z: 1.05 }, { x: 0.9, z: 1.05 }
];
for (const p of wheelLocal) {
  const pivot = new THREE.Group();
  pivot.position.set(p.x, 0.42, p.z);
  body.add(pivot);
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.29, 20), darkMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  pivot.add(tire);
  wheelMeshes.push({ pivot, tire, front: p.z > 0 });
}

const flag = new THREE.Group();
const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 4, 8), trimMat);
pole.position.y = 2;
flag.add(pole);
cube(flag, new THREE.MeshStandardMaterial({ color: 0x27713d, side: THREE.DoubleSide }), 0.48, 3.45, 0, 0.95, 0.48, 0.04);
flag.position.set(7, terrainHeight(7, -34), -34);
scene.add(flag);

// Vehicle dynamics: velocity is split into forward and sideways components.
// Values are deliberately tuned for a forgiving arcade-style sand pickup.
const physics = {
  mass: 1750,
  engineForce: 10500,
  reverseForce: 4800,
  brakeForce: 14500,
  maxForwardSpeed: 31,
  maxReverseSpeed: 7,
  rollingResistance: 1.35,
  airDrag: 0.014,
  sandGrip: 2.1,
  handbrakeGrip: 0.48,
  steeringAtLowSpeed: 1.05,
  steeringAtHighSpeed: 0.52,
  wheelBase: 2.55
};
const state = {
  x: 0, z: 0, heading: 0,
  vx: 0, vz: 0,
  yawRate: 0,
  steer: 0,
  throttle: 0,
  brake: 0,
  handbrake: false,
  suspensionPhase: 0,
  bodyRoll: 0,
  bodyPitch: 0
};
truck.position.set(state.x, terrainHeight(state.x, state.z) + 0.3, state.z);

const controls = { left: false, right: false, gas: false, brake: false };
const keys = Object.create(null);
addEventListener('keydown', e => {
  keys[e.key.toLowerCase()] = true;
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(e.key.toLowerCase())) e.preventDefault();
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
function bindHold(id, key) {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener('pointerdown', e => {
    e.preventDefault();
    controls[key] = true;
    el.setPointerCapture(e.pointerId);
  });
  const release = () => { controls[key] = false; };
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  el.addEventListener('lostpointercapture', release);
}
bindHold('gas', 'gas');
bindHold('brake', 'brake');
bindHold('left', 'left');
bindHold('right', 'right');

const speedEl = document.getElementById('speed');
const hint = document.getElementById('hint');
if (hint) hint.textContent = 'دعس للتسارع • فرامل للإيقاف • اسحب أو استخدم ◀ ▶ للتوجيه';

const dustMaterial = new THREE.MeshBasicMaterial({
  color: 0xd6a064, transparent: true, opacity: 0.42, depthWrite: false
});
const dust = [];
for (let i = 0; i < 34; i++) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.13 + Math.random() * 0.17, 6, 5), dustMaterial.clone());
  mesh.visible = false;
  scene.add(mesh);
  dust.push({ mesh, life: 0, maxLife: 0.7 });
}
let dustCursor = 0;
function spawnDust(x, y, z, amount) {
  if (Math.random() > amount) return;
  const p = dust[dustCursor++ % dust.length];
  p.mesh.visible = true;
  p.mesh.position.set(x + (Math.random() - 0.5) * 1.1, y + 0.12, z + (Math.random() - 0.5) * 1.1);
  p.mesh.scale.setScalar(0.7 + Math.random() * 1.5);
  p.life = p.maxLife;
  p.mesh.material.opacity = 0.35 + Math.random() * 0.18;
}

function updatePhysics(dt) {
  const forwardInput = controls.gas || keys.arrowup || keys.w;
  const brakeInput = controls.brake || keys.arrowdown || keys.s;
  const leftInput = controls.left || keys.arrowleft || keys.a;
  const rightInput = controls.right || keys.arrowright || keys.d;
  const handbrake = keys[' '];
  const steerInput = (rightInput ? 1 : 0) - (leftInput ? 1 : 0);

  const forwardX = -Math.sin(state.heading);
  const forwardZ = -Math.cos(state.heading);
  const rightX = Math.cos(state.heading);
  const rightZ = -Math.sin(state.heading);
  let forwardSpeed = state.vx * forwardX + state.vz * forwardZ;
  let lateralSpeed = state.vx * rightX + state.vz * rightZ;

  // Throttle and braking apply force rather than directly setting vehicle speed.
  if (forwardInput) {
    const force = forwardSpeed < -0.5 ? physics.brakeForce * 0.72 : physics.engineForce;
    forwardSpeed += (force / physics.mass) * dt;
  } else if (brakeInput) {
    if (Math.abs(forwardSpeed) > 0.18) {
      forwardSpeed -= Math.sign(forwardSpeed) * (physics.brakeForce / physics.mass) * dt;
    } else {
      forwardSpeed -= (physics.reverseForce / physics.mass) * dt;
    }
  }

  const sandResistance = 1 + Math.min(Math.abs(lateralSpeed) * 0.055, 0.55);
  forwardSpeed -= forwardSpeed * physics.airDrag * Math.abs(forwardSpeed) * dt;
  if (!forwardInput && !brakeInput) {
    forwardSpeed -= Math.sign(forwardSpeed) * physics.rollingResistance * sandResistance * dt;
    if (Math.abs(forwardSpeed) < 0.06) forwardSpeed = 0;
  }
  forwardSpeed = THREE.MathUtils.clamp(forwardSpeed, -physics.maxReverseSpeed, physics.maxForwardSpeed);

  // Steering becomes less sensitive at speed. Lateral grip is reduced by handbrake
  // and naturally allows a controlled slide on loose sand.
  const speedFactor = THREE.MathUtils.clamp(Math.abs(forwardSpeed) / 19, 0, 1);
  const steerAuthority = THREE.MathUtils.lerp(physics.steeringAtLowSpeed, physics.steeringAtHighSpeed, speedFactor);
  const desiredYawRate = steerInput * steerAuthority * THREE.MathUtils.clamp(forwardSpeed / 5, -1.35, 1.35);
  state.yawRate += (desiredYawRate - state.yawRate) * Math.min(1, dt * (handbrake ? 2.2 : 5.5));
  state.heading += state.yawRate * dt;

  const grip = handbrake ? physics.handbrakeGrip : physics.sandGrip;
  const lateralDamping = Math.max(0, 1 - grip * dt * (0.9 + speedFactor * 0.6));
  lateralSpeed *= lateralDamping;
  if (Math.abs(steerInput) > 0.1 && Math.abs(forwardSpeed) > 5) {
    lateralSpeed += -steerInput * Math.abs(forwardSpeed) * (handbrake ? 0.22 : 0.045) * dt;
  }

  const newForwardX = -Math.sin(state.heading);
  const newForwardZ = -Math.cos(state.heading);
  const newRightX = Math.cos(state.heading);
  const newRightZ = -Math.sin(state.heading);
  state.vx = newForwardX * forwardSpeed + newRightX * lateralSpeed;
  state.vz = newForwardZ * forwardSpeed + newRightZ * lateralSpeed;
  state.x += state.vx * dt;
  state.z += state.vz * dt;

  // Sample terrain below each wheel for suspension, pitch and roll response.
  const wheelHeights = wheelLocal.map(p => {
    const wx = state.x + p.x * Math.cos(state.heading) - p.z * Math.sin(state.heading);
    const wz = state.z + p.x * Math.sin(state.heading) + p.z * Math.cos(state.heading);
    return terrainHeight(wx, wz);
  });
  const frontAverage = (wheelHeights[0] + wheelHeights[1]) * 0.5;
  const rearAverage = (wheelHeights[2] + wheelHeights[3]) * 0.5;
  const leftAverage = (wheelHeights[0] + wheelHeights[2]) * 0.5;
  const rightAverage = (wheelHeights[1] + wheelHeights[3]) * 0.5;
  const targetPitch = THREE.MathUtils.clamp((rearAverage - frontAverage) * 0.22, -0.22, 0.22);
  const targetRoll = THREE.MathUtils.clamp((leftAverage - rightAverage) * 0.2 - state.yawRate * Math.abs(forwardSpeed) * 0.012, -0.28, 0.28);
  state.bodyPitch += (targetPitch - state.bodyPitch) * Math.min(1, dt * 5);
  state.bodyRoll += (targetRoll - state.bodyRoll) * Math.min(1, dt * 4.5);
  const averageHeight = wheelHeights.reduce((a, b) => a + b, 0) / 4;
  state.suspensionPhase += dt * (4 + Math.abs(forwardSpeed) * 1.25);
  const bounce = Math.sin(state.suspensionPhase) * Math.min(0.075, Math.abs(forwardSpeed) * 0.0025);
  truck.position.set(state.x, averageHeight + 0.28 + bounce, state.z);
  truck.rotation.set(state.bodyPitch, state.heading, state.bodyRoll);

  for (const wheel of wheelMeshes) {
    wheel.pivot.rotation.y = wheel.front ? steerInput * 0.32 : 0;
    wheel.tire.rotation.x -= forwardSpeed * dt * 2.35;
  }

  const sliding = Math.abs(lateralSpeed) > 2.0 || handbrake;
  if (Math.abs(forwardSpeed) > 5) {
    for (const side of [-1, 1]) {
      const localX = side * 0.82;
      const wx = state.x + localX * Math.cos(state.heading) + 1.05 * Math.sin(state.heading);
      const wz = state.z + localX * Math.sin(state.heading) - 1.05 * Math.cos(state.heading);
      spawnDust(wx, terrainHeight(wx, wz) + 0.1, wz, sliding ? 0.9 : 0.28);
    }
  }
  return { forwardSpeed, lateralSpeed };
}

const clock = new THREE.Clock();
const cameraTarget = new THREE.Vector3();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.035);
  const motion = updatePhysics(dt);
  for (const p of dust) {
    if (p.life <= 0) continue;
    p.life -= dt;
    p.mesh.position.y += dt * 0.55;
    p.mesh.scale.multiplyScalar(1 + dt * 0.9);
    p.mesh.material.opacity = Math.max(0, p.life / p.maxLife * 0.42);
    if (p.life <= 0) p.mesh.visible = false;
  }

  const speed = Math.hypot(state.vx, state.vz);
  const cameraDistance = 8.5 + Math.min(speed * 0.055, 2.2);
  cameraTarget.set(
    state.x + Math.sin(state.heading) * cameraDistance,
    truck.position.y + 5.4 + Math.min(speed * 0.025, 0.7),
    state.z + Math.cos(state.heading) * cameraDistance
  );
  camera.position.lerp(cameraTarget, 1 - Math.exp(-dt * 5));
  camera.lookAt(state.x, truck.position.y + 0.9, state.z);
  if (speedEl) speedEl.innerHTML = Math.round(speed * 3.6) + ' <small>كم/س</small>';
  renderer.render(scene, camera);
}
animate();

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
const loading = document.getElementById('loading');
if (loading) loading.remove();
