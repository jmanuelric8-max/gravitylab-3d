/**
 * Motor gravitacional N-Body usando integración Velocity Verlet + Colisiones
 */

export const G_CONST = 1.2;
const SOFTENING_SQ = 0.25;

function computeAccelerations(bodies) {
  const n = bodies.length;
  const acc = Array.from({ length: n }, () => ({ ax: 0, ay: 0, az: 0 }));

  for (let i = 0; i < n; i++) {
    const bi = bodies[i];
    for (let j = i + 1; j < n; j++) {
      const bj = bodies[j];

      const dx = bj.x - bi.x;
      const dy = bj.y - bi.y;
      const dz = bj.z - bi.z;

      const distSq = dx * dx + dy * dy + dz * dz + SOFTENING_SQ;
      const invDist3 = 1 / (distSq * Math.sqrt(distSq));
      const factor = G_CONST * invDist3;

      const fi = factor * bj.mass;
      const fj = factor * bi.mass;

      acc[i].ax += dx * fi;
      acc[i].ay += dy * fi;
      acc[i].az += dz * fi;

      acc[j].ax -= dx * fj;
      acc[j].ay -= dy * fj;
      acc[j].az -= dz * fj;
    }
  }

  return acc;
}

export function stepPhysics(bodies, dt) {
  if (!bodies.length || dt <= 0) return;

  const subSteps = 2;
  const h = dt / subSteps;

  for (let s = 0; s < subSteps; s++) {
    const acc0 = computeAccelerations(bodies);

    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      const a = acc0[i];
      b.x += b.vx * h + 0.5 * a.ax * h * h;
      b.y += b.vy * h + 0.5 * a.ay * h * h;
      b.z += b.vz * h + 0.5 * a.az * h * h;
    }

    const acc1 = computeAccelerations(bodies);

    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      b.vx += 0.5 * (acc0[i].ax + acc1[i].ax) * h;
      b.vy += 0.5 * (acc0[i].ay + acc1[i].ay) * h;
      b.vz += 0.5 * (acc0[i].az + acc1[i].az) * h;
    }
  }
}

export function resolveCollisions(bodies) {
  const absorbedSet = new Set();
  const grownBodies = new Set();
  const collisions = [];

  for (let i = 0; i < bodies.length; i++) {
    if (absorbedSet.has(bodies[i])) continue;

    for (let j = i + 1; j < bodies.length; j++) {
      if (absorbedSet.has(bodies[j])) continue;

      const b1 = bodies[i];
      const b2 = bodies[j];

      const dx = b2.x - b1.x;
      const dy = b2.y - b1.y;
      const dz = b2.z - b1.z;
      const minDist = (b1.radius + b2.radius) * 0.85;

      if (dx * dx + dy * dy + dz * dz < minDist * minDist) {
        const major = b1.mass >= b2.mass ? b1 : b2;
        const minor = major === b1 ? b2 : b1;

        const totalMass = major.mass + minor.mass;

        // Conservación del momento lineal: P_total = m1*v1 + m2*v2
        major.vx = (major.mass * major.vx + minor.mass * minor.vx) / totalMass;
        major.vy = (major.mass * major.vy + minor.mass * minor.vy) / totalMass;
        major.vz = (major.mass * major.vz + minor.mass * minor.vz) / totalMass;
        major.mass = totalMass;

        // Crecimiento proporcional al volumen (r^3)
        major.radius = Math.min(
          5.0,
          Math.cbrt(Math.pow(major.radius, 3) + Math.pow(minor.radius, 3))
        );

        absorbedSet.add(minor);
        grownBodies.add(major);

        collisions.push({
          x: minor.x,
          y: minor.y,
          z: minor.z,
          color: minor.color,
          intensity: Math.min(2.2, 0.8 + minor.radius * 0.6)
        });
      }
    }
  }

  const nextBodies = bodies.filter((b) => !absorbedSet.has(b));
  return {
    nextBodies,
    absorbedBodies: [...absorbedSet],
    grownBodies: [...grownBodies],
    collisions
  };
}