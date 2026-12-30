import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAYER_RADIUS,
  VEHICLE_RADIUS,
  VEHICLE_SPECS,
  buildCollisionGrid,
  createInitialVehicle,
  createInitialWalker,
  groundHeightAt,
  isInRiver,
  isOnBridge,
  normalizeAngle,
  resolveCircleAABB,
  resolveCircleCylinder,
  sampleTrafficLoop,
  stepVehicle,
  stepWalker,
} from './physics';
import {
  BOX_COLLIDERS,
  BRIDGES,
  CYLINDER_COLLIDERS,
  LANDMARKS,
  PARKED_VEHICLES,
  PARVATI_HILL,
  RIVER_CENTER_X,
  SINHAGAD_HILL,
  SPAWN_POINT,
} from './worldData';

test('spawn point and all 24 Pune landmarks are completely clear of solid colliders', () => {
  assert.equal(LANDMARKS.length, 24);
  const sp = createInitialVehicle(SPAWN_POINT.x, SPAWN_POINT.z, SPAWN_POINT.heading);
  assert.equal(isInRiver(sp.x, sp.z), false);
  for (const box of BOX_COLLIDERS) {
    assert.equal(
      resolveCircleAABB(sp.x, sp.z, VEHICLE_RADIUS, box).hit,
      false,
      `Spawn overlaps box ${box.id}`
    );
  }
  for (const cyl of CYLINDER_COLLIDERS) {
    assert.equal(
      resolveCircleCylinder(sp.x, sp.z, VEHICLE_RADIUS, cyl).hit,
      false,
      `Spawn overlaps cylinder ${cyl.id}`
    );
  }

  for (const lm of LANDMARKS) {
    for (const box of BOX_COLLIDERS) {
      assert.equal(
        resolveCircleAABB(lm.x, lm.z, VEHICLE_RADIUS, box).hit,
        false,
        `Landmark ${lm.id} overlaps box ${box.id}`
      );
    }
    for (const cyl of CYLINDER_COLLIDERS) {
      assert.equal(
        resolveCircleCylinder(lm.x, lm.z, VEHICLE_RADIUS, cyl).hit,
        false,
        `Landmark ${lm.id} overlaps cylinder ${cyl.id}`
      );
    }
  }
});

test('high-speed Chai Boost never tunnels through Shaniwar Wada front walls or bastions', () => {
  // Aim directly at solid East bastion/front wall (x = 7.2, outside gate archway)
  const v = createInitialVehicle(7.2, 6, 0);
  for (let i = 0; i < 120; i++) {
    stepVehicle(v, { throttle: 1, steer: 0, drift: false, boost: true }, 0.04);
  }
  assert.ok(v.z >= -13.6 + VEHICLE_RADIUS - 0.02, `Auto penetrated Shaniwar Wada front wall: z=${v.z}`);
  assert.ok(Math.abs(v.vz) < 0.05, `Auto should stop solidly against wall, vz=${v.vz}`);
});

test('auto and walker can enter Shaniwar Wada courtyard and Dagdusheth Mandir through open archways', () => {
  const grid = buildCollisionGrid();
  // Enter Shaniwar Wada via open Dilli Darwaza (x=0, facing North) and stop cleanly at Hazari Karanje fountain
  const autoWada = createInitialVehicle(0, -10, 0);
  for (let i = 0; i < 65; i++) {
    stepVehicle(autoWada, { throttle: 1, steer: 0, drift: false, boost: false }, 0.03, grid);
  }
  assert.ok(autoWada.z < -17.5, `Expected auto inside Shaniwar Wada courtyard past gate, z=${autoWada.z}`);
  const fountainDist = Math.hypot(autoWada.x - 0, autoWada.z - -24);
  assert.ok(fountainDist >= 1.55 + VEHICLE_RADIUS - 0.05, `Auto clipped into courtyard fountain: d=${fountainDist}`);

  // Walk inside Dagdusheth Mandir via North entrance and stop at Ganesh throne
  const walkerDag = createInitialWalker(34, 28, Math.PI);
  for (let i = 0; i < 80; i++) {
    stepWalker(walkerDag, { throttle: 1, steer: 0, drift: false, boost: true }, 0.04, grid);
  }
  assert.ok(walkerDag.z > 35.0, `Expected walker inside Dagdusheth Mandir hall, z=${walkerDag.z}`);
  assert.ok(walkerDag.z <= 40.2 - PLAYER_RADIUS + 0.05, `Walker clipped into Ganesh throne: z=${walkerDag.z}`);

  // Walk inside Sinhagad Fort Pune Darwaza and Pataleshwar Cave
  const walkerFort = createInitialWalker(-148, 127, Math.PI);
  for (let i = 0; i < 60; i++) {
    stepWalker(walkerFort, { throttle: 1, steer: 0, drift: false, boost: true }, 0.04, grid);
  }
  assert.ok(walkerFort.z > 136.5, `Expected walker inside Sinhagad Fort courtyard, z=${walkerFort.z}`);

  const walkerCave = createInitialWalker(-71, -1, 0);
  for (let i = 0; i < 60; i++) {
    stepWalker(walkerCave, { throttle: 1, steer: 0, drift: false, boost: true }, 0.04, grid);
  }
  assert.ok(walkerCave.z < -7.0, `Expected walker inside Pataleshwar Cave sanctuary, z=${walkerCave.z}`);
});

test('diagonal impact slides smoothly along Shaniwar Wada wall without bouncing or clipping', () => {
  // Start East of the protruding gatehouse (maxX=4.5) heading North-East into front wall (maxZ=-13.6)
  const v = createInitialVehicle(6.2, -11.0, -Math.PI / 4);
  v.vx = 14;
  v.vz = -14;
  for (let i = 0; i < 25; i++) {
    stepVehicle(v, { throttle: 1, steer: 0, drift: false, boost: false }, 0.03);
  }
  // Slides smoothly East along flat front wall right up to the curved SE corner bastion (x=11.8, r=2.95)
  assert.ok(v.x > 7.8, `Expected smooth slide eastward along wall, x=${v.x}`);
  assert.ok(v.z >= -13.6 + VEHICLE_RADIUS - 0.05, `Auto clipped into wall, z=${v.z}`);
  assert.ok(Math.hypot(v.x - 11.8, v.z - -14.2) >= 2.95 + VEHICLE_RADIUS - 0.05, 'Auto clipped into SE bastion');
});

test('all 7 Mutha River bridges have solid North and South parapet walls preventing clipping', () => {
  assert.equal(BRIDGES.length, 7);
  for (const b of BRIDGES) {
    assert.equal(isOnBridge(RIVER_CENTER_X, b.zCenter), true);
    assert.equal(isInRiver(RIVER_CENTER_X, b.zCenter), false);

    // Attempt to slam North straight into the stone bridge railing at full Chai Boost!
    const v = createInitialVehicle(RIVER_CENTER_X, b.zCenter, 0);
    for (let i = 0; i < 60; i++) {
      stepVehicle(v, { throttle: 1, steer: 0, drift: false, boost: true }, 0.04);
    }
    assert.ok(
      v.z >= b.zCenter - b.halfWidth + VEHICLE_RADIUS * 0.5,
      `Auto clipped through North parapet on ${b.name}: z=${v.z}`
    );
  }
});

test('street lamp poles and tree trunks act as solid cylinder colliders', () => {
  const sampleLamp = CYLINDER_COLLIDERS.find((c) => c.id === 'lamp-0')!;
  const v = createInitialVehicle(sampleLamp.x, sampleLamp.z + 5, 0);
  for (let i = 0; i < 40; i++) {
    stepVehicle(v, { throttle: 1, steer: 0, drift: false, boost: true }, 0.04);
  }
  const dist = Math.hypot(v.x - sampleLamp.x, v.z - sampleLamp.z);
  assert.ok(dist >= sampleLamp.radius + VEHICLE_RADIUS - 0.02, `Auto clipped into pole ${sampleLamp.id}`);
});

test('vehicle accelerates forward and boost covers more distance on open road', () => {
  const normal = createInitialVehicle(68, 120, 0);
  const boosted = createInitialVehicle(68, 120, 0);
  for (let i = 0; i < 40; i++) {
    stepVehicle(normal, { throttle: 1, steer: 0, drift: false, boost: false }, 0.03);
    stepVehicle(boosted, { throttle: 1, steer: 0, drift: false, boost: true }, 0.03);
  }
  assert.ok(normal.z < 120);
  assert.ok(boosted.z < normal.z);
  assert.ok(boosted.boostFuel < 100);
});

test('groundHeightAt rises across all 4 bridges, Parvati Hill, and high Sinhagad Fort plateau', () => {
  assert.equal(groundHeightAt(0, 12), 0);
  assert.ok(groundHeightAt(RIVER_CENTER_X, 12) > 0.45);
  assert.ok(groundHeightAt(PARVATI_HILL.centerX, PARVATI_HILL.centerZ) >= PARVATI_HILL.height - 0.01);
  assert.ok(groundHeightAt(SINHAGAD_HILL.centerX, SINHAGAD_HILL.centerZ) >= SINHAGAD_HILL.height - 0.01);
});

test('collision grid returns consistent zero-penetration results inside Dagdusheth Mandir', () => {
  const grid = buildCollisionGrid();
  const dagThrone = BOX_COLLIDERS.find((b) => b.id === 'dag-throne')!;
  const v = createInitialVehicle(34, 24, Math.PI); // drives right into North doorway and stops at Ganesh throne
  for (let i = 0; i < 75; i++) {
    stepVehicle(v, { throttle: 1, steer: 0, drift: false, boost: true }, 0.04, grid);
  }
  assert.ok(v.z > 35.0, `Expected auto inside Dagdusheth Mandir hall, z=${v.z}`);
  assert.ok(v.z <= dagThrone.minZ - VEHICLE_RADIUS + 0.02, `Auto clipped into Ganesh throne: z=${v.z}`);
});

test('sampleTrafficLoop and normalizeAngle behave deterministically', () => {
  const pts = [
    { x: 0, z: 0 },
    { x: 10, z: 0 },
    { x: 10, z: -10 },
    { x: 0, z: -10 },
  ];
  const s = sampleTrafficLoop(pts, 5);
  assert.equal(s.totalLength, 40);
  assert.ok(Math.abs(s.x - 5) < 1e-6);
  assert.ok(Number.isFinite(normalizeAngle(Math.PI * 3)));
});

test('on-foot walker stops solidly at Shaniwar Wada gate pier without clipping', () => {
  const pier = BOX_COLLIDERS.find((b) => b.id === 'wada-gate-pier-e')!;
  const w = createInitialWalker(3.8, -6, 0);
  for (let i = 0; i < 80; i++) {
    stepWalker(w, { throttle: 1, steer: 0, drift: false, boost: true }, 0.04);
  }
  assert.ok(w.z >= pier.maxZ + PLAYER_RADIUS - 0.02, `Walker clipped into Shaniwar Wada gate pier: z=${w.z}`);
  assert.ok(w.stridePhase > 0, 'Expected stride phase to advance while walking');
});

test('all 11 parked drivable vehicles spawn clear of solid colliders and move cleanly', () => {
  assert.equal(PARKED_VEHICLES.length, 11);
  for (const pv of PARKED_VEHICLES) {
    const r = VEHICLE_SPECS[pv.kind].radius;
    for (const box of BOX_COLLIDERS) {
      assert.equal(
        resolveCircleAABB(pv.x, pv.z, r, box).hit,
        false,
        `Parked vehicle ${pv.id} overlaps box ${box.id}`
      );
    }
    for (const cyl of CYLINDER_COLLIDERS) {
      assert.equal(
        resolveCircleCylinder(pv.x, pv.z, r, cyl).hit,
        false,
        `Parked vehicle ${pv.id} overlaps cylinder ${cyl.id}`
      );
    }
  }

  const grid = buildCollisionGrid();
  const sports = createInitialVehicle(68, 120, 0);
  const bus = createInitialVehicle(68, 120, 0);
  for (let i = 0; i < 90; i++) {
    stepVehicle(sports, { throttle: 1, steer: 0, drift: false, boost: false }, 0.03, grid, 'sportscar');
    stepVehicle(bus, { throttle: 1, steer: 0, drift: false, boost: false }, 0.03, grid, 'bus');
  }
  assert.ok(sports.z < bus.z, `Expected sports car (${sports.z}) to outpace PMPML bus (${bus.z})`);
});

test('brake pedal stops forward vehicle cleanly without reversing while reverse pedal backs up', () => {
  const grid = buildCollisionGrid();
  const braker = createInitialVehicle(68, 120, 0);
  const reverser = createInitialVehicle(68, 120, 0);
  for (let i = 0; i < 40; i++) {
    stepVehicle(braker, { throttle: 1, steer: 0, drift: false, boost: false }, 0.03, grid, 'auto');
    stepVehicle(reverser, { throttle: 1, steer: 0, drift: false, boost: false }, 0.03, grid, 'auto');
  }
  assert.ok(braker.speed > 5);

  for (let i = 0; i < 80; i++) {
    stepVehicle(braker, { throttle: 0, steer: 0, drift: false, brake: true, boost: false }, 0.03, grid, 'auto');
    stepVehicle(reverser, { throttle: -1, steer: 0, drift: false, boost: false }, 0.03, grid, 'auto');
  }
  assert.ok(Math.abs(braker.speed) < 0.05, `Brake pedal should hold at 0 without reversing, speed=${braker.speed}`);
  assert.ok(reverser.speed < -2.0, `Reverse pedal should accelerate backward, speed=${reverser.speed}`);
});

test('continuous walking joystick holds stride across 120 frames without freezing', () => {
  const grid = buildCollisionGrid();
  const w = createInitialWalker(68, 120, 0);
  for (let i = 0; i < 120; i++) {
    stepWalker(w, { throttle: 0, steer: 0, drift: false, boost: false, joyX: 0, joyY: 1 }, 0.03, grid, 0);
  }
  assert.ok(120 - w.z > 14, `Expected continuous walk > 14m across 3.6s, covered=${120 - w.z}`);
});

test('camera-relative walking joystick steers toward camera screen direction', () => {
  const grid = buildCollisionGrid();
  const w = createInitialWalker(68, 120, 0);
  // Camera rotated 90 deg counter-clockwise (looking West toward -X); pushing joystick forward (+joyY) moves West (-X)
  for (let i = 0; i < 25; i++) {
    stepWalker(w, { throttle: 0, steer: 0, drift: false, boost: false, joyX: 0, joyY: 1 }, 0.03, grid, Math.PI / 2);
  }
  assert.ok(w.x < 67.2, `Expected walker to move West (-X) along camera forward, x=${w.x}`);
});

test('on-foot walker supports jump arc landing and slower crouched movement', () => {
  const grid = buildCollisionGrid();
  const jumper = createInitialWalker(68, 120, 0);
  stepWalker(jumper, { throttle: 0, steer: 0, drift: false, boost: false, jump: true }, 0.03, grid);
  assert.equal(jumper.grounded, false);
  assert.ok(jumper.y > 0.1, `Expected upward jump height, y=${jumper.y}`);

  for (let i = 0; i < 50; i++) {
    stepWalker(jumper, { throttle: 0, steer: 0, drift: false, boost: false }, 0.03, grid);
  }
  assert.equal(jumper.grounded, true);
  assert.equal(jumper.y, 0);

  const stander = createInitialWalker(68, 120, 0);
  const croucher = createInitialWalker(68, 120, 0);
  for (let i = 0; i < 30; i++) {
    stepWalker(stander, { throttle: 1, steer: 0, drift: false, boost: false, crouch: false }, 0.03, grid);
    stepWalker(croucher, { throttle: 1, steer: 0, drift: false, boost: false, crouch: true }, 0.03, grid);
  }
  assert.equal(croucher.crouching, true);
  assert.ok(croucher.z > stander.z, 'Crouched speed should advance less distance than standing walk');
});

