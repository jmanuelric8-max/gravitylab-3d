import { G_CONST } from './physics.js';

function circularSpeed(centralMass, radius) {
  return Math.sqrt((G_CONST * centralMass) / radius);
}

export function createPreset(name) {
  if (name === 'binary') {
    const starMass = 550;
    const halfSep = 7;
    // Velocidad exacta para órbita binaria estable alrededor del centro de masa
    const vStar = Math.sqrt((G_CONST * starMass) / (4 * halfSep));

    const bodies = [
      {
        name: 'Alpha A',
        isStar: true,
        mass: starMass,
        radius: 2.1,
        color: '#fbbf24',
        x: -halfSep, y: 0, z: 0,
        vx: 0, vy: 0, vz: vStar
      },
      {
        name: 'Alpha B',
        isStar: true,
        mass: starMass,
        radius: 1.9,
        color: '#38bdf8',
        x: halfSep, y: 0, z: 0,
        vx: 0, vy: 0, vz: -vStar
      }
    ];

    // Planetas circumbinarios orbitando el par de estrellas
    const totalStarMass = starMass * 2;
    const outerPlanets = [
      { name: 'Tatooine', r: 28, radius: 0.75, mass: 1.5, color: '#fb923c', tilt: 0.08 },
      { name: 'Kepler-16b', r: 40, radius: 1.05, mass: 3.2, color: '#a78bfa', tilt: -0.1 }
    ];

    for (const p of outerPlanets) {
      const v = circularSpeed(totalStarMass, p.r);
      bodies.push({
        name: p.name,
        isStar: false,
        mass: p.mass,
        radius: p.radius,
        color: p.color,
        x: p.r, y: 0, z: 0,
        vx: 0, vy: v * p.tilt, vz: v
      });
    }

    return bodies;
  }

  if (name === 'cluster') {
    const starMass = 1200;
    const bodies = [
      {
        name: 'Sagitario Núcleo',
        isStar: true,
        mass: starMass,
        radius: 2.8,
        color: '#fde047',
        x: 0, y: 0, z: 0,
        vx: 0, vy: 0, vz: 0
      }
    ];

    const palette = ['#38bdf8', '#818cf8', '#34d399', '#fb7185', '#f59e0b'];
    for (let i = 0; i < 28; i++) {
      const angle = (i / 28) * Math.PI * 2 + Math.random() * 0.2;
      const dist = 10 + Math.random() * 28;
      const v = circularSpeed(starMass, dist) * (0.92 + Math.random() * 0.16);
      const yOffset = (Math.random() - 0.5) * 2.2;

      bodies.push({
        name: `Planetesimal-${i + 1}`,
        isStar: false,
        mass: 0.4 + Math.random() * 1.4,
        radius: 0.35 + Math.random() * 0.45,
        color: palette[i % palette.length],
        x: Math.cos(angle) * dist,
        y: yOffset,
        z: Math.sin(angle) * dist,
        vx: -Math.sin(angle) * v,
        vy: (Math.random() - 0.5) * 0.4,
        vz: Math.cos(angle) * v
      });
    }

    return bodies;
  }

  // Default: Sistema Solar Interior
  const sunMass = 1100;
  const planets = [
    { name: 'Mercurio', dist: 8, radius: 0.42, mass: 0.4, color: '#94a3b8', angle: 0.4, tilt: 0.06 },
    { name: 'Venus', dist: 13, radius: 0.68, mass: 0.9, color: '#f59e0b', angle: 2.1, tilt: -0.04 },
    { name: 'Tierra', dist: 19, radius: 0.78, mass: 1.4, color: '#38bdf8', angle: 4.0, tilt: 0.02 },
    { name: 'Marte', dist: 26, radius: 0.56, mass: 0.7, color: '#f43f5e', angle: 5.2, tilt: 0.05 },
    { name: 'Júpiter', dist: 37, radius: 1.55, mass: 18, color: '#fdba74', angle: 1.2, tilt: -0.03 }
  ];

  const bodies = [
    {
      name: 'Sol',
      isStar: true,
      mass: sunMass,
      radius: 2.6,
      color: '#facc15',
      x: 0, y: 0, z: 0,
      vx: 0, vy: 0, vz: 0
    }
  ];

  for (const p of planets) {
    const v = circularSpeed(sunMass, p.dist);
    bodies.push({
      name: p.name,
      isStar: false,
      mass: p.mass,
      radius: p.radius,
      color: p.color,
      x: Math.cos(p.angle) * p.dist,
      y: 0,
      z: Math.sin(p.angle) * p.dist,
      vx: -Math.sin(p.angle) * v,
      vy: v * p.tilt,
      vz: Math.cos(p.angle) * v
    });
  }

  return bodies;
}