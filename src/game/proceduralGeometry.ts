import * as THREE from 'three';

/**
 * Deterministic 3D hash noise for organic procedural vertex displacement
 * (keeps silhouettes repeatable across reloads with zero Math.random jitter).
 */
function hash3(x: number, y: number, z: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Creates a fluted Pune heritage cast-iron lamp column via LatheGeometry.
 * Bottom-pivoted at y = 0, total height = 5.25m.
 */
export function createHeritageLampPostGeometry(lowPoly = false): THREE.LatheGeometry {
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.36, 0.0),
    new THREE.Vector2(0.36, 0.14),
    new THREE.Vector2(0.28, 0.22),
    new THREE.Vector2(0.26, 0.62),
    new THREE.Vector2(0.32, 0.72), // lower collar torus
    new THREE.Vector2(0.2, 0.86),
    new THREE.Vector2(0.16, 1.35),
    new THREE.Vector2(0.2, 1.44), // mid decorative band
    new THREE.Vector2(0.135, 1.54),
    new THREE.Vector2(0.105, 4.75),
    new THREE.Vector2(0.19, 4.9), // capital flare
    new THREE.Vector2(0.125, 5.04),
    new THREE.Vector2(0.22, 5.18), // lantern gallery dish
    new THREE.Vector2(0.0, 5.2),
  ];
  const geo = new THREE.LatheGeometry(profile, lowPoly ? 8 : 12);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates an ornate pagoda-like heritage lamp cupola hood with spire finial.
 * Bottom-pivoted at y = 0, fits cleanly above a 0.28m lantern globe.
 */
export function createHeritageLampHoodGeometry(lowPoly = false): THREE.LatheGeometry {
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.46, 0.0),
    new THREE.Vector2(0.42, 0.06),
    new THREE.Vector2(0.24, 0.22),
    new THREE.Vector2(0.11, 0.34),
    new THREE.Vector2(0.06, 0.44),
    new THREE.Vector2(0.0, 0.56), // finial spire tip
  ];
  const geo = new THREE.LatheGeometry(profile, lowPoly ? 6 : 10);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a flared Pune rain-tree trunk with organic root buttresses.
 * Bottom-pivoted at y = 0, height = 3.9m.
 */
export function createFlaredTreeTrunkGeometry(lowPoly = false): THREE.LatheGeometry {
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.66, 0.0), // wide root flare grounded cleanly
    new THREE.Vector2(0.5, 0.36),
    new THREE.Vector2(0.38, 0.95),
    new THREE.Vector2(0.32, 2.0),
    new THREE.Vector2(0.28, 3.05),
    new THREE.Vector2(0.34, 3.65), // slight crotch flare where limbs split
    new THREE.Vector2(0.22, 3.92),
    new THREE.Vector2(0.0, 3.95),
  ];
  const segs = lowPoly ? 6 : 9;
  const geo = new THREE.LatheGeometry(profile, segs);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Gentle root fluting near base (subtle organic buttresses)
    if (y < 1.1) {
      const angle = Math.atan2(z, x);
      const flute = 1.0 + Math.cos(angle * 4) * 0.14 * (1.0 - y / 1.1);
      pos.setX(i, x * flute);
      pos.setZ(i, z * flute);
    }
    // Slight natural S-curve lean
    const sway = Math.sin(y * 0.8) * 0.08;
    pos.setX(i, pos.getX(i) + sway);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a sweeping curved rain-tree limb (TubeGeometry along CatmullRomCurve3).
 * Starts near (0,0,0) and arches upward and outward to (+1.9, +1.25, 0).
 */
export function createTreeBranchGeometry(lowPoly = false): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.55, 0.42, 0.08),
    new THREE.Vector3(1.25, 0.92, -0.05),
    new THREE.Vector3(1.9, 1.18, 0.0),
  ]);
  const geo = new THREE.TubeGeometry(curve, lowPoly ? 4 : 6, 0.11, lowPoly ? 4 : 6, false);
  // Taper tube vertices toward branch tip
  const pos = geo.attributes.position;
  const radialSegs = (lowPoly ? 4 : 6) + 1;
  const tubularSegs = lowPoly ? 4 : 6;
  const center = new THREE.Vector3();
  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, center);
    const taper = THREE.MathUtils.lerp(1.45, 0.42, t);
    for (let j = 0; j < radialSegs; j++) {
      const idx = i * radialSegs + j;
      if (idx >= pos.count) continue;
      pos.setXYZ(
        idx,
        center.x + (pos.getX(idx) - center.x) * taper,
        center.y + (pos.getY(idx) - center.y) * taper,
        center.z + (pos.getZ(idx) - center.z) * taper
      );
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates an organically sculpted layered rain-tree foliage cluster.
 * Uses deterministic displacement on an icosahedron so canopies look lush, not geometric.
 */
export function createOrganicCanopyGeometry(radius = 2.65, lowPoly = false): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, lowPoly ? 1 : 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = hash3(Math.round(x * 10) * 0.1, Math.round(y * 10) * 0.1, Math.round(z * 10) * 0.1);
    const wave = Math.sin(x * 0.9 + z * 0.7) * 0.1 + Math.cos(z * 1.1 - y * 0.8) * 0.08;
    const factor = 0.86 + n * 0.24 + wave;
    // Slightly flatten underside like real Pune umbrella rain trees
    const yFlatten = y < 0 ? 0.56 : 0.72;
    pos.setXYZ(i, x * factor, y * yFlatten * (0.92 + n * 0.14), z * factor);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a carved Deccan basalt heritage bollard via LatheGeometry.
 * Bottom-pivoted at y = 0, height = 0.88m.
 */
export function createBasaltBollardGeometry(lowPoly = false): THREE.LatheGeometry {
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.24, 0.0),
    new THREE.Vector2(0.22, 0.14),
    new THREE.Vector2(0.16, 0.22),
    new THREE.Vector2(0.15, 0.62),
    new THREE.Vector2(0.19, 0.68), // carved groove band
    new THREE.Vector2(0.14, 0.74),
    new THREE.Vector2(0.12, 0.82),
    new THREE.Vector2(0.05, 0.87),
    new THREE.Vector2(0.0, 0.88),
  ];
  const geo = new THREE.LatheGeometry(profile, lowPoly ? 7 : 10);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a turned sandstone decorative planter urn via LatheGeometry.
 * Bottom-pivoted at y = 0, height = 0.68m.
 */
export function createPlanterUrnGeometry(lowPoly = false): THREE.LatheGeometry {
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.36, 0.0),
    new THREE.Vector2(0.32, 0.09),
    new THREE.Vector2(0.22, 0.18),
    new THREE.Vector2(0.38, 0.36),
    new THREE.Vector2(0.46, 0.56),
    new THREE.Vector2(0.52, 0.63), // flared rim lip
    new THREE.Vector2(0.44, 0.68),
    new THREE.Vector2(0.38, 0.58), // hollow soil seat
    new THREE.Vector2(0.0, 0.54),
  ];
  const geo = new THREE.LatheGeometry(profile, lowPoly ? 8 : 12);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a faceted Sahyadri Deccan basalt rock boulder via displaced dodecahedron.
 * Bottom-centered near y = 0 so boulders sit naturally embedded in soil/riverbanks.
 */
export function createBasaltRockGeometry(): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(1.0, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = hash3(Math.round(x * 4) * 0.25, Math.round(y * 4) * 0.25, Math.round(z * 4) * 0.25);
    const scale = 0.78 + n * 0.42;
    pos.setXYZ(i, x * scale * 1.18, y * scale * 0.62, z * scale * 1.05);
  }
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    geo.translate(0, -geo.boundingBox.min.y * 0.72, 0);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a ribbed rooftop overhead water tank (iconic Pune Sintex profile).
 * Bottom-pivoted at y = 0, height = 1.12m, diameter ~0.92m.
 */
export function createWaterTankGeometry(lowPoly = false): THREE.LatheGeometry {
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.45, 0.0),
    new THREE.Vector2(0.46, 0.16),
    new THREE.Vector2(0.42, 0.22), // rib 1
    new THREE.Vector2(0.46, 0.28),
    new THREE.Vector2(0.46, 0.44),
    new THREE.Vector2(0.42, 0.5), // rib 2
    new THREE.Vector2(0.46, 0.56),
    new THREE.Vector2(0.46, 0.72),
    new THREE.Vector2(0.42, 0.78), // rib 3
    new THREE.Vector2(0.46, 0.84),
    new THREE.Vector2(0.41, 0.96),
    new THREE.Vector2(0.24, 1.02),
    new THREE.Vector2(0.24, 1.1), // manhole lid
    new THREE.Vector2(0.0, 1.12),
  ];
  const geo = new THREE.LatheGeometry(profile, lowPoly ? 8 : 12);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a traditional rounded brass chai tapri kettle via LatheGeometry.
 * Bottom-pivoted at y = 0, height = 0.34m.
 */
export function createChaiKettleGeometry(): THREE.LatheGeometry {
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.14, 0.0),
    new THREE.Vector2(0.19, 0.08),
    new THREE.Vector2(0.18, 0.18),
    new THREE.Vector2(0.11, 0.25),
    new THREE.Vector2(0.13, 0.27),
    new THREE.Vector2(0.09, 0.29),
    new THREE.Vector2(0.03, 0.32),
    new THREE.Vector2(0.04, 0.34), // lid knob
    new THREE.Vector2(0.0, 0.34),
  ];
  const geo = new THREE.LatheGeometry(profile, 10);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a beveled pointed Maratha archway surround via ExtrudeGeometry.
 * Centered horizontally around X = 0, bottom at Y = 0, opening fits a shop door.
 */
export function createMarathaArchSurroundGeometry(
  outerW = 2.68,
  outerH = 2.65,
  depth = 0.22
): THREE.ExtrudeGeometry {
  const halfW = outerW * 0.5;
  const openHalfW = outerW * 0.36;
  const springY = outerH * 0.58;
  const peakY = outerH * 0.88;

  const shape = new THREE.Shape();
  shape.moveTo(-halfW, 0);
  shape.lineTo(halfW, 0);
  shape.lineTo(halfW, outerH);
  shape.lineTo(-halfW, outerH);
  shape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(-openHalfW, 0);
  hole.lineTo(-openHalfW, springY);
  hole.quadraticCurveTo(-openHalfW * 0.65, peakY - 0.12, 0, peakY);
  hole.quadraticCurveTo(openHalfW * 0.65, peakY - 0.12, openHalfW, springY);
  hole.lineTo(openHalfW, 0);
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.035,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a beveled curved cantilevered roof shell for PMPML bus shelters via ExtrudeGeometry.
 * Centered on X, length = width along X.
 */
export function createCurvedShelterRoofGeometry(width = 5.2, depth = 2.4): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const hd = depth * 0.5;
  shape.moveTo(-hd, 0.02);
  shape.quadraticCurveTo(0, 0.38, hd, -0.14);
  shape.lineTo(hd, -0.26);
  shape.quadraticCurveTo(0, 0.24, -hd, -0.09);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 2,
    curveSegments: 8,
  });
  // Extrude runs along +Z; rotate so arch spans Z and width spans X
  geo.rotateY(Math.PI / 2);
  geo.translate(-width * 0.5, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a decorative turned terracotta finial cap for Pune wada roofs.
 * Bottom-pivoted at y = 0, height = 0.52m.
 */
export function createRoofFinialGeometry(): THREE.LatheGeometry {
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.18, 0.0),
    new THREE.Vector2(0.12, 0.08),
    new THREE.Vector2(0.15, 0.18),
    new THREE.Vector2(0.09, 0.28),
    new THREE.Vector2(0.04, 0.42),
    new THREE.Vector2(0.0, 0.52),
  ];
  const geo = new THREE.LatheGeometry(profile, 7);
  geo.computeVertexNormals();
  return geo;
}
