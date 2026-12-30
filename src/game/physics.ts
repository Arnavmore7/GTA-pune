import {
  BOX_COLLIDERS,
  BRIDGES,
  CYLINDER_COLLIDERS,
  PARVATI_HILL,
  RIVER_CENTER_X,
  RIVER_HALF_WIDTH,
  SINHAGAD_HILL,
  WORLD_RADIUS,
  type ColliderBox,
  type ColliderCylinder,
  type SurfaceMaterial,
  type Vec2,
  type VehicleKind,
} from './worldData';

export interface VehicleState {
  x: number;
  y: number;
  z: number;
  heading: number; // radians, 0 faces North (-Z), +PI/2 faces West (-X)
  vx: number;
  vz: number;
  speed: number;
  steerAngle: number;
  drifting: boolean;
  boosting: boolean;
  boostFuel: number;
  pitch: number;
  roll: number;
  wheelSpin: number;
}

export interface VehicleInput {
  throttle: number;
  steer: number;
  drift: boolean;
  boost: boolean;
  brake?: boolean;
  joyX?: number; // -1 (left) to +1 (right)
  joyY?: number; // -1 (back) to +1 (forward)
  jump?: boolean;
  crouch?: boolean;
}

export interface StepResult {
  impactSpeed: number;
  hitType: 'none' | 'building' | 'river' | 'boundary';
  hitMaterial?: SurfaceMaterial;
}

export interface VehicleSpec {
  label: string;
  radius: number;
  maxSpeed: number;
  boostSpeed: number;
  accel: number;
  turnRate: number;
  rollFactor: number;
  wheelRadius: number;
}

export const VEHICLE_SPECS: Record<VehicleKind, VehicleSpec> = {
  auto: {
    label: 'MH-12 Auto',
    radius: 1.38,
    maxSpeed: 27,
    boostSpeed: 40,
    accel: 18,
    turnRate: 2.3,
    rollFactor: 0.085,
    wheelRadius: 0.34,
  },
  scooter: {
    label: 'Pune Scooter',
    radius: 0.96,
    maxSpeed: 24.5,
    boostSpeed: 35,
    accel: 21,
    turnRate: 2.9,
    rollFactor: 0.22,
    wheelRadius: 0.26,
  },
  taxi: {
    label: 'Kali-Peeli Cab',
    radius: 1.62,
    maxSpeed: 32,
    boostSpeed: 45,
    accel: 20,
    turnRate: 2.05,
    rollFactor: 0.06,
    wheelRadius: 0.36,
  },
  motorcycle: {
    label: 'Royal Enfield',
    radius: 0.98,
    maxSpeed: 34,
    boostSpeed: 47,
    accel: 24,
    turnRate: 2.75,
    rollFactor: 0.28,
    wheelRadius: 0.32,
  },
  sportscar: {
    label: 'City Sports Car',
    radius: 1.68,
    maxSpeed: 42,
    boostSpeed: 56,
    accel: 27,
    turnRate: 2.25,
    rollFactor: 0.04,
    wheelRadius: 0.34,
  },
  luxury_sedan: {
    label: 'Luxury Saloon',
    radius: 1.76,
    maxSpeed: 39,
    boostSpeed: 52,
    accel: 24,
    turnRate: 2.15,
    rollFactor: 0.045,
    wheelRadius: 0.36,
  },
  luxury_suv: {
    label: 'Luxury SUV',
    radius: 1.88,
    maxSpeed: 36,
    boostSpeed: 49,
    accel: 22,
    turnRate: 2.0,
    rollFactor: 0.065,
    wheelRadius: 0.42,
  },
  tractor: {
    label: 'Swaraj Tractor',
    radius: 1.65,
    maxSpeed: 19,
    boostSpeed: 28,
    accel: 15,
    turnRate: 2.35,
    rollFactor: 0.055,
    wheelRadius: 0.56,
  },
  tempo: {
    label: 'Pickup Tempo',
    radius: 1.72,
    maxSpeed: 26,
    boostSpeed: 38,
    accel: 16.5,
    turnRate: 1.95,
    rollFactor: 0.075,
    wheelRadius: 0.35,
  },
  bus: {
    label: 'PMPML City Bus',
    radius: 2.55,
    maxSpeed: 24,
    boostSpeed: 34,
    accel: 13.5,
    turnRate: 1.55,
    rollFactor: 0.045,
    wheelRadius: 0.46,
  },
  airport_cart: {
    label: 'Airport Cart',
    radius: 1.22,
    maxSpeed: 22,
    boostSpeed: 32,
    accel: 20,
    turnRate: 2.8,
    rollFactor: 0.05,
    wheelRadius: 0.25,
  },
};

export const VEHICLE_RADIUS = VEHICLE_SPECS.auto.radius;
const MAX_VEHICLE_RADIUS = 3.0;
export const MAX_FORWARD_SPEED = 27;
export const MAX_BOOST_SPEED = 40;
export const MAX_REVERSE_SPEED = 10.5;
const MAX_SUBSTEP_DIST = 0.38; // Guarantees zero tunneling even at full Chai Boost

/** Spatial hash grid (20m cells) for fast collision queries across hundreds of city colliders */
const CELL_SIZE = 20;

export interface CollisionGrid {
  boxes: Map<string, ColliderBox[]>;
  cylinders: Map<string, ColliderCylinder[]>;
}

function cellKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

export function buildCollisionGrid(
  boxes: ColliderBox[] = BOX_COLLIDERS,
  cylinders: ColliderCylinder[] = CYLINDER_COLLIDERS
): CollisionGrid {
  const boxMap = new Map<string, ColliderBox[]>();
  const cylMap = new Map<string, ColliderCylinder[]>();

  for (const b of boxes) {
    const x0 = Math.floor((b.minX - MAX_VEHICLE_RADIUS) / CELL_SIZE);
    const x1 = Math.floor((b.maxX + MAX_VEHICLE_RADIUS) / CELL_SIZE);
    const z0 = Math.floor((b.minZ - MAX_VEHICLE_RADIUS) / CELL_SIZE);
    const z1 = Math.floor((b.maxZ + MAX_VEHICLE_RADIUS) / CELL_SIZE);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const k = cellKey(cx, cz);
        let list = boxMap.get(k);
        if (!list) {
          list = [];
          boxMap.set(k, list);
        }
        list.push(b);
      }
    }
  }

  for (const c of cylinders) {
    const r = c.radius + MAX_VEHICLE_RADIUS;
    const x0 = Math.floor((c.x - r) / CELL_SIZE);
    const x1 = Math.floor((c.x + r) / CELL_SIZE);
    const z0 = Math.floor((c.z - r) / CELL_SIZE);
    const z1 = Math.floor((c.z + r) / CELL_SIZE);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const k = cellKey(cx, cz);
        let list = cylMap.get(k);
        if (!list) {
          list = [];
          cylMap.set(k, list);
        }
        list.push(c);
      }
    }
  }

  return { boxes: boxMap, cylinders: cylMap };
}

const DEFAULT_GRID = buildCollisionGrid();

export function createInitialVehicle(x: number, z: number, heading = 0): VehicleState {
  return {
    x,
    y: groundHeightAt(x, z),
    z,
    heading,
    vx: 0,
    vz: 0,
    speed: 0,
    steerAngle: 0,
    drifting: false,
    boosting: false,
    boostFuel: 100,
    pitch: 0,
    roll: 0,
    wheelSpin: 0,
  };
}

export function isOnBridge(x: number, z: number): boolean {
  if (Math.abs(x - RIVER_CENTER_X) > RIVER_HALF_WIDTH + 3.6) return false;
  for (const b of BRIDGES) {
    if (Math.abs(z - b.zCenter) <= b.halfWidth) return true;
  }
  return false;
}

export function isInRiver(x: number, z: number): boolean {
  if (Math.abs(x - RIVER_CENTER_X) >= RIVER_HALF_WIDTH) return false;
  return !isOnBridge(x, z);
}

/** Smooth analytical ground height for roads, 4 bridges, temples, courtyards, Parvati Hill, Sinhagad Fort & Sahyadri foothills */
export function groundHeightAt(x: number, z: number): number {
  let h = 0;

  // Shaniwar Wada stone courtyard gentle step-up through Dilli Darwaza
  if (Math.abs(x) <= 10.6 && z >= -32.8 && z <= -11.4) {
    if (z <= -14.2) {
      h = Math.max(h, 0.16);
    } else if (Math.abs(x) <= 2.6) {
      const t = (-11.4 - z) / (-11.4 - -14.2);
      h = Math.max(h, 0.16 * Math.max(0, Math.min(1, t)));
    }
  }

  // Dagdusheth Halwai Ganpati Mandir raised marble plinth & North entrance ramp
  if (x >= 28.4 && x <= 39.6 && z >= 29.2 && z <= 44.2) {
    if (z >= 32.0) {
      h = Math.max(h, 0.4);
    } else if (x >= 31.5 && x <= 36.5) {
      const t = (z - 29.2) / (32.0 - 29.2);
      h = Math.max(h, 0.4 * Math.max(0, Math.min(1, t)));
    }
  }

  // Stone bridge gentle arch over Mutha River
  for (const b of BRIDGES) {
    if (Math.abs(z - b.zCenter) <= b.halfWidth + 0.8) {
      const dx = Math.abs(x - RIVER_CENTER_X);
      const halfLen = b.length * 0.5;
      if (dx < halfLen) {
        const t = dx / halfLen;
        h = Math.max(h, Math.cos(t * Math.PI * 0.5) * 0.6);
      }
    }
  }

  // Parvati Hill plateau + ramp
  const px = x - PARVATI_HILL.centerX;
  const pz = z - PARVATI_HILL.centerZ;
  const pDist = Math.hypot(px, pz);
  if (pDist <= PARVATI_HILL.outerRadius) {
    if (pDist <= PARVATI_HILL.flatRadius) {
      h = Math.max(h, PARVATI_HILL.height);
    } else {
      const t = (pDist - PARVATI_HILL.flatRadius) / (PARVATI_HILL.outerRadius - PARVATI_HILL.flatRadius);
      h = Math.max(h, PARVATI_HILL.height * 0.5 * (1 + Math.cos(Math.PI * t)));
    }
  }
  if (Math.abs(z - PARVATI_HILL.rampZ) <= PARVATI_HILL.rampHalfWidth) {
    if (x <= PARVATI_HILL.rampStartX && x >= PARVATI_HILL.rampEndX) {
      const t = (PARVATI_HILL.rampStartX - x) / (PARVATI_HILL.rampStartX - PARVATI_HILL.rampEndX);
      h = Math.max(h, PARVATI_HILL.height * (0.5 - 0.5 * Math.cos(Math.PI * t)));
    }
  }

  // Sinhagad Fort high mountain plateau + smooth climbing road in South-West
  const sx = x - SINHAGAD_HILL.centerX;
  const sz = z - SINHAGAD_HILL.centerZ;
  const sDist = Math.hypot(sx, sz);
  if (sDist <= SINHAGAD_HILL.outerRadius) {
    if (sDist <= SINHAGAD_HILL.flatRadius) {
      h = Math.max(h, SINHAGAD_HILL.height);
    } else {
      const t = (sDist - SINHAGAD_HILL.flatRadius) / (SINHAGAD_HILL.outerRadius - SINHAGAD_HILL.flatRadius);
      h = Math.max(h, SINHAGAD_HILL.height * 0.5 * (1 + Math.cos(Math.PI * t)));
    }
  }
  if (Math.abs(x - SINHAGAD_HILL.rampX) <= SINHAGAD_HILL.rampHalfWidth) {
    if (z >= SINHAGAD_HILL.rampStartZ && z <= SINHAGAD_HILL.rampEndZ) {
      const t = (z - SINHAGAD_HILL.rampStartZ) / (SINHAGAD_HILL.rampEndZ - SINHAGAD_HILL.rampStartZ);
      h = Math.max(h, SINHAGAD_HILL.height * (0.5 - 0.5 * Math.cos(Math.PI * t)));
    }
  }

  // Outer Sahyadri mountain ridge framing the horizon
  const radial = Math.hypot(x, z);
  if (radial > WORLD_RADIUS + 8) {
    const t = Math.min(1, (radial - (WORLD_RADIUS + 8)) / 155);
    const wave =
      Math.sin(Math.atan2(z, x) * 6) * 12 +
      Math.cos(Math.atan2(z, x) * 11 + 1.4) * 7;
    h = Math.max(h, t * t * (58 + wave));
  }

  return h;
}

/** Returns ceiling Y when player is inside a roofed temple or rock-cut cave so camera stays indoors */
export function getInteriorCeilingHeight(x: number, z: number): number | null {
  // Dagdusheth Mandir Sabhamandap roof height ~ 6.2m
  if (x >= 28.5 && x <= 39.5 && z >= 31.0 && z <= 44.0) {
    return 5.4;
  }
  // Pataleshwar Cave Temple rock-cut ceiling height ~ 4.8m
  if (x >= -78.2 && x <= -63.8 && z >= -17.0 && z <= -3.5) {
    return 4.1;
  }
  return null;
}

export function resolveCircleAABB(
  x: number,
  z: number,
  radius: number,
  box: ColliderBox
): { x: number; z: number; hit: boolean; nx: number; nz: number } {
  const closestX = Math.max(box.minX, Math.min(x, box.maxX));
  const closestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
  const dx = x - closestX;
  const dz = z - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) {
    return { x, z, hit: false, nx: 0, nz: 0 };
  }

  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const nx = dx / dist;
    const nz = dz / dist;
    const push = radius - dist;
    return { x: x + nx * push, z: z + nz * push, hit: true, nx, nz };
  }

  // Inside box interior fallback: push out along nearest edge
  const left = Math.abs(x - box.minX);
  const right = Math.abs(box.maxX - x);
  const top = Math.abs(z - box.minZ);
  const bottom = Math.abs(box.maxZ - z);
  const m = Math.min(left, right, top, bottom);
  if (m === left) return { x: box.minX - radius, z, hit: true, nx: -1, nz: 0 };
  if (m === right) return { x: box.maxX + radius, z, hit: true, nx: 1, nz: 0 };
  if (m === top) return { x, z: box.minZ - radius, hit: true, nx: 0, nz: -1 };
  return { x, z: box.maxZ + radius, hit: true, nx: 0, nz: 1 };
}

export function resolveCircleCylinder(
  x: number,
  z: number,
  radius: number,
  cyl: ColliderCylinder
): { x: number; z: number; hit: boolean; nx: number; nz: number } {
  const dx = x - cyl.x;
  const dz = z - cyl.z;
  const minDist = radius + cyl.radius;
  const distSq = dx * dx + dz * dz;

  if (distSq >= minDist * minDist) {
    return { x, z, hit: false, nx: 0, nz: 0 };
  }

  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const nx = dx / dist;
    const nz = dz / dist;
    const push = minDist - dist;
    return { x: x + nx * push, z: z + nz * push, hit: true, nx, nz };
  }

  return { x: cyl.x + minDist, z: cyl.z, hit: true, nx: 1, nz: 0 };
}

/** Remove inward normal velocity component for crisp solid stop + smooth zero-bounce wall sliding */
function applyWallSlide(
  v: VehicleState,
  nx: number,
  nz: number,
  safeDt: number
): number {
  const vn = v.vx * nx + v.vz * nz;
  if (vn >= 0) return 0;

  // Cancel inward velocity completely (solid stop head-on, preserve tangent!)
  v.vx -= vn * nx;
  v.vz -= vn * nz;

  // Gentle scraping friction along tangent so walls feel solid without snagging
  const tx = -nz;
  const tz = nx;
  const vt = v.vx * tx + v.vz * tz;
  const drag = Math.exp(-1.4 * safeDt);
  v.vx = tx * vt * drag;
  v.vz = tz * vt * drag;

  return -vn;
}

/** Resolve all nearby box, cylinder, river bank, and outer boundary constraints iteratively */
function solveConstraints(
  v: VehicleState,
  prevX: number,
  safeDt: number,
  grid: CollisionGrid,
  radius: number
): StepResult {
  let maxImpact = 0;
  let hitType: StepResult['hitType'] = 'none';
  let hitMaterial: SurfaceMaterial | undefined;

  // 3 iterative passes prevent corner push-through into adjacent boxes/poles
  for (let iter = 0; iter < 3; iter++) {
    const key = cellKey(Math.floor(v.x / CELL_SIZE), Math.floor(v.z / CELL_SIZE));
    const nearBoxes = grid.boxes.get(key);
    if (nearBoxes) {
      for (const box of nearBoxes) {
        const res = resolveCircleAABB(v.x, v.z, radius, box);
        if (res.hit) {
          v.x = res.x;
          v.z = res.z;
          const impact = applyWallSlide(v, res.nx, res.nz, safeDt);
          if (impact > maxImpact) {
            maxImpact = impact;
            hitType = 'building';
            hitMaterial = box.material ?? 'building';
          }
        }
      }
    }

    const nearCyls = grid.cylinders.get(key);
    if (nearCyls) {
      for (const cyl of nearCyls) {
        const res = resolveCircleCylinder(v.x, v.z, radius, cyl);
        if (res.hit) {
          v.x = res.x;
          v.z = res.z;
          const impact = applyWallSlide(v, res.nx, res.nz, safeDt);
          if (impact > maxImpact) {
            maxImpact = impact;
            hitType = 'building';
            hitMaterial = cyl.material ?? 'stone';
          }
        }
      }
    }

    // Secondary river-channel hard safety guard (in case of extreme boost angle)
    if (Math.abs(v.x - RIVER_CENTER_X) < RIVER_HALF_WIDTH + radius * 0.5) {
      const onAnyBridge = BRIDGES.some(
        (b) => Math.abs(v.z - b.zCenter) <= b.halfWidth - radius * 0.5
      );
      if (!onAnyBridge) {
        const side = prevX >= RIVER_CENTER_X ? 1 : -1;
        const bankX = RIVER_CENTER_X + side * (RIVER_HALF_WIDTH + radius * 0.5);
        if ((side > 0 && v.x < bankX) || (side < 0 && v.x > bankX)) {
          v.x = bankX;
          const impact = applyWallSlide(v, side, 0, safeDt);
          if (impact > maxImpact) {
            maxImpact = impact;
            hitType = 'river';
            hitMaterial = 'bridge';
          }
        }
      }
    }

    // Outer mountain perimeter boundary
    const radial = Math.hypot(v.x, v.z);
    const maxR = WORLD_RADIUS - radius;
    if (radial > maxR) {
      const ux = v.x / radial;
      const uz = v.z / radial;
      v.x = ux * maxR;
      v.z = uz * maxR;
      const impact = applyWallSlide(v, -ux, -uz, safeDt);
      if (impact > maxImpact) {
        maxImpact = impact;
        hitType = 'boundary';
        hitMaterial = 'stone';
      }
    }
  }

  return { impactSpeed: maxImpact, hitType, hitMaterial };
}

/** Advance vehicle kinematics with sub-stepped solid collisions and smooth wall sliding */
export function stepVehicle(
  v: VehicleState,
  input: VehicleInput,
  dt: number,
  grid: CollisionGrid = DEFAULT_GRID,
  kind: VehicleKind = 'auto'
): StepResult {
  const safeDt = Math.min(Math.max(dt, 0), 0.05);
  if (safeDt <= 0) return { impactSpeed: 0, hitType: 'none' };

  const spec = VEHICLE_SPECS[kind];

  // Boost energy
  const wantsBoost = input.boost && input.throttle >= 0 && !input.brake && v.boostFuel > 1;
  v.boosting = wantsBoost;
  if (v.boosting) {
    v.boostFuel = Math.max(0, v.boostFuel - 30 * safeDt);
  } else {
    const regen = v.drifting && Math.abs(v.speed) > 6 ? 20 : 5.5;
    v.boostFuel = Math.min(100, v.boostFuel + regen * safeDt);
  }

  // Forward & right basis vectors
  const fx = -Math.sin(v.heading);
  const fz = -Math.cos(v.heading);
  const rx = Math.cos(v.heading);
  const rz = -Math.sin(v.heading);

  let fwdSpeed = v.vx * fx + v.vz * fz;
  let latSpeed = v.vx * rx + v.vz * rz;

  const maxSpd = v.boosting ? spec.boostSpeed : spec.maxSpeed;
  const accel = v.boosting ? spec.accel * 1.6 : spec.accel;
  const brakeDecel = 28;

  if (input.brake) {
    if (Math.abs(fwdSpeed) <= brakeDecel * safeDt) {
      fwdSpeed = 0;
    } else {
      fwdSpeed -= Math.sign(fwdSpeed) * brakeDecel * safeDt;
    }
  } else if (input.throttle > 0.01) {
    const rate = fwdSpeed < 0 ? brakeDecel : accel;
    fwdSpeed += input.throttle * rate * safeDt;
  } else if (input.throttle < -0.01) {
    const rate = fwdSpeed > 0 ? brakeDecel : 14;
    fwdSpeed += input.throttle * rate * safeDt;
  } else {
    fwdSpeed *= Math.exp(-2.1 * safeDt);
    if (Math.abs(fwdSpeed) < 0.08) fwdSpeed = 0;
  }

  if (v.boosting && input.throttle === 0 && !input.brake) {
    fwdSpeed += 16 * safeDt;
  }

  if (fwdSpeed > maxSpd) {
    fwdSpeed += (maxSpd - fwdSpeed) * Math.min(1, safeDt * 6);
  }
  if (fwdSpeed < -MAX_REVERSE_SPEED) {
    fwdSpeed = -MAX_REVERSE_SPEED;
  }

  // Steering & drift
  const speedRatio = Math.min(1, Math.abs(fwdSpeed) / 10);
  v.drifting = input.drift && Math.abs(fwdSpeed) > 6.5 && Math.abs(input.steer) > 0.05;
  const turnRate = v.drifting ? spec.turnRate * 1.38 : spec.turnRate;
  const reverseFlip = fwdSpeed < -0.5 ? -1 : 1;
  v.heading += input.steer * turnRate * speedRatio * reverseFlip * safeDt;

  const targetSteer = input.steer * 0.48;
  v.steerAngle += (targetSteer - v.steerAngle) * Math.min(1, safeDt * 12);

  const lateralGrip = v.drifting ? 2.4 : 11.0;
  latSpeed *= Math.exp(-lateralGrip * safeDt);
  if (v.drifting) {
    latSpeed += input.steer * Math.min(Math.abs(fwdSpeed), 18) * 0.35 * safeDt;
    fwdSpeed *= Math.exp(-0.5 * safeDt);
  }

  const nfx = -Math.sin(v.heading);
  const nfz = -Math.cos(v.heading);
  const nrx = Math.cos(v.heading);
  const nrz = -Math.sin(v.heading);
  v.vx = nfx * fwdSpeed + nrx * latSpeed;
  v.vz = nfz * fwdSpeed + nrz * latSpeed;

  // Sub-stepped integration (never tunnels through thin bridge walls or lamp poles!)
  const travel = Math.hypot(v.vx, v.vz) * safeDt;
  const steps = Math.max(1, Math.ceil(travel / MAX_SUBSTEP_DIST));
  const subDt = safeDt / steps;

  let maxImpact = 0;
  let hitType: StepResult['hitType'] = 'none';
  let hitMaterial: SurfaceMaterial | undefined;

  for (let s = 0; s < steps; s++) {
    const prevX = v.x;
    v.x += v.vx * subDt;
    v.z += v.vz * subDt;
    const res = solveConstraints(v, prevX, subDt, grid, spec.radius);
    if (res.impactSpeed > maxImpact) {
      maxImpact = res.impactSpeed;
      hitType = res.hitType;
      hitMaterial = res.hitMaterial;
    }
  }

  v.speed = v.vx * nfx + v.vz * nfz;

  // Smooth elevation & slope tilt
  v.y = groundHeightAt(v.x, v.z);
  const aheadY = groundHeightAt(v.x + nfx * 2.4, v.z + nfz * 2.4);
  const targetPitch = Math.atan2(aheadY - v.y, 2.4) * 0.85;
  v.pitch += (targetPitch - v.pitch) * Math.min(1, safeDt * 10);

  const targetRoll =
    -input.steer * Math.min(Math.abs(v.speed) / 16, 1) * (v.drifting ? spec.rollFactor * 1.65 : spec.rollFactor);
  v.roll += (targetRoll - v.roll) * Math.min(1, safeDt * 10);
  v.wheelSpin += (v.speed / spec.wheelRadius) * safeDt;

  return { impactSpeed: maxImpact, hitType, hitMaterial };
}

/** Sample a point + heading along a closed polyline traffic loop */
export function sampleTrafficLoop(
  points: Vec2[],
  distance: number
): { x: number; z: number; heading: number; totalLength: number } {
  const segLengths: number[] = [];
  let totalLength = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    segLengths.push(len);
    totalLength += len;
  }

  let d = ((distance % totalLength) + totalLength) % totalLength;
  for (let i = 0; i < points.length; i++) {
    const len = segLengths[i];
    if (d <= len || i === points.length - 1) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      const t = len > 0 ? d / len : 0;
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const heading = Math.atan2(-dx, -dz);
      return { x, z, heading, totalLength };
    }
    d -= len;
  }

  return { x: points[0].x, z: points[0].z, heading: 0, totalLength };
}

export const PLAYER_RADIUS = 0.56;
export const WALK_SPEED = 7.4;
export const RUN_SPEED = 11.4;

export interface WalkerState {
  x: number;
  y: number;
  z: number;
  vy: number;
  grounded: boolean;
  crouching: boolean;
  heading: number;
  vx: number;
  vz: number;
  speed: number;
  stridePhase: number;
}

export function createInitialWalker(x: number, z: number, heading = 0): WalkerState {
  return {
    x,
    y: groundHeightAt(x, z),
    z,
    vy: 0,
    grounded: true,
    crouching: false,
    heading,
    vx: 0,
    vz: 0,
    speed: 0,
    stridePhase: 0,
  };
}

/** Advance on-foot player character with 360-degree camera-relative joystick & solid wall-sliding constraints */
export function stepWalker(
  w: WalkerState,
  input: VehicleInput,
  dt: number,
  grid: CollisionGrid = DEFAULT_GRID,
  cameraYaw?: number
): void {
  const safeDt = Math.min(Math.max(dt, 0), 0.05);
  if (safeDt <= 0) return;

  w.crouching = Boolean(input.crouch);

  if (input.jump && w.grounded) {
    w.vy = 7.4;
    w.grounded = false;
    w.crouching = false;
  }

  if (cameraYaw !== undefined || input.joyX !== undefined || input.joyY !== undefined) {
    const camYaw = cameraYaw ?? w.heading;
    const joyRight = input.joyX !== undefined ? input.joyX : -input.steer;
    const joyFwd = input.joyY !== undefined ? input.joyY : input.throttle;
    const rawMag = Math.hypot(joyRight, joyFwd);
    const mag = Math.min(1, rawMag);

    if (mag > 0.05) {
      const nr = joyRight / rawMag;
      const nf = joyFwd / rawMag;
      const cfx = -Math.sin(camYaw);
      const cfz = -Math.cos(camYaw);
      const crx = Math.cos(camYaw);
      const crz = -Math.sin(camYaw);
      const moveX = cfx * nf + crx * nr;
      const moveZ = cfz * nf + crz * nr;

      const targetHeading = Math.atan2(-moveX, -moveZ);
      const diff = normalizeAngle(targetHeading - w.heading);
      w.heading = normalizeAngle(w.heading + diff * Math.min(1, safeDt * 12));

      const isSprint = !w.crouching && (input.boost || mag > 0.85);
      const targetSpeed = w.crouching
        ? mag * WALK_SPEED * 0.54
        : mag * (isSprint ? RUN_SPEED : WALK_SPEED);
      w.speed += (targetSpeed - w.speed) * Math.min(1, safeDt * 14);
      w.vx = moveX * w.speed;
      w.vz = moveZ * w.speed;
    } else {
      w.speed *= Math.exp(-14 * safeDt);
      if (Math.abs(w.speed) < 0.08) w.speed = 0;
      const fx = -Math.sin(w.heading);
      const fz = -Math.cos(w.heading);
      w.vx = fx * w.speed;
      w.vz = fz * w.speed;
    }
  } else {
    w.heading += input.steer * 3.1 * safeDt;
    const maxSpd = w.crouching ? WALK_SPEED * 0.54 : input.boost ? RUN_SPEED : WALK_SPEED;
    const fx = -Math.sin(w.heading);
    const fz = -Math.cos(w.heading);

    const targetSpeed = input.throttle * maxSpd;
    w.speed += (targetSpeed - w.speed) * Math.min(1, safeDt * 12);
    if (Math.abs(input.throttle) < 0.01 && Math.abs(w.speed) < 0.08) w.speed = 0;

    w.vx = fx * w.speed;
    w.vz = fz * w.speed;
  }

  const travel = Math.hypot(w.vx, w.vz) * safeDt;
  const steps = Math.max(1, Math.ceil(travel / 0.28));
  const subDt = safeDt / steps;

  const tmp: VehicleState = {
    x: w.x,
    y: w.y,
    z: w.z,
    heading: w.heading,
    vx: w.vx,
    vz: w.vz,
    speed: w.speed,
    steerAngle: 0,
    drifting: false,
    boosting: false,
    boostFuel: 100,
    pitch: 0,
    roll: 0,
    wheelSpin: 0,
  };

  for (let s = 0; s < steps; s++) {
    const prevX = tmp.x;
    tmp.x += tmp.vx * subDt;
    tmp.z += tmp.vz * subDt;

    for (let iter = 0; iter < 3; iter++) {
      const key = cellKey(Math.floor(tmp.x / CELL_SIZE), Math.floor(tmp.z / CELL_SIZE));
      const nearBoxes = grid.boxes.get(key);
      if (nearBoxes) {
        for (const box of nearBoxes) {
          const res = resolveCircleAABB(tmp.x, tmp.z, PLAYER_RADIUS, box);
          if (res.hit) {
            tmp.x = res.x;
            tmp.z = res.z;
            applyWallSlide(tmp, res.nx, res.nz, subDt);
          }
        }
      }
      const nearCyls = grid.cylinders.get(key);
      if (nearCyls) {
        for (const cyl of nearCyls) {
          const res = resolveCircleCylinder(tmp.x, tmp.z, PLAYER_RADIUS, cyl);
          if (res.hit) {
            tmp.x = res.x;
            tmp.z = res.z;
            applyWallSlide(tmp, res.nx, res.nz, subDt);
          }
        }
      }
      if (Math.abs(tmp.x - RIVER_CENTER_X) < RIVER_HALF_WIDTH + PLAYER_RADIUS * 0.5) {
        const onAnyBridge = BRIDGES.some(
          (b) => Math.abs(tmp.z - b.zCenter) <= b.halfWidth - PLAYER_RADIUS * 0.5
        );
        if (!onAnyBridge) {
          const side = prevX >= RIVER_CENTER_X ? 1 : -1;
          const bankX = RIVER_CENTER_X + side * (RIVER_HALF_WIDTH + PLAYER_RADIUS * 0.5);
          if ((side > 0 && tmp.x < bankX) || (side < 0 && tmp.x > bankX)) {
            tmp.x = bankX;
            applyWallSlide(tmp, side, 0, subDt);
          }
        }
      }
      const radial = Math.hypot(tmp.x, tmp.z);
      const maxR = WORLD_RADIUS - PLAYER_RADIUS;
      if (radial > maxR) {
        const ux = tmp.x / radial;
        const uz = tmp.z / radial;
        tmp.x = ux * maxR;
        tmp.z = uz * maxR;
        applyWallSlide(tmp, -ux, -uz, subDt);
      }
    }
  }

  w.x = tmp.x;
  w.z = tmp.z;
  w.vx = tmp.vx;
  w.vz = tmp.vz;

  const floorY = groundHeightAt(w.x, w.z);
  if (!w.grounded || w.vy > 0) {
    w.vy -= 20.5 * safeDt;
    w.y += w.vy * safeDt;
    if (w.y <= floorY) {
      w.y = floorY;
      w.vy = 0;
      w.grounded = true;
    }
  } else {
    w.y = floorY;
    w.vy = 0;
    w.grounded = true;
  }

  if (w.grounded && Math.abs(w.speed) > 0.25) {
    const absSpd = Math.abs(w.speed);
    const phaseRate = w.crouching ? 2.05 : 1.02 + 1.15 / (1 + absSpd * 0.14);
    w.stridePhase += absSpd * safeDt * phaseRate;
  }
}

export function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
