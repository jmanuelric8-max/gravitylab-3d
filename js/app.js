import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { stepPhysics, resolveCollisions } from './physics.js';
import { createPreset } from './presets.js';

const MAX_TRAIL_POINTS = 150;

const SPAWN_PROFILES = {
  asteroid: { name: 'Asteroide', mass: 0.5, radius: 0.38, isStar: false, color: '#cbd5e1' },
  planet: { name: 'Planeta Nuevo', mass: 4.0, radius: 0.92, isStar: false, color: '#34d399' },
  star: { name: 'Estrella Enana', mass: 650, radius: 2.0, isStar: true, color: '#fb7185' }
};

const canvas = document.getElementById('webgl-canvas');
const presetSelect = document.getElementById('preset-select');
const btnPlayPause = document.getElementById('btn-play-pause');
const btnReset = document.getElementById('btn-reset');
const btnTrails = document.getElementById('btn-trails');
const btnBloom = document.getElementById('btn-bloom');
const btnLaunchMode = document.getElementById('btn-launch-mode');
const spawnTypeSelect = document.getElementById('spawn-type');
const launchBanner = document.getElementById('launch-banner');
const speedRange = document.getElementById('speed-range');
const speedLabel = document.getElementById('speed-label');

const statBodies = document.getElementById('stat-bodies');
const statCollisions = document.getElementById('stat-collisions');
const statSimTime = document.getElementById('stat-sim-time');
const statFps = document.getElementById('stat-fps');

const inspectorCard = document.getElementById('inspector-card');
const inspName = document.getElementById('insp-name');
const inspType = document.getElementById('insp-type');
const inspMass = document.getElementById('insp-mass');
const inspRadius = document.getElementById('insp-radius');
const inspSpeed = document.getElementById('insp-speed');
const inspDist = document.getElementById('insp-dist');
const btnUnfollow = document.getElementById('btn-unfollow');
const btnDeleteBody = document.getElementById('btn-delete-body');

// Escena, Cámara y Renderizador WebGL
const scene = new THREE.Scene();
scene.background = new THREE.Color('#020408');

const camera = new THREE.PerspectiveCamera(
  52,
  window.innerWidth / window.innerHeight,
  0.1,
  1200
);
camera.position.set(0, 36, 56);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

// Post-procesado HDR Bloom
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.75, // Intensidad
  0.55, // Radio
  0.55  // Umbral de luminancia
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 4;
controls.maxDistance = 280;

scene.add(new THREE.AmbientLight('#334155', 0.95));

// Campo de estrellas 3D
function createStarfield() {
  const count = 2500;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const radius = 175 + Math.random() * 340;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
    positions[i * 3 + 2] = radius * Math.cos(phi);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: '#cbd5e1',
    size: 0.72,
    transparent: true,
    opacity: 0.7
  });
  scene.add(new THREE.Points(geometry, material));
}
createStarfield();

const gridHelper = new THREE.GridHelper(120, 30, '#1e293b', '#0f172a');
gridHelper.position.y = -0.2;
scene.add(gridHelper);

// Anillo de selección 3D para cámara de seguimiento
const selectionRing = new THREE.Mesh(
  new THREE.RingGeometry(1.35, 1.52, 48),
  new THREE.MeshBasicMaterial({
    color: new THREE.Color('#38bdf8').multiplyScalar(1.6),
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9
  })
);
selectionRing.rotation.x = Math.PI / 2;
selectionRing.visible = false;
scene.add(selectionRing);

// Raycaster para selección y lanzamiento
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
const orbitalPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

const previewSphere = new THREE.Mesh(
  new THREE.SphereGeometry(1, 20, 20),
  new THREE.MeshBasicMaterial({ color: '#38bdf8', wireframe: true, transparent: true, opacity: 0.8 })
);
previewSphere.visible = false;
scene.add(previewSphere);

const launchArrow = new THREE.ArrowHelper(
  new THREE.Vector3(1, 0, 0),
  new THREE.Vector3(0, 0, 0),
  1,
  0xfacc15,
  1.4,
  0.7
);
launchArrow.visible = false;
scene.add(launchArrow);

// Estado global
const simState = {
  bodies: [],
  visuals: new Map(),
  explosions: [],
  selectedBody: null,
  isRunning: true,
  showTrails: true,
  bloomEnabled: true,
  launchMode: false,
  isAiming: false,
  pointerDownXY: { x: 0, y: 0 },
  aimOrigin: new THREE.Vector3(),
  aimCurrent: new THREE.Vector3(),
  speedScale: 1.0,
  simTime: 0,
  collisionCount: 0
};

const sphereGeo = new THREE.SphereGeometry(1, 32, 32);

function attachBodyVisual(body) {
  // Estrellas con color HDR (> 1.0) para activar el UnrealBloomPass
  const material = body.isStar
    ? new THREE.MeshBasicMaterial({ color: new THREE.Color(body.color).multiplyScalar(1.75) })
    : new THREE.MeshStandardMaterial({
        color: body.color,
        roughness: 0.42,
        metalness: 0.16
      });

  const mesh = new THREE.Mesh(sphereGeo, material);
  mesh.scale.setScalar(body.radius);
  mesh.position.set(body.x, body.y, body.z);
  mesh.userData.body = body;
  scene.add(mesh);

  let light = null;
  if (body.isStar) {
    light = new THREE.PointLight(body.color, 380, 260, 1.5);
    light.position.set(body.x, body.y, body.z);
    scene.add(light);
  }

  const trailPositions = new Float32Array(MAX_TRAIL_POINTS * 3);
  trailPositions[0] = body.x;
  trailPositions[1] = body.y;
  trailPositions[2] = body.z;

  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
  trailGeo.setDrawRange(0, 1);

  const trailMat = new THREE.LineBasicMaterial({
    color: body.color,
    transparent: true,
    opacity: 0.5
  });

  const trailLine = new THREE.Line(trailGeo, trailMat);
  trailLine.frustumCulled = false;
  trailLine.visible = simState.showTrails;
  scene.add(trailLine);

  simState.visuals.set(body, {
    mesh,
    light,
    trailGeo,
    trailLine,
    trailPositions,
    trailCount: 1,
    frameTick: 0
  });
}

function removeBodyVisual(body) {
  const visual = simState.visuals.get(body);
  if (!visual) return;

  scene.remove(visual.mesh);
  visual.mesh.material.dispose();

  scene.remove(visual.trailLine);
  visual.trailGeo.dispose();
  visual.trailLine.material.dispose();

  if (visual.light) scene.remove(visual.light);
  simState.visuals.delete(body);
}

function selectBody(body) {
  simState.selectedBody = body;
  if (!body) {
    selectionRing.visible = false;
    inspectorCard.classList.add('hidden');
    return;
  }

  inspName.textContent = body.name;
  inspType.textContent = body.isStar ? 'ESTRELLA' : 'CUERPO ORBITAL';
  controls.target.set(body.x, body.y, body.z);
  selectionRing.scale.setScalar(body.radius);
  selectionRing.position.set(body.x, body.y, body.z);
  selectionRing.visible = true;
  inspectorCard.classList.remove('hidden');
  updateInspectorTelemetry(body);
}

function updateInspectorTelemetry(body) {
  if (!body) return;
  const speed = Math.hypot(body.vx, body.vy, body.vz);
  const dist = Math.hypot(body.x, body.y, body.z);
  inspMass.textContent = body.mass.toFixed(1);
  inspRadius.textContent = body.radius.toFixed(2);
  inspSpeed.textContent = `${speed.toFixed(2)} u/s`;
  inspDist.textContent = `${dist.toFixed(1)} u`;
}

function clearAllBodies() {
  selectBody(null);
  for (const body of [...simState.visuals.keys()]) {
    removeBodyVisual(body);
  }
  for (const exp of simState.explosions) {
    scene.remove(exp.points);
    exp.points.geometry.dispose();
    exp.points.material.dispose();
  }
  simState.explosions = [];
  simState.bodies = [];
}

function spawnExplosion(x, y, z, color, intensity) {
  const count = 42;
  const positions = new Float32Array(count * 3);
  const velocities = [];

  for (let i = 0; i < count; i++) {
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const speed = (4 + Math.random() * 12) * intensity;

    velocities.push({
      vx: speed * Math.sin(phi) * Math.cos(theta),
      vy: speed * Math.sin(phi) * Math.sin(theta),
      vz: speed * Math.cos(phi)
    });
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: new THREE.Color(color).multiplyScalar(1.8),
    size: 0.65,
    transparent: true,
    opacity: 1
  });

  const points = new THREE.Points(geometry, material);
  scene.add(points);
  simState.explosions.push({ points, velocities, life: 1.0 });
}

function updateExplosions(rawDt) {
  for (let i = simState.explosions.length - 1; i >= 0; i--) {
    const exp = simState.explosions[i];
    exp.life -= rawDt * 1.15;

    if (exp.life <= 0) {
      scene.remove(exp.points);
      exp.points.geometry.dispose();
      exp.points.material.dispose();
      simState.explosions.splice(i, 1);
      continue;
    }

    const posAttr = exp.points.geometry.attributes.position;
    const arr = posAttr.array;
    for (let p = 0; p < exp.velocities.length; p++) {
      arr[p * 3] += exp.velocities[p].vx * rawDt;
      arr[p * 3 + 1] += exp.velocities[p].vy * rawDt;
      arr[p * 3 + 2] += exp.velocities[p].vz * rawDt;
    }
    posAttr.needsUpdate = true;
    exp.points.material.opacity = exp.life;
  }
}

function updateBodyTrail(body, visual) {
  visual.frameTick++;
  if (visual.frameTick % 2 !== 0) return;

  const arr = visual.trailPositions;
  if (visual.trailCount < MAX_TRAIL_POINTS) {
    const idx = visual.trailCount * 3;
    arr[idx] = body.x;
    arr[idx + 1] = body.y;
    arr[idx + 2] = body.z;
    visual.trailCount++;
    visual.trailGeo.setDrawRange(0, visual.trailCount);
  } else {
    arr.copyWithin(0, 3);
    const last = (MAX_TRAIL_POINTS - 1) * 3;
    arr[last] = body.x;
    arr[last + 1] = body.y;
    arr[last + 2] = body.z;
  }
  visual.trailGeo.attributes.position.needsUpdate = true;
}

function loadScenario(presetName) {
  clearAllBodies();
  controls.target.set(0, 0, 0);
  simState.bodies = createPreset(presetName);
  simState.simTime = 0;
  simState.collisionCount = 0;

  for (const body of simState.bodies) {
    attachBodyVisual(body);
  }

  statBodies.textContent = String(simState.bodies.length);
  statCollisions.textContent = '0';
  statSimTime.textContent = '0.0s';
}

// Raycaster para plano orbital y selección de planetas
function getPlaneIntersection(clientX, clientY, targetVec) {
  pointerNDC.x = (clientX / window.innerWidth) * 2 - 1;
  pointerNDC.y = -(clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointerNDC, camera);
  return raycaster.ray.intersectPlane(orbitalPlane, targetVec) !== null;
}

canvas.addEventListener('pointerdown', (e) => {
  simState.pointerDownXY = { x: e.clientX, y: e.clientY };

  if (!simState.launchMode || e.button !== 0) return;
  if (!getPlaneIntersection(e.clientX, e.clientY, simState.aimOrigin)) return;

  simState.isAiming = true;
  simState.aimCurrent.copy(simState.aimOrigin);

  const profile = SPAWN_PROFILES[spawnTypeSelect.value];
  previewSphere.scale.setScalar(profile.radius);
  previewSphere.position.copy(simState.aimOrigin);
  previewSphere.visible = true;
  launchArrow.visible = false;
});

canvas.addEventListener('pointermove', (e) => {
  if (!simState.isAiming) return;
  if (!getPlaneIntersection(e.clientX, e.clientY, simState.aimCurrent)) return;

  const dir = new THREE.Vector3().subVectors(simState.aimCurrent, simState.aimOrigin);
  const len = dir.length();

  if (len > 0.25) {
    launchArrow.position.copy(simState.aimOrigin);
    launchArrow.setDirection(dir.normalize());
    launchArrow.setLength(len, Math.min(2.2, len * 0.3), Math.min(1.1, len * 0.16));
    launchArrow.visible = true;
  } else {
    launchArrow.visible = false;
  }
});

canvas.addEventListener('pointerup', (e) => {
  // Si estamos en Modo Lanzar, disparar astro
  if (simState.isAiming) {
    simState.isAiming = false;
    previewSphere.visible = false;
    launchArrow.visible = false;

    const velocity = new THREE.Vector3()
      .subVectors(simState.aimCurrent, simState.aimOrigin)
      .multiplyScalar(0.45);

    const profile = SPAWN_PROFILES[spawnTypeSelect.value];
    const newBody = {
      name: `${profile.name}-${Date.now() % 1000}`,
      isStar: profile.isStar,
      mass: profile.mass,
      radius: profile.radius,
      color: profile.color,
      x: simState.aimOrigin.x,
      y: simState.aimOrigin.y,
      z: simState.aimOrigin.z,
      vx: velocity.x,
      vy: 0,
      vz: velocity.z
    };

    simState.bodies.push(newBody);
    attachBodyVisual(newBody);
    statBodies.textContent = String(simState.bodies.length);
    return;
  }

  // Si fue un clic corto (sin arrastrar cámara), seleccionar planeta para seguirlo
  const moved = Math.hypot(
    e.clientX - simState.pointerDownXY.x,
    e.clientY - simState.pointerDownXY.y
  );
  if (!simState.launchMode && e.button === 0 && moved < 6) {
    pointerNDC.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointerNDC.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointerNDC, camera);

    const meshes = [...simState.visuals.values()].map((v) => v.mesh);
    const hits = raycaster.intersectObjects(meshes, false);
    if (hits.length > 0) {
      selectBody(hits[0].object.userData.body);
    }
  }
});

// Bucle principal
let lastTime = performance.now();
let fpsAcc = 0;
let fpsFrames = 0;

function animate(now) {
  requestAnimationFrame(animate);

  const rawDt = Math.min(0.033, (now - lastTime) / 1000);
  lastTime = now;

  fpsAcc += rawDt;
  fpsFrames++;
  if (fpsAcc >= 0.5) {
    statFps.textContent = String(Math.round(fpsFrames / fpsAcc));
    fpsAcc = 0;
    fpsFrames = 0;
  }

  if (simState.isRunning) {
    const tracked = simState.selectedBody;
    const prevPos = tracked ? { x: tracked.x, y: tracked.y, z: tracked.z } : null;

    const dt = rawDt * simState.speedScale * 1.6;
    stepPhysics(simState.bodies, dt);
    simState.simTime += dt;
    statSimTime.textContent = `${simState.simTime.toFixed(1)}s`;

    const colResult = resolveCollisions(simState.bodies);
    if (colResult.collisions.length > 0) {
      simState.bodies = colResult.nextBodies;
      simState.collisionCount += colResult.collisions.length;
      statCollisions.textContent = String(simState.collisionCount);
      statBodies.textContent = String(simState.bodies.length);

      for (const dead of colResult.absorbedBodies) {
        if (dead === simState.selectedBody) selectBody(null);
        removeBodyVisual(dead);
      }
      for (const grown of colResult.grownBodies) {
        const vis = simState.visuals.get(grown);
        if (vis) vis.mesh.scale.setScalar(grown.radius);
      }
      for (const col of colResult.collisions) {
        spawnExplosion(col.x, col.y, col.z, col.color, col.intensity);
      }
    }

    for (const body of simState.bodies) {
      const visual = simState.visuals.get(body);
      if (!visual) continue;
      visual.mesh.position.set(body.x, body.y, body.z);
      if (visual.light) visual.light.position.set(body.x, body.y, body.z);
      updateBodyTrail(body, visual);
    }

    // Desplazar cámara y foco exactamente lo mismo que el astro seguido
    if (simState.selectedBody && prevPos) {
      const dx = simState.selectedBody.x - prevPos.x;
      const dy = simState.selectedBody.y - prevPos.y;
      const dz = simState.selectedBody.z - prevPos.z;
      camera.position.x += dx;
      camera.position.y += dy;
      camera.position.z += dz;
      controls.target.set(
        simState.selectedBody.x,
        simState.selectedBody.y,
        simState.selectedBody.z
      );
      selectionRing.scale.setScalar(simState.selectedBody.radius);
      selectionRing.position.set(
        simState.selectedBody.x,
        simState.selectedBody.y,
        simState.selectedBody.z
      );
      updateInspectorTelemetry(simState.selectedBody);
    }
  }

  updateExplosions(rawDt);
  controls.update();

  if (simState.bloomEnabled) {
    composer.render();
  } else {
    renderer.render(scene, camera);
  }
}

// Eventos HUD
btnPlayPause.addEventListener('click', () => {
  simState.isRunning = !simState.isRunning;
  btnPlayPause.textContent = simState.isRunning ? 'Pausar' : 'Reanudar';
});

btnReset.addEventListener('click', () => {
  loadScenario(presetSelect.value);
});

presetSelect.addEventListener('change', () => {
  loadScenario(presetSelect.value);
});

btnTrails.addEventListener('click', () => {
  simState.showTrails = !simState.showTrails;
  btnTrails.textContent = simState.showTrails ? 'Estelas: ON' : 'Estelas: OFF';
  btnTrails.classList.toggle('active', simState.showTrails);
  for (const visual of simState.visuals.values()) {
    visual.trailLine.visible = simState.showTrails;
  }
});

btnBloom.addEventListener('click', () => {
  simState.bloomEnabled = !simState.bloomEnabled;
  btnBloom.textContent = simState.bloomEnabled ? 'Brillo HDR: ON' : 'Brillo HDR: OFF';
  btnBloom.classList.toggle('active', simState.bloomEnabled);
});

btnLaunchMode.addEventListener('click', () => {
  simState.launchMode = !simState.launchMode;
  controls.enabled = !simState.launchMode;
  canvas.classList.toggle('launch-cursor', simState.launchMode);
  btnLaunchMode.classList.toggle('launch-on', simState.launchMode);
  btnLaunchMode.textContent = simState.launchMode ? 'Modo Lanzar: ON' : 'Modo Lanzar: OFF';
  btnLaunchMode.setAttribute('aria-pressed', String(simState.launchMode));
  launchBanner.classList.toggle('hidden', !simState.launchMode);
});

btnUnfollow.addEventListener('click', () => {
  selectBody(null);
});

btnDeleteBody.addEventListener('click', () => {
  const target = simState.selectedBody;
  if (!target) return;
  selectBody(null);
  removeBodyVisual(target);
  simState.bodies = simState.bodies.filter((b) => b !== target);
  statBodies.textContent = String(simState.bodies.length);
});

speedRange.addEventListener('input', (e) => {
  simState.speedScale = Number(e.target.value);
  speedLabel.textContent = `${simState.speedScale.toFixed(1)}x`;
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') selectBody(null);
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  bloomPass.setSize(window.innerWidth, window.innerHeight);
});

loadScenario('solar');
requestAnimationFrame(animate);