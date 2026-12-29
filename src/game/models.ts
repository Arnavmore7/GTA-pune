import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';
import type { WadaBlock } from './worldData';

export interface PlayerCharacterRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  torsoMesh: THREE.Mesh;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftShin: THREE.Group;
  rightShin: THREE.Group;
}

export interface AutoRickshawRig {
  group: THREE.Group;
  bodyTilt: THREE.Group;
  frontFork: THREE.Group;
  wheels: THREE.Mesh[];
  driverRig?: PlayerCharacterRig;
  headlightMat: THREE.MeshStandardMaterial;
  tailLightMat: THREE.MeshStandardMaterial;
  boostGlowMat: THREE.MeshBasicMaterial;
}

export type PlayerVehicleRig = AutoRickshawRig;

/**
 * Realistic Articulated 3D Pune Character Model:
 * Sculpted facial features (nose bridge, ears, eyes w/ sclera+iris, curled Maratha moustache),
 * layered diagonal Maharashtrian saffron pagdi/pheta turban, tailored cream cotton kurta
 * with flared side-slit skirt & placket, curved TubeGeometry maroon-gold uparne/gamcha shawl,
 * draped pleated off-white dhoti, articulated elbows & knees, and leather Kolhapuri chappals.
 * Faces -Z in Pune Drift world space via inner root rotation.
 */
export function createPlayerCharacter(options?: {
  height?: number;
  seated?: boolean;
  includeShadow?: boolean;
  textures?: ProceduralTextureSet;
}): PlayerCharacterRig {
  const targetHeight = options?.height ?? 1.84;
  const baseScale = targetHeight / 2.58;
  const seated = options?.seated ?? false;

  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.rotation.y = Math.PI; // Inner +Z faces -Z forward in world space
  bodyGroup.scale.setScalar(baseScale);
  group.add(bodyGroup);

  if (options?.includeShadow && options.textures) {
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.18, 1.18),
      new THREE.MeshBasicMaterial({
        map: options.textures.contactShadow,
        transparent: true,
        depthWrite: false,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;
    group.add(shadow);
  }

  // Realistic cloth & skin PBR materials
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc27e42, roughness: 0.54, metalness: 0.02 });
  const skinShadeMat = new THREE.MeshStandardMaterial({ color: 0xad6b34, roughness: 0.58 });
  const kurtaMat = new THREE.MeshStandardMaterial({ color: 0xf4ecd8, roughness: 0.88, metalness: 0.02 });
  const kurtaTrimMat = new THREE.MeshStandardMaterial({ color: 0xe3d6b8, roughness: 0.82 });
  const dhotiMat = new THREE.MeshStandardMaterial({ color: 0xe9e3d2, roughness: 0.92 });
  const dhotiShadowMat = new THREE.MeshStandardMaterial({ color: 0xd9d1bd, roughness: 0.94 });
  const shawlMat = new THREE.MeshStandardMaterial({ color: 0x8b2332, roughness: 0.82 });
  const zariGoldMat = new THREE.MeshStandardMaterial({ color: 0xd9a438, roughness: 0.35, metalness: 0.55 });
  const turbanMat = new THREE.MeshStandardMaterial({ color: 0xd97b1e, roughness: 0.78 });
  const turbanDarkMat = new THREE.MeshStandardMaterial({ color: 0xc26514, roughness: 0.82 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x5c3419, roughness: 0.65 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0x2d1a0d, roughness: 0.9 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1b1715, roughness: 0.88 });
  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xfaf7f0, roughness: 0.25 });
  const buttonMat = new THREE.MeshStandardMaterial({ color: 0xc99c38, roughness: 0.35, metalness: 0.65 });

  const createMesh = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x = 0,
    y = 0,
    z = 0
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  // --- LOWER BODY: DRAPED DHOTI WAIST & ARTICULATED LEGS ---
  const dhotiWaist = createMesh(new THREE.CylinderGeometry(0.33, 0.39, 0.42, 24), dhotiMat, 0, 1.0, 0);
  dhotiWaist.scale.set(1.06, 1, 0.86);
  bodyGroup.add(dhotiWaist);

  // Layered center dhoti front pleats + tucked border
  const pleatMain = createMesh(new THREE.BoxGeometry(0.15, 0.66, 0.08), dhotiMat, 0, 0.6, 0.24);
  const pleatSubL = createMesh(new THREE.BoxGeometry(0.05, 0.62, 0.06), dhotiShadowMat, -0.08, 0.61, 0.22);
  pleatSubL.rotation.z = -0.05;
  const pleatSubR = createMesh(new THREE.BoxGeometry(0.05, 0.62, 0.06), dhotiShadowMat, 0.08, 0.61, 0.22);
  pleatSubR.rotation.z = 0.05;
  const pleatHem = createMesh(new THREE.BoxGeometry(0.155, 0.04, 0.085), zariGoldMat, 0, 0.28, 0.24);
  bodyGroup.add(pleatMain, pleatSubL, pleatSubR, pleatHem);

  const hipY = 0.92;
  const makeDhotiLeg = (side: -1 | 1): { leg: THREE.Group; shin: THREE.Group } => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.165, hipY, 0);

    // Sculpted draped upper dhoti thigh
    const thigh = createMesh(new THREE.CylinderGeometry(0.19, 0.155, 0.44, 18), dhotiMat, 0, -0.22, 0);
    thigh.scale.set(1.02, 1, 1.08);
    const foldRing = createMesh(new THREE.TorusGeometry(0.155, 0.024, 8, 16), dhotiShadowMat, 0, -0.4, 0);
    foldRing.rotation.x = Math.PI / 2 + 0.12;
    leg.add(thigh, foldRing);

    // Articulated knee pivot -> draped calf wrap + bare ankle + sculpted Kolhapuri chappal
    const shin = new THREE.Group();
    shin.position.set(0, -0.42, 0);

    const upperShin = createMesh(new THREE.CylinderGeometry(0.145, 0.105, 0.22, 16), dhotiMat, 0, -0.1, 0);
    const calfSkin = createMesh(new THREE.CylinderGeometry(0.072, 0.058, 0.23, 14), skinMat, 0, -0.27, 0);
    const ankleBand = createMesh(new THREE.CylinderGeometry(0.062, 0.066, 0.06, 12), skinMat, 0, -0.39, 0);

    // Foot + sculpted Kolhapuri leather chappal (sole, raised heel, criss-cross leather strap & toe ring)
    const foot = createMesh(new THREE.BoxGeometry(0.12, 0.065, 0.24), skinMat, 0, -0.435, 0.055);
    const toes = createMesh(new THREE.SphereGeometry(0.058, 10, 8), skinMat, 0, -0.44, 0.16);
    toes.scale.set(1.04, 0.56, 0.9);
    const sole = createMesh(new THREE.BoxGeometry(0.145, 0.028, 0.295), soleMat, 0, -0.48, 0.06);
    const heel = createMesh(new THREE.BoxGeometry(0.138, 0.022, 0.09), soleMat, 0, -0.49, -0.04);
    const vampStrap = createMesh(new THREE.BoxGeometry(0.148, 0.032, 0.075), leatherMat, 0, -0.42, 0.09);
    const toeStrap = createMesh(new THREE.TorusGeometry(0.028, 0.01, 6, 10), leatherMat, side * -0.025, -0.435, 0.155);
    toeStrap.rotation.x = Math.PI / 2;

    shin.add(upperShin, calfSkin, ankleBand, foot, toes, sole, heel, vampStrap, toeStrap);
    leg.add(shin);
    return { leg, shin };
  };

  const leftLegRig = makeDhotiLeg(-1);
  const rightLegRig = makeDhotiLeg(1);
  bodyGroup.add(leftLegRig.leg, rightLegRig.leg);

  // --- TORSO: TAILORED COTTON KURTA, COLLAR, PLACKET & CURVED GAMCHA SHAWL ---
  // Lathe profile gives realistic shoulder slope, chest fullness, waist nip, and flared kurta hem
  const kurtaProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.39, 0.02),
    new THREE.Vector2(0.365, 0.22),
    new THREE.Vector2(0.315, 0.48),
    new THREE.Vector2(0.355, 0.72),
    new THREE.Vector2(0.32, 0.85),
    new THREE.Vector2(0.15, 0.91),
    new THREE.Vector2(0.0, 0.91),
  ];
  const kurtaGeo = new THREE.LatheGeometry(kurtaProfile, 26);
  kurtaGeo.translate(0, -0.45, 0);
  const torsoMesh = createMesh(kurtaGeo, kurtaMat, 0, 1.47, 0);
  torsoMesh.scale.set(1.08, 1, 0.78);
  bodyGroup.add(torsoMesh);

  // Subtle chest shoulders cushion + mandarin bandhgala collar + front button placket
  const chestPad = createMesh(new THREE.SphereGeometry(0.31, 18, 14), kurtaMat, 0, 1.72, 0.02);
  chestPad.scale.set(1.26, 0.56, 0.8);
  const collar = createMesh(new THREE.CylinderGeometry(0.14, 0.15, 0.095, 20), kurtaTrimMat, 0, 1.93, 0.01);
  const collarRim = createMesh(new THREE.TorusGeometry(0.142, 0.016, 8, 20), zariGoldMat, 0, 1.97, 0.01);
  collarRim.rotation.x = Math.PI / 2;

  const placket = createMesh(new THREE.BoxGeometry(0.06, 0.34, 0.03), kurtaTrimMat, 0, 1.74, 0.255);
  placket.rotation.x = -0.06;
  bodyGroup.add(chestPad, collar, collarRim, placket);

  for (let i = 0; i < 4; i++) {
    const btn = createMesh(new THREE.SphereGeometry(0.014, 8, 8), buttonMat, 0, 1.85 - i * 0.075, 0.27);
    bodyGroup.add(btn);
  }

  // Maroon Kamarbandh waistband with gold trim
  const belt = createMesh(new THREE.TorusGeometry(0.335, 0.034, 10, 26), shawlMat, 0, 1.16, 0);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.06, 0.82, 1);
  const beltKnot = createMesh(new THREE.BoxGeometry(0.11, 0.12, 0.06), zariGoldMat, -0.18, 1.13, 0.27);
  bodyGroup.add(belt, beltKnot);

  // Sculpted curved Maroon Uparne / Gamcha Shawl draping seamlessly over right shoulder
  const shawlCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.24, 1.16, 0.26),
    new THREE.Vector3(0.26, 1.62, 0.26),
    new THREE.Vector3(0.25, 1.91, 0.12),
    new THREE.Vector3(0.25, 1.92, -0.12),
    new THREE.Vector3(0.25, 1.56, -0.25),
    new THREE.Vector3(0.23, 1.14, -0.26),
  ]);
  const shawlTube = createMesh(new THREE.TubeGeometry(shawlCurve, 28, 0.075, 10, false), shawlMat);
  shawlTube.scale.set(1.45, 1, 0.55);
  const shawlTrimFront = createMesh(new THREE.BoxGeometry(0.17, 0.04, 0.075), zariGoldMat, 0.27, 1.16, 0.255);
  const shawlTrimBack = createMesh(new THREE.BoxGeometry(0.17, 0.04, 0.075), zariGoldMat, 0.26, 1.14, -0.255);
  bodyGroup.add(shawlTube, shawlTrimFront, shawlTrimBack);

  // --- ARTICULATED ARMS (SHOULDER -> UPPER SLEEVE -> ELBOW -> FOREARM -> HAND) ---
  const makeArm = (side: -1 | 1): { arm: THREE.Group; forearm: THREE.Group } => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.4, 1.81, 0);

    const shoulderCap = createMesh(new THREE.SphereGeometry(0.105, 14, 12), kurtaMat, 0, -0.02, 0);
    const upperSleeve = createMesh(new THREE.CylinderGeometry(0.1, 0.088, 0.3, 14), kurtaMat, 0, -0.17, 0);

    const forearm = new THREE.Group();
    forearm.position.set(0, -0.31, 0);

    const lowerSleeve = createMesh(new THREE.CylinderGeometry(0.084, 0.072, 0.25, 14), kurtaMat, 0, -0.12, 0);
    const cuff = createMesh(new THREE.CylinderGeometry(0.075, 0.075, 0.035, 14), kurtaTrimMat, 0, -0.24, 0);
    const wrist = createMesh(new THREE.CylinderGeometry(0.052, 0.048, 0.05, 10), skinMat, 0, -0.27, 0);
    const palm = createMesh(new THREE.BoxGeometry(0.075, 0.1, 0.095), skinMat, 0, -0.33, 0.01);
    const thumb = createMesh(new THREE.CylinderGeometry(0.016, 0.018, 0.06, 8), skinMat, side * -0.04, -0.32, 0.045);
    thumb.rotation.x = 0.4;

    forearm.add(lowerSleeve, cuff, wrist, palm, thumb);
    arm.add(shoulderCap, upperSleeve, forearm);
    arm.rotation.z = side === -1 ? 0.12 : -0.12;
    return { arm, forearm };
  };
  const leftArmRig = makeArm(-1);
  const rightArmRig = makeArm(1);
  bodyGroup.add(leftArmRig.arm, rightArmRig.arm);

  // --- SCULPTED HEAD, FACIAL FEATURES & MULTI-FOLD MAHARASHTRIAN PAGDI ---
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.98, 0);

  const neck = createMesh(new THREE.CylinderGeometry(0.088, 0.112, 0.16, 14), skinMat, 0, 0.02, 0);
  const head = createMesh(new THREE.SphereGeometry(0.225, 28, 24), skinMat, 0, 0.25, 0);
  head.scale.set(0.92, 1.07, 0.96);

  // Jaw & chin taper + sculpted cheeks
  const chin = createMesh(new THREE.SphereGeometry(0.11, 14, 12), skinMat, 0, 0.1, 0.09);
  chin.scale.set(1.05, 0.72, 0.92);

  // Ears
  for (const sx of [-1, 1]) {
    const ear = createMesh(new THREE.SphereGeometry(0.045, 10, 8), skinShadeMat, sx * 0.21, 0.24, -0.01);
    ear.scale.set(0.36, 1.15, 0.75);
    headGroup.add(ear);
  }

  // Nose bridge + tip
  const noseBridge = createMesh(new THREE.BoxGeometry(0.04, 0.09, 0.05), skinMat, 0, 0.25, 0.21);
  noseBridge.rotation.x = -0.2;
  const noseTip = createMesh(new THREE.SphereGeometry(0.028, 10, 10), skinShadeMat, 0, 0.205, 0.232);

  // Detailed eyes (sclera + iris + eyebrows)
  for (const sx of [-1, 1]) {
    const sclera = createMesh(new THREE.SphereGeometry(0.028, 12, 10), scleraMat, sx * 0.078, 0.285, 0.196);
    sclera.scale.set(1.15, 0.8, 0.55);
    const iris = createMesh(new THREE.SphereGeometry(0.016, 10, 8), hairMat, sx * 0.078, 0.285, 0.208);
    const brow = createMesh(new THREE.BoxGeometry(0.068, 0.016, 0.02), hairMat, sx * 0.08, 0.328, 0.205);
    brow.rotation.z = sx * -0.08;
    headGroup.add(sclera, iris, brow);
  }

  // Natural mouth & curled Maratha moustache
  const lips = createMesh(new THREE.BoxGeometry(0.078, 0.018, 0.024), skinShadeMat, 0, 0.138, 0.205);
  for (const sx of [-1, 1]) {
    const stacheHalf = createMesh(new THREE.BoxGeometry(0.085, 0.024, 0.032), hairMat, sx * 0.04, 0.168, 0.214);
    stacheHalf.rotation.z = sx * 0.14;
    const tipCurl = createMesh(new THREE.SphereGeometry(0.016, 8, 8), hairMat, sx * 0.088, 0.178, 0.208);
    headGroup.add(stacheHalf, tipCurl);
  }

  // Layered Maharashtrian Saffron Pagdi / Pheta Turban (3 criss-cross folds + crown + side turra crest + tail)
  const turbanFold1 = createMesh(new THREE.TorusGeometry(0.215, 0.068, 14, 28), turbanMat, 0, 0.355, -0.01);
  turbanFold1.rotation.set(Math.PI / 2 - 0.18, 0.12, 0.12);
  const turbanFold2 = createMesh(new THREE.TorusGeometry(0.22, 0.064, 14, 28), turbanDarkMat, 0, 0.37, -0.01);
  turbanFold2.rotation.set(Math.PI / 2 - 0.14, -0.15, -0.14);
  const turbanBand = createMesh(new THREE.TorusGeometry(0.226, 0.04, 10, 26), zariGoldMat, 0, 0.34, 0.0);
  turbanBand.rotation.set(Math.PI / 2 - 0.12, 0, 0);
  const turbanCrown = createMesh(new THREE.SphereGeometry(0.225, 22, 16), turbanMat, 0, 0.41, -0.02);
  turbanCrown.scale.set(1.02, 0.68, 1.06);
  // Decorative side crest & draped pheta tail on back
  const turraFan = createMesh(new THREE.CylinderGeometry(0.06, 0.02, 0.16, 8), turbanMat, -0.18, 0.48, 0.04);
  turraFan.rotation.z = 0.55;
  const phetaTail = createMesh(new THREE.BoxGeometry(0.11, 0.3, 0.03), turbanDarkMat, 0.05, 0.22, -0.22);
  phetaTail.rotation.x = 0.22;

  headGroup.add(
    neck,
    head,
    chin,
    noseBridge,
    noseTip,
    lips,
    turbanFold1,
    turbanFold2,
    turbanBand,
    turbanCrown,
    turraFan,
    phetaTail
  );
  bodyGroup.add(headGroup);

  if (seated) {
    // Limb forward swing toward +Z inside rotated bodyGroup uses negative X rotation; knees bend +X; elbows bend -X
    pleatMain.visible = false;
    pleatSubL.visible = false;
    pleatSubR.visible = false;
    pleatHem.visible = false;
    leftLegRig.leg.rotation.x = -Math.PI * 0.42;
    rightLegRig.leg.rotation.x = -Math.PI * 0.42;
    leftLegRig.shin.rotation.x = Math.PI * 0.42;
    rightLegRig.shin.rotation.x = Math.PI * 0.42;
    leftArmRig.arm.rotation.x = -Math.PI * 0.24;
    leftArmRig.arm.rotation.z = -0.08;
    leftArmRig.forearm.rotation.x = -Math.PI * 0.28;
    rightArmRig.arm.rotation.x = -Math.PI * 0.24;
    rightArmRig.arm.rotation.z = 0.08;
    rightArmRig.forearm.rotation.x = -Math.PI * 0.28;
  }

  return {
    group,
    bodyGroup,
    torsoMesh,
    headGroup,
    leftArm: leftArmRig.arm,
    rightArm: rightArmRig.arm,
    leftForearm: leftArmRig.forearm,
    rightForearm: rightArmRig.forearm,
    leftLeg: leftLegRig.leg,
    rightLeg: rightLegRig.leg,
    leftShin: leftLegRig.shin,
    rightShin: rightLegRig.shin,
  };
}

/** Iconic Pune Black-and-Yellow Auto-Rickshaw (nose points toward -Z in local space) */
export function createAutoRickshaw(
  textures: ProceduralTextureSet,
  options?: { bodyColor?: number; roofColor?: number; includeDriver?: boolean }
): AutoRickshawRig {
  const group = new THREE.Group();
  const bodyTilt = new THREE.Group();
  group.add(bodyTilt);

  const yellowMat = new THREE.MeshPhysicalMaterial({
    color: options?.bodyColor ?? 0xf4b400,
    roughness: 0.22,
    metalness: 0.16,
    clearcoat: 0.92,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.35,
  });
  const blackMat = new THREE.MeshPhysicalMaterial({
    color: options?.roofColor ?? 0x1d2024,
    roughness: 0.44,
    metalness: 0.14,
    clearcoat: 0.55,
    clearcoatRoughness: 0.28,
  });
  const canvasRoofMat = new THREE.MeshStandardMaterial({
    color: 0x22201d,
    roughness: 0.92,
    metalness: 0.02,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd8dde3,
    roughness: 0.2,
    metalness: 0.88,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xaad4e6,
    roughness: 0.1,
    metalness: 0.05,
    transparent: true,
    opacity: 0.56,
    clearcoat: 1,
    depthWrite: false,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x1c1d1f,
    roughness: 0.92,
    metalness: 0.02,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x5c2c1d,
    roughness: 0.8,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffd566,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.6,
    roughness: 0.3,
  });
  const boostGlowMat = new THREE.MeshBasicMaterial({
    color: 0xffb703,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  // Ground contact shadow
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 3.8),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.03;
  group.add(shadowPlane);

  // Lower chassis floor
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.18, 2.35), blackMat);
  chassis.position.set(0, 0.42, 0.08);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  bodyTilt.add(chassis);

  // Iconic rounded front nose cowl (yellow top, black skirt)
  const noseBlack = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.46, 0.68), blackMat);
  noseBlack.position.set(0, 0.62, -0.92);
  noseBlack.castShadow = true;
  bodyTilt.add(noseBlack);

  const noseYellow = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.42, 0.64), yellowMat);
  noseYellow.position.set(0, 0.98, -0.94);
  noseYellow.castShadow = true;
  bodyTilt.add(noseYellow);

  // Rear passenger cabin tub (iconic black lower + yellow upper beltline!)
  const rearLower = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.48, 1.38), blackMat);
  rearLower.position.set(0, 0.68, 0.56);
  rearLower.castShadow = true;
  bodyTilt.add(rearLower);

  const rearYellow = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.36, 1.36), yellowMat);
  rearYellow.position.set(0, 1.06, 0.56);
  rearYellow.castShadow = true;
  bodyTilt.add(rearYellow);

  // Rear bench seat (visible through open sides)
  const seatBase = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.16, 0.55), seatMat);
  seatBase.position.set(0, 0.86, 0.72);
  bodyTilt.add(seatBase);

  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.52, 0.14), seatMat);
  seatBack.position.set(0, 1.12, 1.04);
  bodyTilt.add(seatBack);

  // Driver seat + handlebar column
  const driverSeat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.38), seatMat);
  driverSeat.position.set(0, 0.82, -0.2);
  bodyTilt.add(driverSeat);

  let driverRig: PlayerCharacterRig | undefined;
  if (options?.includeDriver) {
    driverRig = createPlayerCharacter({ height: 1.54, seated: true });
    driverRig.group.position.set(0, 0.32, -0.2);
    bodyTilt.add(driverRig.group);
  }

  const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.68, 8), chromeMat);
  handleBar.rotation.z = Math.PI / 2;
  handleBar.position.set(0, 1.24, -0.68);
  bodyTilt.add(handleBar);

  // Iconic brass/black MH-12 fare meter box on side!
  const meterBox = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.16), chromeMat);
  meterBox.position.set(0.58, 1.22, -0.58);
  bodyTilt.add(meterBox);

  // Canopy pillars (4 slender corner bars)
  const pillarGeo = new THREE.CylinderGeometry(0.03, 0.035, 0.88, 6);
  const pillarPositions = [
    [-0.56, 1.56, -0.82, -0.22],
    [0.56, 1.56, -0.82, -0.22],
    [-0.64, 1.56, 1.14, 0.06],
    [0.64, 1.56, 1.14, 0.06],
  ];
  for (const [px, py, pz, tiltX] of pillarPositions) {
    const p = new THREE.Mesh(pillarGeo, blackMat);
    p.position.set(px, py, pz);
    p.rotation.x = tiltX;
    p.castShadow = true;
    bodyTilt.add(p);
  }

  // Windshield pane & yellow visor frame
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 0.68), glassMat);
  windshield.position.set(0, 1.52, -0.88);
  windshield.rotation.x = -0.22;
  bodyTilt.add(windshield);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.1, 0.34), yellowMat);
  visor.position.set(0, 1.88, -0.92);
  bodyTilt.add(visor);

  // Classic arched black canvas canopy roof (flat horizontal half-cylinder crown)
  const roofMain = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.14, 2.02), canvasRoofMat);
  roofMain.position.set(0, 1.98, 0.12);
  roofMain.castShadow = true;
  bodyTilt.add(roofMain);

  const roofCrownGeo = new THREE.CylinderGeometry(0.69, 0.69, 1.98, 14, 1, false, 0, Math.PI);
  roofCrownGeo.rotateZ(Math.PI / 2);
  roofCrownGeo.rotateY(Math.PI / 2);
  const roofCrown = new THREE.Mesh(roofCrownGeo, canvasRoofMat);
  roofCrown.scale.set(1, 0.26, 1);
  roofCrown.position.set(0, 2.04, 0.12);
  bodyTilt.add(roofCrown);

  // Rear framed canopy back with wide clear window so player character is visible from chase view
  const rearFrameBottom = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.16, 0.08), canvasRoofMat);
  rearFrameBottom.position.set(0, 1.32, 1.19);
  const rearFrameTop = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.14, 0.08), canvasRoofMat);
  rearFrameTop.position.set(0, 1.88, 1.19);
  const rearFrameLeft = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.64, 0.08), canvasRoofMat);
  rearFrameLeft.position.set(-0.58, 1.58, 1.19);
  const rearFrameRight = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.64, 0.08), canvasRoofMat);
  rearFrameRight.position.set(0.58, 1.58, 1.19);
  const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.48), glassMat);
  rearGlass.position.set(0, 1.6, 1.18);
  rearGlass.rotation.y = Math.PI;
  bodyTilt.add(rearFrameBottom, rearFrameTop, rearFrameLeft, rearFrameRight, rearGlass);

  // MH-12 yellow number plate
  const plateMat = new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.4 });
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.04), plateMat);
  plate.position.set(0, 0.68, 1.28);
  bodyTilt.add(plate);

  // Round chrome headlight bezel + glowing lens
  const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.12, 12), chromeMat);
  bezel.rotation.x = Math.PI / 2;
  bezel.position.set(0, 0.86, -1.28);
  bodyTilt.add(bezel);

  const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.12, 12), headlightMat);
  lamp.position.set(0, 0.86, -1.35);
  lamp.rotation.y = Math.PI;
  bodyTilt.add(lamp);

  // Dual tail lights & chrome bumper
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.12), chromeMat);
  bumper.position.set(0, 0.46, 1.29);
  bodyTilt.add(bumper);

  for (const sx of [-0.52, 0.52]) {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.06), tailLightMat);
    tail.position.set(sx, 0.72, 1.26);
    bodyTilt.add(tail);
  }

  // Side exhaust pipe + chai boost flame cone
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.48, 8), chromeMat);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(0.42, 0.34, 1.26);
  bodyTilt.add(exhaust);

  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.9, 8), boostGlowMat);
  flame.rotation.x = Math.PI / 2;
  flame.position.set(0.42, 0.34, 1.85);
  bodyTilt.add(flame);

  // Front fork + steered front wheel
  const wheels: THREE.Mesh[] = [];
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.18, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.2, 10);
  hubGeo.rotateZ(Math.PI / 2);

  const makeWheel = () => {
    const w = new THREE.Mesh(wheelGeo, rubberMat);
    w.castShadow = true;
    const hub = new THREE.Mesh(hubGeo, chromeMat);
    w.add(hub);
    wheels.push(w);
    return w;
  };

  const frontFork = new THREE.Group();
  frontFork.position.set(0, 0.32, -1.08);
  const fender = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.1, 0.54),
    yellowMat
  );
  fender.position.set(0, 0.34, 0);
  frontFork.add(fender);
  frontFork.add(makeWheel());
  group.add(frontFork);

  // Rear left & right wheels
  for (const sx of [-0.66, 0.66]) {
    const rw = makeWheel();
    rw.position.set(sx, 0.32, 0.84);
    group.add(rw);
  }

  return { group, bodyTilt, frontFork, wheels, driverRig, headlightMat, tailLightMat, boostGlowMat };
}

/** Classic Pune Retro Scooter (Bajaj Chetak style 2-wheeler with spare tire & seated villager rider) */
export function createScooter(
  textures: ProceduralTextureSet,
  options?: { bodyColor?: number; includeDriver?: boolean }
): PlayerVehicleRig {
  const group = new THREE.Group();
  const bodyTilt = new THREE.Group();
  group.add(bodyTilt);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: options?.bodyColor ?? 0x2a9d8f,
    roughness: 0.25,
    metalness: 0.2,
    clearcoat: 0.9,
    clearcoatRoughness: 0.14,
  });
  const creamMat = new THREE.MeshStandardMaterial({
    color: 0xf4ebd9,
    roughness: 0.42,
    metalness: 0.08,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd8dde3,
    roughness: 0.18,
    metalness: 0.9,
  });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x1c1d1f, roughness: 0.92 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x3b2316, roughness: 0.8 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xaad4e6,
    roughness: 0.12,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffd566,
    emissiveIntensity: 0.95,
    roughness: 0.2,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.65,
    roughness: 0.3,
  });
  const boostGlowMat = new THREE.MeshBasicMaterial({
    color: 0xffb703,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.4, 2.7),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  // Floorboard spine & rear rounded cowls
  const floorboard = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 1.15), creamMat);
  floorboard.position.set(0, 0.3, -0.05);
  floorboard.castShadow = true;
  bodyTilt.add(floorboard);

  const rearBody = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 0.95), paintMat);
  rearBody.position.set(0, 0.52, 0.42);
  rearBody.castShadow = true;
  bodyTilt.add(rearBody);

  // Curved side cowls
  for (const sx of [-0.28, 0.28]) {
    const cowl = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), paintMat);
    cowl.scale.set(0.5, 0.85, 1.85);
    cowl.position.set(sx, 0.52, 0.46);
    cowl.castShadow = true;
    bodyTilt.add(cowl);
  }

  // Leather saddle & pillion grab rail
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.72), seatMat);
  seat.position.set(0, 0.8, 0.25);
  seat.castShadow = true;
  bodyTilt.add(seat);

  const grabRail = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.12), chromeMat);
  grabRail.position.set(0, 0.84, 0.68);
  bodyTilt.add(grabRail);

  // Front leg shield apron
  const apron = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.68, 0.14), paintMat);
  apron.position.set(0, 0.68, -0.62);
  apron.rotation.x = 0.2;
  apron.castShadow = true;
  bodyTilt.add(apron);

  // Rear spare tire + tail lamp + exhaust flame
  const spareWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 14), rubberMat);
  spareWheel.rotation.x = Math.PI / 2;
  spareWheel.position.set(0, 0.52, 0.94);
  bodyTilt.add(spareWheel);

  const tailLamp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.06), tailLightMat);
  tailLamp.position.set(0, 0.7, 0.92);
  bodyTilt.add(tailLamp);

  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.42, 8), chromeMat);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(0.22, 0.24, 0.74);
  bodyTilt.add(exhaust);

  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.72, 8), boostGlowMat);
  flame.rotation.x = Math.PI / 2;
  flame.position.set(0.22, 0.24, 1.24);
  bodyTilt.add(flame);

  let driverRig: PlayerCharacterRig | undefined;
  if (options?.includeDriver) {
    driverRig = createPlayerCharacter({ height: 1.66, seated: true });
    driverRig.group.position.set(0, 0.26, 0.14);
    bodyTilt.add(driverRig.group);
  }

  // Steered front fork, handlebar, round headlamp & windshield
  const wheels: THREE.Mesh[] = [];
  const wheelGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.14, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.16, 10);
  hubGeo.rotateZ(Math.PI / 2);

  const makeWheel = () => {
    const w = new THREE.Mesh(wheelGeo, rubberMat);
    w.castShadow = true;
    w.add(new THREE.Mesh(hubGeo, chromeMat));
    wheels.push(w);
    return w;
  };

  const frontFork = new THREE.Group();
  frontFork.position.set(0, 0.24, -0.76);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.78, 8), chromeMat);
  stem.position.set(0, 0.4, 0.06);
  stem.rotation.x = -0.18;
  frontFork.add(stem);

  const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.64, 8), paintMat);
  handlebar.rotation.z = Math.PI / 2;
  handlebar.position.set(0, 0.78, 0.12);
  frontFork.add(handlebar);

  const headlamp = new THREE.Mesh(new THREE.CircleGeometry(0.09, 12), headlightMat);
  headlamp.position.set(0, 0.8, 0.04);
  headlamp.rotation.y = Math.PI;
  frontFork.add(headlamp);

  const visor = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.34), glassMat);
  visor.position.set(0, 1.0, 0.08);
  visor.rotation.x = -0.25;
  frontFork.add(visor);

  const frontFender = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.09, 0.42), paintMat);
  frontFender.position.set(0, 0.26, 0);
  frontFork.add(frontFender);

  frontFork.add(makeWheel());
  group.add(frontFork);

  const rearWheel = makeWheel();
  rearWheel.position.set(0, 0.24, 0.66);
  group.add(rearWheel);

  return { group, bodyTilt, frontFork, wheels, driverRig, headlightMat, tailLightMat, boostGlowMat };
}

/** Iconic Pune Vintage Premier Padmini Kali-Peeli Cab / Cruiser (4-wheel sedan) */
export function createPuneTaxi(
  textures: ProceduralTextureSet,
  options?: { lowerColor?: number; roofColor?: number; includeDriver?: boolean }
): PlayerVehicleRig {
  const group = new THREE.Group();
  const bodyTilt = new THREE.Group();
  group.add(bodyTilt);

  const lowerMat = new THREE.MeshPhysicalMaterial({
    color: options?.lowerColor ?? 0x1b1f24,
    roughness: 0.3,
    metalness: 0.25,
    clearcoat: 0.88,
    clearcoatRoughness: 0.18,
  });
  const roofMat = new THREE.MeshPhysicalMaterial({
    color: options?.roofColor ?? 0xf4b400,
    roughness: 0.26,
    metalness: 0.18,
    clearcoat: 0.88,
    clearcoatRoughness: 0.16,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2e8,
    roughness: 0.18,
    metalness: 0.9,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x99c6dc,
    roughness: 0.12,
    transparent: true,
    opacity: 0.42,
    clearcoat: 1,
    depthWrite: false,
  });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.92 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffd566,
    emissiveIntensity: 0.95,
    roughness: 0.2,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.65,
    roughness: 0.3,
  });
  const boostGlowMat = new THREE.MeshBasicMaterial({
    color: 0xffb703,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 4.7),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  // Classic three-box sedan hull
  const bodyHull = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.56, 3.82), lowerMat);
  bodyHull.position.set(0, 0.58, 0);
  bodyHull.castShadow = true;
  bodyHull.receiveShadow = true;
  bodyTilt.add(bodyHull);

  // Yellow side taxi stripe band
  const taxiBand = new THREE.Mesh(new THREE.BoxGeometry(1.77, 0.1, 3.74), roofMat);
  taxiBand.position.set(0, 0.72, 0);
  bodyTilt.add(taxiBand);

  // Cabin pillars & yellow roof
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.14, 1.92), roofMat);
  roof.position.set(0, 1.54, 0.14);
  roof.castShadow = true;
  bodyTilt.add(roof);

  // Chrome luggage carrier on roof
  const carrier = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.06, 1.2), chromeMat);
  carrier.position.set(0, 1.64, 0.2);
  bodyTilt.add(carrier);

  const pillarGeo = new THREE.BoxGeometry(0.08, 0.68, 0.09);
  for (const [px, pz] of [
    [-0.7, -0.74],
    [0.7, -0.74],
    [-0.7, 1.02],
    [0.7, 1.02],
  ]) {
    const p = new THREE.Mesh(pillarGeo, roofMat);
    p.position.set(px, 1.18, pz);
    bodyTilt.add(p);
  }

  // Windshields (semi-transparent so seated village driver is visible inside!)
  const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 0.6), glassMat);
  frontGlass.position.set(0, 1.18, -0.76);
  frontGlass.rotation.y = Math.PI;
  const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 0.6), glassMat);
  rearGlass.position.set(0, 1.18, 1.04);
  bodyTilt.add(frontGlass, rearGlass);

  // Chrome front grille, bumpers & round headlights
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.24, 0.08), chromeMat);
  grille.position.set(0, 0.6, -1.92);
  bodyTilt.add(grille);

  for (const sz of [-1.96, 1.96]) {
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.11, 0.14), chromeMat);
    bumper.position.set(0, 0.36, sz);
    bodyTilt.add(bumper);
  }

  for (const sx of [-0.62, 0.62]) {
    const hl = new THREE.Mesh(new THREE.CircleGeometry(0.11, 12), headlightMat);
    hl.position.set(sx, 0.64, -1.92);
    hl.rotation.y = Math.PI;
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.06), tailLightMat);
    tl.position.set(sx, 0.66, 1.92);
    bodyTilt.add(hl, tl);
  }

  // Exhaust + boost flame
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.4, 8), chromeMat);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(0.5, 0.28, 1.95);
  bodyTilt.add(exhaust);

  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.85, 8), boostGlowMat);
  flame.rotation.x = Math.PI / 2;
  flame.position.set(0.5, 0.28, 2.45);
  bodyTilt.add(flame);

  let driverRig: PlayerCharacterRig | undefined;
  if (options?.includeDriver) {
    driverRig = createPlayerCharacter({ height: 1.36, seated: true });
    driverRig.group.position.set(0.32, 0.06, 0.04); // Right-hand drive Indian cabin!
    bodyTilt.add(driverRig.group);
  }

  // 4 Wheels
  const wheels: THREE.Mesh[] = [];
  const wheelGeo = new THREE.CylinderGeometry(0.31, 0.31, 0.22, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.24, 10);
  hubGeo.rotateZ(Math.PI / 2);

  const makeWheel = () => {
    const w = new THREE.Mesh(wheelGeo, rubberMat);
    w.castShadow = true;
    w.add(new THREE.Mesh(hubGeo, chromeMat));
    wheels.push(w);
    return w;
  };

  const frontFork = new THREE.Group();
  frontFork.position.set(0, 0.31, -1.24);
  for (const sx of [-0.78, 0.78]) {
    const fw = makeWheel();
    fw.position.set(sx, 0, 0);
    frontFork.add(fw);
  }
  group.add(frontFork);

  for (const sx of [-0.78, 0.78]) {
    const rw = makeWheel();
    rw.position.set(sx, 0.31, 1.24);
    group.add(rw);
  }

  return { group, bodyTilt, frontFork, wheels, driverRig, headlightMat, tailLightMat, boostGlowMat };
}

/** Iconic Pune Red PMPML City Bus (AI Traffic) */
export function createPmpmlBus(textures: ProceduralTextureSet): {
  group: THREE.Group;
  wheels: THREE.Mesh[];
} {
  const group = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({ color: 0xb92622, roughness: 0.42, metalness: 0.15 });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xf1e7d5, roughness: 0.5 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x263847, roughness: 0.15, metalness: 0.6 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1e2022, roughness: 0.9 });
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffd566,
    emissiveIntensity: 0.7,
  });

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 8.8),
    new THREE.MeshBasicMaterial({ map: textures.contactShadow, transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  const lower = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.15, 7.6), redMat);
  lower.position.y = 1.02;
  lower.castShadow = true;
  group.add(lower);

  const band = new THREE.Mesh(new THREE.BoxGeometry(2.39, 0.34, 7.62), creamMat);
  band.position.y = 1.68;
  group.add(band);

  const upper = new THREE.Mesh(new THREE.BoxGeometry(2.32, 1.15, 7.52), redMat);
  upper.position.y = 2.4;
  upper.castShadow = true;
  group.add(upper);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 7.3), creamMat);
  roof.position.y = 3.06;
  group.add(roof);

  const winSide = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.78, 6.2), glassMat);
  winSide.position.y = 2.38;
  group.add(winSide);

  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 0.95), glassMat);
  windshield.position.set(0, 2.28, -3.77);
  windshield.rotation.y = Math.PI;
  group.add(windshield);

  for (const sx of [-0.72, 0.72]) {
    const hl = new THREE.Mesh(new THREE.CircleGeometry(0.16, 10), lampMat);
    hl.position.set(sx, 0.9, -3.81);
    hl.rotation.y = Math.PI;
    group.add(hl);
  }

  const wheels: THREE.Mesh[] = [];
  const wGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.28, 12);
  wGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [
    [-1.12, -2.35],
    [1.12, -2.35],
    [-1.12, 2.25],
    [1.12, 2.25],
  ]) {
    const w = new THREE.Mesh(wGeo, wheelMat);
    w.position.set(wx, 0.46, wz);
    wheels.push(w);
    group.add(w);
  }
  return { group, wheels };
}

/** 1. Shaniwar Wada — Open Enterable Dilli Darwaza, Bastions, Hazari Karanje Fountain & Peshwa Durbar */
export function createShaniwarWada(textures: ProceduralTextureSet): {
  group: THREE.Group;
  flags: THREE.Mesh[];
} {
  const group = new THREE.Group();
  const basaltMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.basaltMap,
    normalMap: textures.basaltNormal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.84,
  });
  const brickMat = new THREE.MeshStandardMaterial({
    color: 0x8d442b,
    map: textures.sandstoneMap,
    normalMap: textures.sandstoneNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.8,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.woodMap,
    normalMap: textures.woodNormal,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.68,
  });
  const paverMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.courtyardMap,
    normalMap: textures.courtyardNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.8,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd4a442,
    roughness: 0.22,
    metalness: 0.88,
    envMapIntensity: 1.4,
  });
  const saffronMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    roughness: 0.65,
    side: THREE.DoubleSide,
  });
  const lawnMat = new THREE.MeshStandardMaterial({ color: 0x4f7c3c, roughness: 0.92 });
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x2b8ea3,
    roughness: 0.14,
    metalness: 0.35,
  });

  // Outer basalt fortification walls — Front wall split to leave a 4.8m open Dilli Darwaza archway (x: -2.4..2.4)!
  for (const [fx, fw] of [
    [-7.5, 10.2],
    [7.5, 10.2],
  ]) {
    const fwMesh = new THREE.Mesh(new THREE.BoxGeometry(fw, 6.2, 1.8), basaltMat);
    fwMesh.position.set(fx, 3.1, 9.1);
    fwMesh.castShadow = true;
    fwMesh.receiveShadow = true;
    group.add(fwMesh);

    const pTop = new THREE.Mesh(new THREE.BoxGeometry(fw + 0.2, 1.2, 2.0), brickMat);
    pTop.position.set(fx, 6.6, 9.1);
    group.add(pTop);
  }

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(24, 6.2, 1.8), basaltMat);
  backWall.position.set(0, 3.1, -9.1);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  group.add(backWall);

  for (const sx of [-11.1, 11.1]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(1.8, 6.2, 18), basaltMat);
    side.position.set(sx, 3.1, 0);
    side.castShadow = true;
    side.receiveShadow = true;
    group.add(side);
  }

  // Front parapet merlons flanking gatehouse
  for (let x = -10.5; x <= 10.5; x += 2.1) {
    if (Math.abs(x) < 4.5) continue;
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.9, 1.1), brickMat);
    m.position.set(x, 7.6, 9.1);
    group.add(m);
  }

  // 4 Corner Bastions with saffron Maratha flags
  const flags: THREE.Mesh[] = [];
  const bastionGeo = new THREE.CylinderGeometry(2.6, 2.9, 8.2, 16);
  const topCapGeo = new THREE.CylinderGeometry(2.8, 2.6, 0.7, 16);
  const poleGeo = new THREE.CylinderGeometry(0.08, 0.1, 4.2, 6);
  const flagGeo = new THREE.PlaneGeometry(2.6, 1.4);

  for (const [bx, bz] of [
    [-11.8, 9.8],
    [11.8, 9.8],
    [-11.8, -9.8],
    [11.8, -9.8],
  ]) {
    const bastion = new THREE.Mesh(bastionGeo, basaltMat);
    bastion.position.set(bx, 4.1, bz);
    bastion.castShadow = true;
    bastion.receiveShadow = true;
    group.add(bastion);

    const cap = new THREE.Mesh(topCapGeo, brickMat);
    cap.position.set(bx, 8.4, bz);
    group.add(cap);

    const pole = new THREE.Mesh(poleGeo, woodMat);
    pole.position.set(bx, 10.6, bz);
    group.add(pole);

    const flag = new THREE.Mesh(flagGeo, saffronMat);
    flag.position.set(bx + 1.3, 12.0, bz);
    flags.push(flag);
    group.add(flag);
  }

  // Open Dilli Darwaza Gatehouse (piers at x = ±3.8, overhead lintel/jharokha at y >= 5.6!)
  for (const sx of [-3.8, 3.8]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(2.8, 10.4, 4.6), brickMat);
    pier.position.set(sx, 5.2, 10.2);
    pier.castShadow = true;
    pier.receiveShadow = true;
    group.add(pier);
  }

  // Upper arch gallery spanning clearly ABOVE the 5.5m-tall open passage
  const gateBridge = new THREE.Mesh(new THREE.BoxGeometry(10.4, 4.8, 4.4), brickMat);
  gateBridge.position.set(0, 8.2, 10.2);
  gateBridge.castShadow = true;
  group.add(gateBridge);

  // Twin side gate turrets (placed at x = ±4.4, leaving x: -2.4..2.4 wide open!)
  for (const sx of [-4.4, 4.4]) {
    const gt = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.55, 11.4, 14), basaltMat);
    gt.position.set(sx, 5.7, 11.4);
    gt.castShadow = true;
    group.add(gt);
  }

  // Massive spiked teakwood Dilli Darwaza doors SWUNG OPEN inward inside the gateway!
  const spikeGeo = new THREE.ConeGeometry(0.1, 0.3, 6);
  spikeGeo.rotateZ(Math.PI / 2);
  for (const side of [-1, 1]) {
    const doorPivot = new THREE.Group();
    doorPivot.position.set(side * 2.38, 0, 11.4);
    // Swing doors 85 degrees inside passage walls so player drives/walks cleanly between them!
    doorPivot.rotation.y = side * -1.42;

    const leaf = new THREE.Mesh(new THREE.BoxGeometry(2.2, 5.4, 0.34), woodMat);
    leaf.position.set(side * -1.1, 2.7, 0);
    leaf.castShadow = true;
    doorPivot.add(leaf);

    for (let sy = 1.4; sy <= 4.6; sy += 1.05) {
      for (let dx = 0.45; dx <= 1.75; dx += 0.65) {
        const sp = new THREE.Mesh(spikeGeo, brassMat);
        sp.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
        sp.position.set(side * -dx, sy, 0.24);
        doorPivot.add(sp);
      }
    }
    group.add(doorPivot);
  }

  // Ornamental carved jharokha balcony above Dilli Darwaza
  const jharokha = new THREE.Mesh(
    new THREE.BoxGeometry(5.2, 1.85, 1.25),
    new THREE.MeshStandardMaterial({ color: 0xe6d3b3, roughness: 0.72 })
  );
  jharokha.position.set(0, 8.6, 12.15);
  group.add(jharokha);
  const jharokhaTrim = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.26, 1.45), brickMat);
  jharokhaTrim.position.set(0, 7.62, 12.2);
  const jharokhaCornice = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.24, 1.45), brickMat);
  jharokhaCornice.position.set(0, 9.56, 12.2);
  group.add(jharokhaTrim, jharokhaCornice);

  const archDarkMat = new THREE.MeshStandardMaterial({ color: 0x2a1d14, roughness: 0.9 });
  for (const ax of [-1.45, 0, 1.45]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.15, 0.14), archDarkMat);
    win.position.set(ax, 8.55, 12.76);
    group.add(win);
  }

  const gateRoof = new THREE.Mesh(new THREE.ConeGeometry(3.8, 1.9, 4), brickMat);
  gateRoof.rotation.y = Math.PI / 4;
  gateRoof.position.set(0, 11.55, 10.2);
  const gateKalash = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.1, 8), brassMat);
  gateKalash.position.set(0, 12.9, 10.2);
  group.add(gateRoof, gateKalash);

  // --- WALKABLE / DRIVABLE STONE COURTYARD INTERIOR ---
  // Paved courtyard floor at y=0.16 + entry ramp through Dilli Darwaza
  const courtyardFloor = new THREE.Mesh(new THREE.BoxGeometry(20.8, 0.32, 18.6), paverMat);
  courtyardFloor.position.set(0, 0.0, 0);
  courtyardFloor.receiveShadow = true;
  group.add(courtyardFloor);

  const rampSlab = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.18, 3.2), paverMat);
  rampSlab.position.set(0, 0.02, 11.0);
  rampSlab.rotation.x = 0.055;
  rampSlab.receiveShadow = true;
  group.add(rampSlab);

  // Decorative perimeter courtyard lawns tucked close to side walls (leaving wide drive/walk path!)
  for (const sx of [-8.8, 8.8]) {
    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 14.0), lawnMat);
    bed.position.set(sx, 0.2, 0);
    bed.receiveShadow = true;
    group.add(bed);
  }

  // Hazari Karanje 16-Petal Lotus Fountain centered at local (0, -0.5) -> world (0, -24.5) (r=2.8!)
  const poolRim = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 2.9, 0.65, 16), basaltMat);
  poolRim.position.set(0, 0.45, -0.5);
  poolRim.castShadow = true;
  group.add(poolRim);
  const poolWater = new THREE.Mesh(new THREE.CylinderGeometry(2.42, 2.42, 0.12, 16), waterMat);
  poolWater.position.set(0, 0.78, -0.5);
  group.add(poolWater);
  const lotusPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.75, 1.35, 12), basaltMat);
  lotusPedestal.position.set(0, 1.15, -0.5);
  const lotusCap = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.35, 0.32, 12), brassMat);
  lotusCap.position.set(0, 1.85, -0.5);
  group.add(lotusPedestal, lotusCap);

  // Peshwa Wooden Pillared Durbar Colonnade Dais at back wall (matches wada-durbar-dais collider!)
  const dais = new THREE.Mesh(new THREE.BoxGeometry(13.4, 0.72, 2.4), basaltMat);
  dais.position.set(0, 0.52, -7.1);
  dais.receiveShadow = true;
  group.add(dais);
  const canopyRoof = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.4, 2.8), woodMat);
  canopyRoof.position.set(0, 4.45, -7.1);
  canopyRoof.castShadow = true;
  group.add(canopyRoof);
  for (let px = -5.6; px <= 5.6; px += 2.8) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 3.6, 8), woodMat);
    col.position.set(px, 2.65, -6.2);
    col.castShadow = true;
    group.add(col);
  }
  // Ornate Peshwa Gaddi seat + brass deepstambh torches on dais
  const gaddi = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.55, 1.2), saffronMat);
  gaddi.position.set(0, 1.15, -7.3);
  group.add(gaddi);
  for (const tx of [-3.2, 3.2]) {
    const torch = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 1.6, 8), brassMat);
    torch.position.set(tx, 1.65, -6.4);
    const flame = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffb703 })
    );
    flame.position.set(tx, 2.55, -6.4);
    group.add(torch, flame);
  }

  // Golden front grand plaza apron
  const plaza = new THREE.Mesh(
    new THREE.BoxGeometry(24, 0.08, 12),
    new THREE.MeshStandardMaterial({
      color: 0xd8c3a5,
      map: textures.sandstoneMap,
      roughness: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  plaza.position.set(0, 0.02, 18);
  plaza.receiveShadow = true;
  group.add(plaza);

  return { group, flags };
}

/** 2. Dagdusheth Halwai Ganpati Mandir — Enterable Glowing Sabhamandap & Golden Ganesh Murti */
export function createDagdushethTemple(textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.sandstoneMap,
    normalMap: textures.sandstoneNormal,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.6,
  });
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xf4ead8,
    map: textures.courtyardMap,
    normalMap: textures.courtyardNormal,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.36,
    envMapIntensity: 1.15,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf0b83a,
    roughness: 0.2,
    metalness: 0.9,
    envMapIntensity: 1.45,
  });
  const marigoldMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    roughness: 0.8,
  });
  const dhotiMat = new THREE.MeshStandardMaterial({ color: 0xff6b1a, roughness: 0.72 });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffcf48 });

  // Raised marble Sabhamandap plinth (floor top at y = 0.40!) + gentle North entry ramp
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.42, 12.6), floorMat);
  plinth.position.set(0, 0.19, 0.1);
  plinth.receiveShadow = true;
  group.add(plinth);

  const entryRamp = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.18, 3.0), floorMat);
  entryRamp.position.set(0, 0.15, -7.2);
  entryRamp.rotation.x = -0.14;
  entryRamp.receiveShadow = true;
  group.add(entryRamp);

  // Hollow perimeter walls matching dag-front-w/e, dag-wall-w/e/s colliders (open doorway x: -2.1..2.1!)
  for (const [fx, fw] of [
    [-4.05, 3.7],
    [4.05, 3.7],
  ]) {
    const fwWall = new THREE.Mesh(new THREE.BoxGeometry(fw, 5.8, 1.6), stoneMat);
    fwWall.position.set(fx, 3.3, -5.5);
    fwWall.castShadow = true;
    fwWall.receiveShadow = true;
    group.add(fwWall);
  }
  for (const sx of [-5.1, 5.1]) {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(1.6, 5.8, 12.4), stoneMat);
    sideWall.position.set(sx, 3.3, 0.1);
    sideWall.castShadow = true;
    sideWall.receiveShadow = true;
    group.add(sideWall);
  }
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(11.6, 5.8, 1.6), stoneMat);
  backWall.position.set(0, 3.3, 5.6);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  group.add(backWall);

  // Sabhamandap ceiling slab (sits above y = 5.8 so interior camera stays cleanly inside!)
  const hallCeiling = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.7, 12.6), stoneMat);
  hallCeiling.position.set(0, 6.25, 0.1);
  hallCeiling.castShadow = true;
  group.add(hallCeiling);

  // Carved golden pillars flanking North archway & interior mandap
  for (const sx of [-2.15, 2.15]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 5.4, 12), goldMat);
    pillar.position.set(sx, 3.1, -5.8);
    pillar.castShadow = true;
    group.add(pillar);

    const innerPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 5.4, 12), stoneMat);
    innerPillar.position.set(sx * 1.45, 3.1, -0.8);
    group.add(innerPillar);
  }

  // Carved upper entrance beam + hanging brass temple bells + marigold toran garland
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.15, 1.65), goldMat);
  lintel.position.set(0, 5.35, -5.5);
  group.add(lintel);

  const garland = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.2, 8, 20, Math.PI), marigoldMat);
  garland.position.set(0, 3.7, -6.35);
  group.add(garland);

  for (const bx of [-0.7, 0.7]) {
    const bellChain = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6), goldMat);
    bellChain.position.set(bx, 4.4, -5.2);
    const bell = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.38, 12), goldMat);
    bell.position.set(bx, 3.9, -5.2);
    group.add(bellChain, bell);
  }

  // --- GARBHAGRIHA INNER SANCTUM: CARVED LOTUS THRONE, GOLDEN GANESHA MURTI & OIL LAMPS ---
  // Altar platform matches dag-throne collider (z = 2.2..4.6 relative to center (34, 38))
  const altarBase = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.05, 2.1), stoneMat);
  altarBase.position.set(0, 0.92, 3.4);
  altarBase.receiveShadow = true;
  group.add(altarBase);

  const goldenMakhar = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.16, 10, 22, Math.PI), goldMat);
  goldenMakhar.position.set(0, 2.5, 4.1);
  group.add(goldenMakhar);

  // Sculpted Golden Ganpati Idol on Lotus Seat
  const idolGroup = new THREE.Group();
  idolGroup.position.set(0, 1.46, 3.45);
  const lotusSeat = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.1, 0.28, 16), goldMat);
  lotusSeat.position.y = 0.14;
  const legsDhoti = new THREE.Mesh(new THREE.SphereGeometry(0.68, 14, 10), dhotiMat);
  legsDhoti.scale.set(1.25, 0.55, 0.95);
  legsDhoti.position.set(0, 0.45, 0.08);
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.56, 16, 14), goldMat);
  torso.scale.set(1.12, 1.15, 0.95);
  torso.position.set(0, 1.08, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 14), goldMat);
  head.position.set(0, 1.82, 0.05);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 0.65, 10), goldMat);
  trunk.position.set(-0.08, 1.48, -0.38);
  trunk.rotation.x = 0.35;
  trunk.rotation.z = -0.28;
  for (const ex of [-0.46, 0.46]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), goldMat);
    ear.scale.set(0.32, 1.25, 0.85);
    ear.position.set(ex, 1.84, 0.04);
    idolGroup.add(ear);
  }
  const crown = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.62, 10), goldMat);
  crown.position.set(0, 2.42, 0.04);
  idolGroup.add(lotusSeat, legsDhoti, torso, head, trunk, crown);
  group.add(idolGroup);

  // Brass standing Samai oil lamps flanking sanctum throne
  for (const lx of [-1.65, 1.65]) {
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.22, 1.25, 10), goldMat);
    stand.position.set(lx, 1.02, 2.55);
    const diyaBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.1, 0.12, 10), goldMat);
    diyaBowl.position.set(lx, 1.66, 2.55);
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), flameMat);
    flame.position.set(lx, 1.82, 2.55);
    group.add(stand, diyaBowl, flame);
  }

  // Layered golden Shikhara spire (classic stepped Maratha-Nagara silhouette rising cleanly above ceiling)
  const tiers = [
    { w: 7.4, h: 1.6, y: 7.3 },
    { w: 5.6, h: 1.8, y: 9.0 },
    { w: 4.0, h: 1.9, y: 10.8 },
    { w: 2.5, h: 1.7, y: 12.5 },
  ];
  for (let i = 0; i < tiers.length; i++) {
    const t = tiers[i];
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(t.w, t.h, t.w),
      i % 2 === 0 ? stoneMat : goldMat
    );
    m.position.set(0, t.y, 0.6);
    m.castShadow = true;
    group.add(m);
  }

  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.5, 16, 12), goldMat);
  dome.position.set(0, 13.8, 0.6);
  const kalash = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.8, 10), goldMat);
  kalash.position.set(0, 15.7, 0.6);
  group.add(dome, kalash);

  for (const [cx, cz] of [
    [-3.4, -3.4],
    [3.4, -3.4],
    [-3.4, 4.2],
    [3.4, 4.2],
  ]) {
    const ms = new THREE.Mesh(new THREE.ConeGeometry(0.85, 2.4, 6), goldMat);
    ms.position.set(cx, 7.7, cz);
    group.add(ms);
  }

  return group;
}

/** 3. Aga Khan Palace — Italianate Cream Arches, Center Dome & Reflecting Pool */
export function createAgaKhanPalace(textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  const creamMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.sandstoneMap,
    normalMap: textures.sandstoneNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.7,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xb88b58, roughness: 0.52 });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.roofTileMap,
    normalMap: textures.roofTileNormal,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.82,
  });
  const archVoidMat = new THREE.MeshStandardMaterial({ color: 0x3b2f24, roughness: 0.9 });
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x2b91a8,
    normalMap: textures.waterNormal,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.1,
    metalness: 0.42,
    envMapIntensity: 1.6,
  });

  // Broad raised lawn plinth
  const garden = new THREE.Mesh(
    new THREE.BoxGeometry(26, 0.14, 24),
    new THREE.MeshStandardMaterial({ color: 0x588240, roughness: 0.95 })
  );
  garden.position.set(0, 0.04, 6);
  garden.receiveShadow = true;
  group.add(garden);

  // Reflecting pool leading up to palace
  const poolRim = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.34, 12), creamMat);
  poolRim.position.set(0, 0.2, 12);
  group.add(poolRim);
  const poolWater = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 11), waterMat);
  poolWater.rotation.x = -Math.PI / 2;
  poolWater.position.set(0, 0.39, 12);
  group.add(poolWater);

  // Main two-story palace block
  const body = new THREE.Mesh(new THREE.BoxGeometry(19, 7.6, 12.5), creamMat);
  body.position.set(0, 3.8, -1);
  body.castShadow = true;
  group.add(body);

  // Terracotta cornice & roof band
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(19.8, 0.65, 13.2), trimMat);
  cornice.position.set(0, 7.75, -1);
  group.add(cornice);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(18.6, 0.9, 12.0), roofMat);
  roof.position.set(0, 8.4, -1);
  group.add(roof);

  // Italianate colonnade arches along front facade
  for (let i = -3; i <= 3; i++) {
    const ax = i * 2.4;
    const voidLower = new THREE.Mesh(new THREE.BoxGeometry(1.45, 2.7, 0.3), archVoidMat);
    voidLower.position.set(ax, 1.5, 5.26);
    group.add(voidLower);

    const voidUpper = new THREE.Mesh(new THREE.BoxGeometry(1.35, 2.2, 0.3), archVoidMat);
    voidUpper.position.set(ax, 5.2, 5.26);
    group.add(voidUpper);
  }

  // Signature central dome turret pavilion
  const turret = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 2.8, 16), creamMat);
  turret.position.set(0, 9.8, -1);
  group.add(turret);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(2.55, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), creamMat);
  dome.position.set(0, 11.1, -1);
  group.add(dome);

  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.8, 8), trimMat);
  spire.position.set(0, 14.3, -1);
  group.add(spire);

  return group;
}

/** 4. Fergusson College Gate & Street-side Vada Pav Stall */
export function createFcCollegeGate(textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.basaltMap,
    roughness: 0.85,
  });
  const brickMat = new THREE.MeshStandardMaterial({ color: 0xa04731, roughness: 0.8 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x222629, roughness: 0.45, metalness: 0.72 });
  const awningMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.85 });

  // Twin gothic stone gate towers flanking Laxmi/FC entrance (open road between z=-6..6!)
  for (const sz of [-8.2, 8.2]) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(5.5, 9.2, 5.5), stoneMat);
    tower.position.set(0, 4.6, sz);
    tower.castShadow = true;
    group.add(tower);

    const spire = new THREE.Mesh(new THREE.ConeGeometry(3.4, 3.8, 4), brickMat);
    spire.rotation.y = Math.PI / 4;
    spire.position.set(0, 11.0, sz);
    group.add(spire);

    // Adjacent red-brick heritage wing
    const wing = new THREE.Mesh(new THREE.BoxGeometry(6.5, 6.2, 8.2), brickMat);
    wing.position.set(-4.2, 3.1, sz + (sz < 0 ? -3 : 3));
    wing.castShadow = true;
    group.add(wing);
  }

  // Overhead Gothic wrought-iron heritage arch connecting twin towers
  const archBeam = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.3, 12.2), ironMat);
  archBeam.position.set(1.2, 8.1, 0);
  group.add(archBeam);

  const archCurve = new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.28, 8, 22, Math.PI), ironMat);
  archCurve.rotation.y = Math.PI / 2;
  archCurve.position.set(1.2, 7.6, 0);
  group.add(archCurve);

  // Cute FC Road Vada Pav & Cutting Chai stall near south tower
  const stall = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 3.6), new THREE.MeshStandardMaterial({
    color: 0xf4e4cb,
    roughness: 0.78,
  }));
  stall.position.set(5.2, 1.1, 9.5);
  group.add(stall);
  const stallRoof = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 4.2), awningMat);
  stallRoof.position.set(5.2, 2.5, 9.5);
  stallRoof.rotation.z = -0.15;
  group.add(stallRoof);

  return group;
}

/** 5. Parvati Hill Whitewashed Temple atop the South-West Hilltop */
export function createParvatiTemple(): THREE.Group {
  const group = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf6f1e6, roughness: 0.72 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xc26c3a, roughness: 0.75 });
  const saffronMat = new THREE.MeshStandardMaterial({ color: 0xf97316, side: THREE.DoubleSide });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe6b43c, roughness: 0.28, metalness: 0.85 });

  // Stone base terrace parapet around temple
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.0, 7.6), trimMat);
  plinth.position.y = 0.5;
  group.add(plinth);

  const sanctum = new THREE.Mesh(new THREE.BoxGeometry(5.2, 4.4, 5.8), whiteMat);
  sanctum.position.y = 3.2;
  sanctum.castShadow = true;
  group.add(sanctum);

  const cornice = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.5, 6.4), trimMat);
  cornice.position.y = 5.5;
  group.add(cornice);

  // Maratha white dome + spire visible across entire Pune!
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.3, 1.4, 14), whiteMat);
  drum.position.y = 6.4;
  group.add(drum);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(2.0, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), whiteMat);
  dome.position.y = 7.05;
  group.add(dome);

  const kalash = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.5, 8), goldMat);
  kalash.position.y = 9.6;
  group.add(kalash);

  // Tall saffron temple pennant
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.6, 6), goldMat);
  pole.position.set(1.8, 7.4, 1.8);
  group.add(pole);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.0), saffronMat);
  flag.position.set(2.8, 8.7, 1.8);
  group.add(flag);

  return group;
}

/** Traditional Pune Wada / Shop Building */
export function createWadaHouse(block: WadaBlock, textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({
    color: block.color,
    map: textures.sandstoneMap,
    normalMap: textures.sandstoneNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.84,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: block.roofColor,
    map: textures.roofTileMap,
    normalMap: textures.roofTileNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.8,
  });
  const winMat = new THREE.MeshStandardMaterial({ color: 0x382d26, roughness: 0.4 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.78 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(block.w, block.h, block.d), wallMat);
  body.position.y = block.h / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Sloped hipped terracotta roof
  const roofH = 1.65;
  const roofGeo = new THREE.ConeGeometry(Math.max(block.w, block.d) * 0.76, roofH, 4);
  roofGeo.rotateY(Math.PI / 4);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.scale.set(block.w / Math.max(block.w, block.d), 1, block.d / Math.max(block.w, block.d));
  roof.position.y = block.h + roofH * 0.48;
  roof.castShadow = true;
  group.add(roof);

  // Timber balcony rail on front face
  const balcony = new THREE.Mesh(new THREE.BoxGeometry(block.w * 0.78, 0.24, 0.65), trimMat);
  balcony.position.set(0, block.h * 0.52, block.d / 2 + 0.28);
  group.add(balcony);

  // Upper wooden shuttered windows on front & back facades
  const numWins = Math.max(2, Math.floor(block.w / 3.2));
  for (let i = 0; i < numWins; i++) {
    const wx = -block.w * 0.32 + (numWins > 1 ? (i / (numWins - 1)) * block.w * 0.64 : 0);
    const winFront = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.35), winMat);
    winFront.position.set(wx, block.h * 0.72, block.d / 2 + 0.03);
    group.add(winFront);

    const winBack = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.35), winMat);
    winBack.rotation.y = Math.PI;
    winBack.position.set(wx, block.h * 0.72, -block.d / 2 - 0.03);
    group.add(winBack);
  }

  // Side windows so no Wada building ever looks like a blank wall
  const sideWins = Math.max(1, Math.floor(block.d / 3.8));
  for (let i = 0; i < sideWins; i++) {
    const wz = -block.d * 0.28 + (sideWins > 1 ? (i / (sideWins - 1)) * block.d * 0.56 : 0);
    const winRight = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.3), winMat);
    winRight.rotation.y = Math.PI / 2;
    winRight.position.set(block.w / 2 + 0.03, block.h * 0.72, wz);
    group.add(winRight);

    const winLeft = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.3), winMat);
    winLeft.rotation.y = -Math.PI / 2;
    winLeft.position.set(-block.w / 2 - 0.03, block.h * 0.72, wz);
    group.add(winLeft);
  }

  // Dark plinth foundation band grounding the building firmly
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(block.w + 0.16, 0.55, block.d + 0.16),
    new THREE.MeshStandardMaterial({ color: 0x5c4f44, roughness: 0.94 })
  );
  plinth.position.y = 0.27;
  group.add(plinth);

  // Ground floor market awning
  if (block.hasAwning) {
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(block.w * 0.85, 0.14, 1.4),
      new THREE.MeshStandardMaterial({ color: block.awningColor ?? '#d97706', roughness: 0.88 })
    );
    awning.position.set(0, 2.75, block.d / 2 + 0.6);
    awning.rotation.x = 0.28;
    group.add(awning);
  }

  group.position.set(block.x, 0, block.z);
  group.rotation.y = block.rotY;
  return group;
}

/** Iconic Floating Cutting Chai Pickup Glass */
export function createChaiPickup(): THREE.Group {
  const group = new THREE.Group();
  const chaiMat = new THREE.MeshStandardMaterial({
    color: 0xc26e2d,
    emissive: 0xe68a00,
    emissiveIntensity: 0.35,
    roughness: 0.28,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e7,
    roughness: 0.12,
    metalness: 0.1,
    transparent: true,
    opacity: 0.72,
  });
  const saucerMat = new THREE.MeshStandardMaterial({
    color: 0xf4b400,
    emissive: 0xf4b400,
    emissiveIntensity: 0.5,
    roughness: 0.35,
    metalness: 0.5,
  });

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.06, 8, 20), saucerMat);
  ring.rotation.x = Math.PI / 2;
  group.add(ring);

  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.85, 10), glassMat);
  cup.position.y = 0.45;
  group.add(cup);

  const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.27, 0.58, 10), chaiMat);
  liquid.position.y = 0.38;
  group.add(liquid);

  return group;
}

/** Grounded Landmark Stamp / Mission Beacon */
export function createBeacon(colorHex: string, radius: number): {
  group: THREE.Group;
  ring: THREE.Mesh;
  column: THREE.Mesh;
} {
  const group = new THREE.Group();
  const color = new THREE.Color(colorHex);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.78, 0.2, 8, 32),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.18;
  group.add(ring);

  const column = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.24, radius * 0.42, 16, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  column.position.y = 8;
  group.add(column);

  return { group, ring, column };
}

/** 6. Pune Railway Station & Camp (Colonial Red-and-Cream Facade + Clock Tower + Canopy) */
export function createRailwayStation(textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  const creamMat = new THREE.MeshStandardMaterial({
    color: 0xe6d3b3,
    map: textures.sandstoneMap,
    roughness: 0.78,
  });
  const rustMat = new THREE.MeshStandardMaterial({ color: 0x9b372c, roughness: 0.72 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.55, metalness: 0.55 });
  const archMat = new THREE.MeshStandardMaterial({ color: 0x2a1f18, roughness: 0.9 });
  const clockMat = new THREE.MeshStandardMaterial({
    color: 0xfff8dc,
    emissive: 0xffd566,
    emissiveIntensity: 0.45,
    roughness: 0.25,
  });

  // Main long station hall (40m × 16m, matches BOX_COLLIDERS exact minX 84..124, minZ 42..58)
  const hall = new THREE.Mesh(new THREE.BoxGeometry(40, 8.2, 11.5), creamMat);
  hall.position.set(0, 4.1, -2.2);
  hall.castShadow = true;
  hall.receiveShadow = true;
  group.add(hall);

  // Red colonial horizontal cornice & plinth
  const band = new THREE.Mesh(new THREE.BoxGeometry(40.4, 0.85, 11.9), rustMat);
  band.position.set(0, 8.3, -2.2);
  group.add(band);

  // Curved steel platform shed canopy behind hall
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(39, 0.65, 6.2), roofMat);
  canopy.position.set(0, 6.4, 5.2);
  group.add(canopy);

  const platform = new THREE.Mesh(new THREE.BoxGeometry(39.4, 0.9, 6.0), creamMat);
  platform.position.set(0, 0.45, 5.2);
  group.add(platform);

  // Front arched portico windows facing North (-Z toward Laxmi–Camp Rd)
  for (let i = -5; i <= 5; i++) {
    const wx = i * 3.3;
    const arch = new THREE.Mesh(new THREE.BoxGeometry(1.75, 3.6, 0.3), archMat);
    arch.position.set(wx, 2.0, -8.02);
    group.add(arch);
  }

  // Signature central Clock Tower rising above Pune Junction!
  const tower = new THREE.Mesh(new THREE.BoxGeometry(7.2, 14.5, 6.8), creamMat);
  tower.position.set(0, 7.25, -2.4);
  tower.castShadow = true;
  group.add(tower);

  const towerRoof = new THREE.Mesh(new THREE.ConeGeometry(5.2, 4.2, 4), rustMat);
  towerRoof.rotation.y = Math.PI / 4;
  towerRoof.position.set(0, 16.5, -2.4);
  group.add(towerRoof);

  // Glowing heritage clock faces on North & South sides
  for (const sz of [-5.88, 1.08]) {
    const dial = new THREE.Mesh(new THREE.CircleGeometry(1.5, 16), clockMat);
    dial.position.set(0, 11.4, sz);
    if (sz < 0) dial.rotation.y = Math.PI;
    group.add(dial);
  }

  return group;
}

/** 7. Koregaon Park & Osho Garden White Marble Pavilion */
export function createOshoPavilion(textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  const marbleMat = new THREE.MeshStandardMaterial({ color: 0xf0ece1, roughness: 0.32, metalness: 0.08 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x2f3b35, roughness: 0.6 });
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x2ca6a4, roughness: 0.14, metalness: 0.35 });
  const bambooMat = new THREE.MeshStandardMaterial({ color: 0x5c8a47, roughness: 0.78 });

  // Lawn base & calm reflecting pool apron
  const lawn = new THREE.Mesh(
    new THREE.BoxGeometry(34, 0.14, 30),
    new THREE.MeshStandardMaterial({ color: 0x45753b, roughness: 0.94, polygonOffset: true, polygonOffsetFactor: -1 })
  );
  lawn.position.set(0, 0.04, 4);
  group.add(lawn);

  // Main marble pyramid-roofed pavilion (17m × 17m exact collider match)
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(17, 1.0, 17), marbleMat);
  plinth.position.y = 0.5;
  group.add(plinth);

  const hall = new THREE.Mesh(new THREE.BoxGeometry(13.6, 5.2, 13.6), marbleMat);
  hall.position.y = 3.6;
  hall.castShadow = true;
  group.add(hall);

  const pyramid = new THREE.Mesh(new THREE.ConeGeometry(12.2, 3.8, 4), roofMat);
  pyramid.rotation.y = Math.PI / 4;
  pyramid.position.y = 8.1;
  group.add(pyramid);

  // Water basin in front
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(14, 6), waterMat);
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 0.14, 12);
  group.add(pool);

  // Surrounding bamboo accents around corners
  const stalkGeo = new THREE.CylinderGeometry(0.14, 0.18, 7.5, 6);
  for (const [bx, bz] of [
    [-12, -8], [-11, 8], [12, -8], [11, 8],
    [-14, 0], [14, 0],
  ]) {
    for (let k = 0; k < 3; k++) {
      const stalk = new THREE.Mesh(stalkGeo, bambooMat);
      stalk.position.set(bx + (k - 1) * 0.45, 3.75, bz + (k % 2) * 0.3);
      group.add(stalk);
    }
  }

  return group;
}

/** 8. Swargate PMPML Bus Depot & Parked Red Buses */
export function createSwargateDepot(textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xbcb5a8, roughness: 0.85 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xb92622, roughness: 0.42, metalness: 0.15 });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xf1e7d5, roughness: 0.5 });

  // Depot apron
  const apron = new THREE.Mesh(
    new THREE.BoxGeometry(46, 0.08, 34),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.asphaltMap,
      roughness: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  apron.position.set(0, 0.03, 0);
  group.add(apron);

  // Main depot terminal building (38m × 14m, centered at (33, 129) -> matches BOX_COLLIDERS)
  const terminal = new THREE.Mesh(new THREE.BoxGeometry(38, 6.2, 14), concreteMat);
  terminal.position.set(0, 3.1, 11);
  terminal.castShadow = true;
  group.add(terminal);

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(40, 0.7, 9), redMat);
  canopy.position.set(0, 6.6, 5.5);
  group.add(canopy);

  // 2 parked red PMPML city buses in bays (matches swargate-bus-park-1 & 2 exact colliders!)
  for (const bx of [-10, 8]) {
    const bus = new THREE.Group();
    const lower = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1.35, 3.6), redMat);
    lower.position.y = 1.1;
    lower.castShadow = true;
    bus.add(lower);
    const band = new THREE.Mesh(new THREE.BoxGeometry(9.65, 0.42, 3.64), creamMat);
    band.position.y = 1.9;
    bus.add(band);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(9.5, 1.25, 3.55), redMat);
    upper.position.y = 2.65;
    bus.add(upper);
    bus.position.set(bx, 0, -7);
    group.add(bus);
  }

  return group;
}

/** 9. Sarasbaug Lotus Pond Island Temple */
export function createSarasbaugIslandTemple(): THREE.Group {
  const group = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4eee2, roughness: 0.65 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf0b83a, roughness: 0.25, metalness: 0.85 });
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x26859b, roughness: 0.16, metalness: 0.35 });
  const padMat = new THREE.MeshStandardMaterial({ color: 0x3b6e2f, roughness: 0.85 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8f8375, roughness: 0.9 });

  const pond = new THREE.Mesh(new THREE.CircleGeometry(11.5, 28), waterMat);
  pond.rotation.x = -Math.PI / 2;
  pond.position.y = 0.08;
  group.add(pond);

  // Island stone platform
  const island = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 5.2, 0.9, 20), stoneMat);
  island.position.y = 0.4;
  group.add(island);

  // White Maratha Ganpati shrine
  const body = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.6, 4.2), whiteMat);
  body.position.y = 2.6;
  body.castShadow = true;
  group.add(body);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.75, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), whiteMat);
  dome.position.y = 4.4;
  group.add(dome);

  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.3, 8), goldMat);
  spire.position.y = 6.6;
  group.add(spire);

  // Footbridge strip from East bank toward island
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.35, 1.8), stoneMat);
  bridge.position.set(7.8, 0.52, 0);
  group.add(bridge);

  // Lotus pads scattered across pond
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const r = 6.8 + (i % 3) * 1.4;
    const pad = new THREE.Mesh(new THREE.CircleGeometry(0.65, 8), padMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(Math.cos(a) * r, 0.12, Math.sin(a) * r);
    group.add(pad);
  }

  return group;
}

/** 10. Hinjewadi IT Park Reflective Glass Tower */
export function createGlassTower(
  w: number,
  d: number,
  h: number,
  glassColor: string,
  accentColor: string
): THREE.Group {
  const group = new THREE.Group();
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: glassColor,
    roughness: 0.12,
    metalness: 0.72,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.32,
    metalness: 0.58,
  });

  const core = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), glassMat);
  core.position.y = h * 0.5;
  core.castShadow = true;
  core.receiveShadow = true;
  group.add(core);

  // Horizontal aluminum floor bands for unmistakable high-rise curtain-wall read
  const bands = Math.max(3, Math.floor(h / 4.2));
  for (let i = 1; i <= bands; i++) {
    const y = (i / (bands + 0.3)) * h;
    const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.25, 0.32, d + 0.25), frameMat);
    band.position.y = y;
    group.add(band);
  }

  // Rooftop mechanical crown & mast
  const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 0.65, 1.6, d * 0.65), frameMat);
  crown.position.y = h + 0.8;
  group.add(crown);

  return group;
}

/** 11. Sinhagad Fort Hilltop — Open Pune Darwaza Gateway, Tanaji Samadhi & Maratha Cannon */
export function createSinhagadFort(textures: ProceduralTextureSet): {
  group: THREE.Group;
  flag: THREE.Mesh;
} {
  // Group positioned at world (-148, SINHAGAD_HILL.height - 0.15, 141)
  const group = new THREE.Group();
  const basaltMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.basaltMap,
    normalMap: textures.basaltNormal,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.88,
  });
  const paverMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.courtyardMap,
    normalMap: textures.courtyardNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.84,
  });
  const parapetMat = new THREE.MeshStandardMaterial({ color: 0x6b5c4d, roughness: 0.88 });
  const saffronMat = new THREE.MeshStandardMaterial({ color: 0xf97316, side: THREE.DoubleSide });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.woodMap,
    normalMap: textures.woodNormal,
    roughness: 0.78,
  });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.42, metalness: 0.78 });

  // Stone flagstone courtyard inside fort (20m x 21m -> world x:-158..-138, z:131.5..152.5)
  const courtyard = new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.28, 20.6), paverMat);
  courtyard.position.set(0, 0.04, 1.0);
  courtyard.receiveShadow = true;
  group.add(courtyard);

  // Split North Pune Darwaza Gatehouse Walls leaving wide 4.8m gateway at local x: -2.4..2.4!
  const wallNorthW = new THREE.Mesh(new THREE.BoxGeometry(7.6, 6.8, 2.7), basaltMat);
  wallNorthW.position.set(-6.2, 3.4, -8.15);
  wallNorthW.castShadow = true;
  const wallNorthE = new THREE.Mesh(new THREE.BoxGeometry(7.6, 6.8, 2.7), basaltMat);
  wallNorthE.position.set(6.2, 3.4, -8.15);
  wallNorthE.castShadow = true;
  const gateLintel = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.2, 2.7), basaltMat);
  gateLintel.position.set(0, 6.4, -8.15);
  gateLintel.castShadow = true;
  group.add(wallNorthW, wallNorthE, gateLintel);

  // Side walls & south valley overlook parapet
  for (const sx of [-8.9, 8.9]) {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(2.2, 6.2, 21.0), basaltMat);
    sw.position.set(sx, 3.1, 1.0);
    sw.castShadow = true;
    group.add(sw);
  }
  const southParapet = new THREE.Mesh(new THREE.BoxGeometry(20.0, 2.2, 2.0), basaltMat);
  southParapet.position.set(0, 1.1, 10.5);
  southParapet.castShadow = true;
  group.add(southParapet);

  // Open timber Pune Darwaza doors tucked inward
  for (const side of [-1, 1]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.8, 2.1), woodMat);
    door.position.set(side * 2.25, 2.4, -7.2);
    group.add(door);
  }

  // Corner watchtower bastion (world (-158, 132.5) -> local (-10, -8.5))
  const bastion = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.3, 9.6, 14), basaltMat);
  bastion.position.set(-10.0, 4.8, -8.5);
  bastion.castShadow = true;
  group.add(bastion);

  // Merlons atop front wall
  for (let x = -8.5; x <= 8.5; x += 2.8) {
    const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.0, 1.1), parapetMat);
    merlon.position.set(x, 7.6, -8.15);
    group.add(merlon);
  }

  // Interior Tanaji Malusare Samadhi Stone Chhatri (world (-152.6, 144) -> local (-4.6, 3.0))
  const samadhiPlinth = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.9, 0.8, 12), basaltMat);
  samadhiPlinth.position.set(-4.6, 0.5, 3.0);
  const samadhiRoof = new THREE.Mesh(
    new THREE.SphereGeometry(1.38, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    parapetMat
  );
  samadhiRoof.position.set(-4.6, 3.2, 3.0);
  for (const [px, pz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.5, 8), basaltMat);
    p.position.set(-4.6 + px, 2.1, 3.0 + pz);
    group.add(p);
  }
  const samadhiShrine = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.85, 8), saffronMat);
  samadhiShrine.position.set(-4.6, 1.25, 3.0);
  group.add(samadhiPlinth, samadhiRoof, samadhiShrine);

  // Interior Mounted Iron Maratha Cannon on stone carriage (world (-143, 145.4) -> local (+5.0, 4.4))
  const carriage = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 3.0), basaltMat);
  carriage.position.set(5.0, 0.55, 4.4);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.36, 3.2, 12), ironMat);
  barrel.rotation.x = Math.PI / 2 - 0.16;
  barrel.position.set(5.0, 1.35, 4.6);
  group.add(carriage, barrel);

  // Dramatic tall saffron Bhagwa Dhwaj Maratha flag
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 7.2, 6), woodMat);
  pole.position.set(-10.0, 13.0, -8.5);
  group.add(pole);

  const flag = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.2), saffronMat);
  flag.position.set(-7.9, 15.3, -8.5);
  group.add(flag);

  return { group, flag };
}

/** 12. Pataleshwar Cave Temple — Enterable 8th-Century Rock-Cut Basalt Sanctuary + Nandi Mandapam */
export function createPataleshwarCave(textures: ProceduralTextureSet): THREE.Group {
  // Centered at (-71, 0, -8)
  const group = new THREE.Group();
  const basaltMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.basaltMap,
    normalMap: textures.basaltNormal,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughness: 0.9,
  });
  const paverMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.courtyardMap,
    normalMap: textures.courtyardNormal,
    roughness: 0.85,
  });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x5c534a, roughness: 0.9 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffb703 });

  const floor = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.16, 13.4), paverMat);
  floor.position.set(0, 0.08, -3.0);
  floor.receiveShadow = true;
  group.add(floor);

  // Split South front cave facade leaving 4.4m open entrance (local x: -2.2..2.2)
  const frontW = new THREE.Mesh(new THREE.BoxGeometry(5.3, 4.8, 1.7), basaltMat);
  frontW.position.set(-4.85, 2.4, 2.65);
  frontW.castShadow = true;
  const frontE = new THREE.Mesh(new THREE.BoxGeometry(5.3, 4.8, 1.7), basaltMat);
  frontE.position.set(4.85, 2.4, 2.65);
  frontE.castShadow = true;

  const sideW = new THREE.Mesh(new THREE.BoxGeometry(2.0, 4.8, 13.0), basaltMat);
  sideW.position.set(-6.5, 2.4, -3.0);
  const sideE = new THREE.Mesh(new THREE.BoxGeometry(2.0, 4.8, 13.0), basaltMat);
  sideE.position.set(6.5, 2.4, -3.0);
  const backN = new THREE.Mesh(new THREE.BoxGeometry(15.0, 4.8, 2.0), basaltMat);
  backN.position.set(0, 2.4, -8.5);

  // Natural monolithic carved basalt roof hillock overhead
  const caveRoof = new THREE.Mesh(new THREE.BoxGeometry(15.4, 1.6, 13.4), basaltMat);
  caveRoof.position.set(0, 5.2, -3.0);
  caveRoof.castShadow = true;
  const mound = new THREE.Mesh(new THREE.SphereGeometry(7.2, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), stoneMat);
  mound.scale.set(1.05, 0.36, 0.92);
  mound.position.set(0, 5.8, -3.2);
  group.add(frontW, frontE, sideW, sideE, backN, caveRoof, mound);

  // Monolithic carved cave columns inside hall
  for (const px of [-2.4, 2.4]) {
    for (const pz of [0.2, -3.2]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.62, 4.4, 0.62), stoneMat);
      col.position.set(px, 2.2, pz);
      group.add(col);
    }
  }

  // Inner Shivling Sanctum Pedestal (world (-71, -13) -> local (0, -5))
  const shivBase = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.45, 0.75, 16), stoneMat);
  shivBase.position.set(0, 0.45, -5.0);
  const lingam = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.85, 14), basaltMat);
  lingam.position.set(0, 1.15, -5.0);
  const diya = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), glowMat);
  diya.position.set(0, 1.0, -3.9);
  group.add(shivBase, lingam, diya);

  // Iconic Circular Nandi Mandapam Pavilion out front (world (-71, 0.2) -> local (0, +8.2))
  const nandiBase = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.9, 0.55, 16), basaltMat);
  nandiBase.position.set(0, 0.28, 8.2);
  const nandiBody = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.65, 1.25), stoneMat);
  nandiBody.position.set(0, 0.88, 8.2);
  const nandiHead = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), stoneMat);
  nandiHead.position.set(0, 1.15, 7.55);
  const umbrellaRoof = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 2.1, 0.85, 16), basaltMat);
  umbrellaRoof.position.set(0, 3.6, 8.2);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.8, 8), stoneMat);
    p.position.set(Math.cos(a) * 1.45, 1.95, 8.2 + Math.sin(a) * 1.45);
    group.add(p);
  }
  group.add(nandiBase, nandiBody, nandiHead, umbrellaRoof);

  return group;
}

/** 13. Lal Mahal — Iconic Red-Brick Maratha Palace with Enterable Courtyard */
export function createLalMahal(textures: ProceduralTextureSet): THREE.Group {
  // Centered at (47, 0, -72)
  const group = new THREE.Group();
  const redBrickMat = new THREE.MeshStandardMaterial({
    color: 0xa63a2b,
    map: textures.sandstoneMap,
    normalMap: textures.sandstoneNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.76,
  });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.woodMap, normalMap: textures.woodNormal, roughness: 0.72 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x8b3a24, map: textures.roofTileMap, normalMap: textures.roofTileNormal, roughness: 0.82 });
  const paverMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.courtyardMap, normalMap: textures.courtyardNormal, roughness: 0.84 });

  const courtyard = new THREE.Mesh(new THREE.BoxGeometry(15.6, 0.16, 13.6), paverMat);
  courtyard.position.y = 0.08;
  courtyard.receiveShadow = true;
  group.add(courtyard);

  // Split West wall (local x = -7.2) leaving 4.4m open entrance (z: -2.2..2.2)
  const frontN = new THREE.Mesh(new THREE.BoxGeometry(1.6, 6.2, 4.8), redBrickMat);
  frontN.position.set(-7.2, 3.1, -4.6);
  frontN.castShadow = true;
  const frontS = new THREE.Mesh(new THREE.BoxGeometry(1.6, 6.2, 4.8), redBrickMat);
  frontS.position.set(-7.2, 3.1, 4.6);
  frontS.castShadow = true;
  const archTop = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.2, 4.8), redBrickMat);
  archTop.position.set(-7.2, 6.1, 0);

  const wallN = new THREE.Mesh(new THREE.BoxGeometry(16.0, 6.2, 1.8), redBrickMat);
  wallN.position.set(0, 3.1, -6.1);
  wallN.castShadow = true;
  const wallS = new THREE.Mesh(new THREE.BoxGeometry(16.0, 6.2, 1.8), redBrickMat);
  wallS.position.set(0, 3.1, 6.1);
  wallS.castShadow = true;
  const hallE = new THREE.Mesh(new THREE.BoxGeometry(6.0, 7.6, 14.0), redBrickMat);
  hallE.position.set(5.0, 3.8, 0);
  hallE.castShadow = true;

  const hallRoof = new THREE.Mesh(new THREE.ConeGeometry(8.2, 2.4, 4), roofMat);
  hallRoof.rotation.y = Math.PI / 4;
  hallRoof.scale.set(0.75, 1, 1.35);
  hallRoof.position.set(5.0, 8.8, 0);
  group.add(frontN, frontS, archTop, wallN, wallS, hallE, hallRoof);

  // Carved timber balcony Jharokha & colonnade facing inner courtyard
  const balcony = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.35, 8.4), woodMat);
  balcony.position.set(1.5, 3.9, 0);
  group.add(balcony);
  for (const pz of [-3.2, 0, 3.2]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 3.6, 8), woodMat);
    post.position.set(1.7, 1.95, pz);
    group.add(post);
  }

  return group;
}

/** 14. Vishrambaug Wada — Three-Storey Carved Teakwood Peshwa Wada with Meghadambari Balcony */
export function createVishrambaugWada(textures: ProceduralTextureSet): THREE.Group {
  // Centered at (21, 0, 58)
  const group = new THREE.Group();
  const plasterMat = new THREE.MeshStandardMaterial({ color: 0xe6d4b8, map: textures.sandstoneMap, normalMap: textures.sandstoneNormal, roughness: 0.76 });
  const teakMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.woodMap, normalMap: textures.woodNormal, roughness: 0.68 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x94422a, map: textures.roofTileMap, normalMap: textures.roofTileNormal, roughness: 0.82 });
  const paverMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.courtyardMap, normalMap: textures.courtyardNormal, roughness: 0.84 });

  const floor = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.16, 11.8), paverMat);
  floor.position.y = 0.08;
  floor.receiveShadow = true;
  group.add(floor);

  // Split West facade (local x = -6.2) leaving open 4.4m gateway (z: -2.2..2.2)
  const frontN = new THREE.Mesh(new THREE.BoxGeometry(1.6, 6.8, 3.8), plasterMat);
  frontN.position.set(-6.2, 3.4, -4.1);
  frontN.castShadow = true;
  const frontS = new THREE.Mesh(new THREE.BoxGeometry(1.6, 6.8, 3.8), plasterMat);
  frontS.position.set(-6.2, 3.4, 4.1);
  frontS.castShadow = true;
  const galleryTop = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.8, 5.2), teakMat);
  galleryTop.position.set(-6.2, 6.4, 0);

  // Ornate protruding Meghadambari wooden balcony overlooking West road!
  const meghadambari = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.9, 4.4), teakMat);
  meghadambari.position.set(-7.5, 6.4, 0);
  const meghaRoof = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.4, 4.8), roofMat);
  meghaRoof.position.set(-7.5, 7.6, 0);
  group.add(frontN, frontS, galleryTop, meghadambari, meghaRoof);

  const wallN = new THREE.Mesh(new THREE.BoxGeometry(14.0, 6.8, 1.8), plasterMat);
  wallN.position.set(0, 3.4, -5.1);
  const wallS = new THREE.Mesh(new THREE.BoxGeometry(14.0, 6.8, 1.8), plasterMat);
  wallS.position.set(0, 3.4, 5.1);
  const hallE = new THREE.Mesh(new THREE.BoxGeometry(4.4, 8.2, 12.0), plasterMat);
  hallE.position.set(4.8, 4.1, 0);
  hallE.castShadow = true;

  const eastRoof = new THREE.Mesh(new THREE.ConeGeometry(7.2, 2.1, 4), roofMat);
  eastRoof.rotation.y = Math.PI / 4;
  eastRoof.scale.set(0.65, 1, 1.35);
  eastRoof.position.set(4.8, 9.2, 0);
  group.add(wallN, wallS, hallE, eastRoof);

  return group;
}

/** 15. Katraj Lake & Heritage Peshwa Arch Promenade */
export function createKatrajLake(textures: ProceduralTextureSet): THREE.Group {
  // Centered at (66, 0, 186) -> Arch at local z = -12.3 (world 173.7), Pond at local z = +6 (world 192)
  const group = new THREE.Group();
  const basaltMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.basaltMap,
    bumpMap: textures.basaltBump,
    bumpScale: 0.14,
    roughness: 0.88,
  });
  const sandstoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.sandstoneMap,
    roughness: 0.78,
  });
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x1e8199, roughness: 0.14, metalness: 0.36 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xf4b400, roughness: 0.3, metalness: 0.8 });

  // Open Drive-Through Katraj Peshwa Arch (piers at local x = ±4.6, leaving 5.4m drive-through x: -2.7..2.7!)
  for (const sx of [-4.6, 4.6]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(3.8, 7.6, 3.4), basaltMat);
    pier.position.set(sx, 3.8, -12.3);
    pier.castShadow = true;
    group.add(pier);
  }
  const archSpan = new THREE.Mesh(new THREE.BoxGeometry(13.0, 2.2, 3.4), sandstoneMat);
  archSpan.position.set(0, 7.4, -12.3);
  archSpan.castShadow = true;
  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.4, 8), brassMat);
  finial.position.set(0, 9.2, -12.3);
  group.add(archSpan, finial);

  // Scenic Lakeside Stone Basin & Stepped Ghat Steps
  const basinRim = new THREE.Mesh(new THREE.CylinderGeometry(11.6, 12.0, 0.7, 28), basaltMat);
  basinRim.position.set(0, 0.32, 6.0);
  basinRim.receiveShadow = true;
  const lakeWater = new THREE.Mesh(new THREE.CircleGeometry(10.8, 28), waterMat);
  lakeWater.rotation.x = -Math.PI / 2;
  lakeWater.position.set(0, 0.69, 6.0);
  group.add(basinRim, lakeWater);

  // Stepped lakeside promenade deck
  const ghat = new THREE.Mesh(new THREE.BoxGeometry(14.0, 0.25, 4.2), sandstoneMat);
  ghat.position.set(0, 0.12, -7.8);
  ghat.receiveShadow = true;
  group.add(ghat);

  return group;
}

// ============================================================================
// 5 NEW DRIVABLE PUNE VEHICLES
// ============================================================================

/** Royal Enfield Classic Cruiser Motorcycle (Black/Chrome/Brass with teardrop tank & seated rider) */
export function createRoyalEnfieldMotorcycle(
  textures: ProceduralTextureSet,
  options?: { includeDriver?: boolean }
): PlayerVehicleRig {
  const group = new THREE.Group();
  const bodyTilt = new THREE.Group();
  group.add(bodyTilt);

  const blackTankMat = new THREE.MeshPhysicalMaterial({
    color: 0x181b1f,
    roughness: 0.2,
    metalness: 0.45,
    clearcoat: 0.95,
    clearcoatRoughness: 0.1,
  });
  const oliveTankMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b4d2b,
    roughness: 0.28,
    metalness: 0.3,
    clearcoat: 0.85,
  });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.15, metalness: 0.94 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a438, roughness: 0.3, metalness: 0.8 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x5c3317, roughness: 0.75 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x1a1b1d, roughness: 0.92 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffd566,
    emissiveIntensity: 1.0,
    roughness: 0.2,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.65,
    roughness: 0.3,
  });
  const boostGlowMat = new THREE.MeshBasicMaterial({
    color: 0xffb703,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.3, 2.9),
    new THREE.MeshBasicMaterial({ map: textures.contactShadow, transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  // Heavy engine block + cooling fins + twin chrome exhaust peashooter
  const engine = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.38, 0.5), chromeMat);
  engine.position.set(0, 0.45, 0.02);
  engine.castShadow = true;
  const frameDown = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 1.32), blackTankMat);
  frameDown.position.set(0, 0.56, 0.06);
  bodyTilt.add(engine, frameDown);

  // Teardrop fuel tank with gold pinstriping badge
  const tank = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), oliveTankMat);
  tank.scale.set(0.88, 0.78, 1.55);
  tank.position.set(0, 0.92, -0.26);
  tank.castShadow = true;
  const tankBadge = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.05, 0.26), brassMat);
  tankBadge.position.set(0, 0.94, -0.24);
  bodyTilt.add(tank, tankBadge);

  // Split leather cruiser saddles
  const riderSeat = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.46), leatherMat);
  riderSeat.position.set(0, 0.82, 0.26);
  const pillionSeat = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.38), leatherMat);
  pillionSeat.position.set(0, 0.85, 0.72);
  const rearFender = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.62), blackTankMat);
  rearFender.position.set(0, 0.7, 0.78);
  bodyTilt.add(riderSeat, pillionSeat, rearFender);

  // Classic long chrome peashooter exhaust + flame
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.15, 10), chromeMat);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(0.24, 0.28, 0.58);
  const tailLamp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.08), tailLightMat);
  tailLamp.position.set(0, 0.74, 1.08);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.75, 8), boostGlowMat);
  flame.rotation.x = Math.PI / 2;
  flame.position.set(0.24, 0.28, 1.48);
  bodyTilt.add(exhaust, tailLamp, flame);

  let driverRig: PlayerCharacterRig | undefined;
  if (options?.includeDriver) {
    driverRig = createPlayerCharacter({ height: 1.66, seated: true });
    driverRig.group.position.set(0, 0.28, 0.24);
    bodyTilt.add(driverRig.group);
  }

  const wheels: THREE.Mesh[] = [];
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.14, 18);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.16, 12);
  hubGeo.rotateZ(Math.PI / 2);

  const makeWheel = () => {
    const w = new THREE.Mesh(wheelGeo, rubberMat);
    w.castShadow = true;
    w.add(new THREE.Mesh(hubGeo, chromeMat));
    wheels.push(w);
    return w;
  };

  // Twin chrome telescopic front fork + round hooded headlamp
  const frontFork = new THREE.Group();
  frontFork.position.set(0, 0.32, -0.84);
  for (const sx of [-0.11, 0.11]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.76, 8), chromeMat);
    leg.position.set(sx, 0.38, 0.08);
    leg.rotation.x = -0.22;
    frontFork.add(leg);
  }
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 8), chromeMat);
  handle.rotation.z = Math.PI / 2;
  handle.position.set(0, 0.76, 0.18);
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.18, 12), blackTankMat);
  bucket.rotation.x = Math.PI / 2;
  bucket.position.set(0, 0.68, -0.02);
  const hl = new THREE.Mesh(new THREE.CircleGeometry(0.11, 14), headlightMat);
  hl.position.set(0, 0.68, -0.12);
  hl.rotation.y = Math.PI;
  const frontFender = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.44), chromeMat);
  frontFender.position.set(0, 0.34, 0);
  frontFork.add(handle, bucket, hl, frontFender, makeWheel());
  group.add(frontFork);

  const rearWheel = makeWheel();
  rearWheel.position.set(0, 0.32, 0.78);
  group.add(rearWheel);

  return { group, bodyTilt, frontFork, wheels, driverRig, headlightMat, tailLightMat, boostGlowMat };
}

/** City Sports Car (Aerodynamic Saffron & Graphite Coupe with Spoiler & Twin Stripes) */
export function createSportsCar(
  textures: ProceduralTextureSet,
  options?: { includeDriver?: boolean }
): PlayerVehicleRig {
  const group = new THREE.Group();
  const bodyTilt = new THREE.Group();
  group.add(bodyTilt);

  const saffronMat = new THREE.MeshPhysicalMaterial({
    color: 0xf97316,
    roughness: 0.14,
    metalness: 0.45,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.5,
  });
  const carbonMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.32, metalness: 0.65, envMapIntensity: 1.3 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.14, metalness: 0.94, envMapIntensity: 1.6 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x8cc2de,
    roughness: 0.1,
    transparent: true,
    opacity: 0.45,
    clearcoat: 1,
    depthWrite: false,
  });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: 0.92 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe0f2fe,
    emissiveIntensity: 1.1,
    roughness: 0.15,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.75,
    roughness: 0.25,
  });
  const boostGlowMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.7, 4.9),
    new THREE.MeshBasicMaterial({ map: textures.contactShadow, transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  // Low aerodynamic body shell
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.48, 4.2), saffronMat);
  hull.position.set(0, 0.46, 0);
  hull.castShadow = true;
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.1, 4.32), carbonMat);
  splitter.position.set(0, 0.24, 0);
  // Twin racing stripes along hood/roof
  for (const sx of [-0.18, 0.18]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 4.18), carbonMat);
    stripe.position.set(sx, 0.71, 0);
    bodyTilt.add(stripe);
  }
  // Sloped glass coupe canopy
  const cabinRoof = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.12, 1.75), carbonMat);
  cabinRoof.position.set(0, 1.18, 0.18);
  const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 0.68), glassMat);
  frontGlass.position.set(0, 0.94, -0.78);
  frontGlass.rotation.x = -0.72;
  frontGlass.rotation.y = Math.PI;
  const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.66), glassMat);
  rearGlass.position.set(0, 0.94, 1.16);
  rearGlass.rotation.x = -0.68;

  // Rear GT spoiler wing
  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.08, 0.34), carbonMat);
  wing.position.set(0, 1.06, 1.94);
  for (const sx of [-0.55, 0.55]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.16), carbonMat);
    strut.position.set(sx, 0.86, 1.92);
    bodyTilt.add(strut);
  }

  // Sharp LED headlights & lightbar tail
  for (const sx of [-0.66, 0.66]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.06), headlightMat);
    hl.position.set(sx, 0.5, -2.11);
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.32, 8), chromeMat);
    ex.rotation.x = Math.PI / 2;
    ex.position.set(sx * 0.72, 0.28, 2.12);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.85, 8), boostGlowMat);
    fl.rotation.x = Math.PI / 2;
    fl.position.set(sx * 0.72, 0.28, 2.65);
    bodyTilt.add(hl, ex, fl);
  }
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.1, 0.06), tailLightMat);
  tailBar.position.set(0, 0.58, 2.11);
  bodyTilt.add(hull, splitter, cabinRoof, frontGlass, rearGlass, wing, tailBar);

  let driverRig: PlayerCharacterRig | undefined;
  if (options?.includeDriver) {
    driverRig = createPlayerCharacter({ height: 1.24, seated: true });
    driverRig.group.position.set(0.3, 0.0, 0.1);
    bodyTilt.add(driverRig.group);
  }

  const wheels: THREE.Mesh[] = [];
  const wheelGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.24, 18);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.26, 12);
  rimGeo.rotateZ(Math.PI / 2);
  const makeWheel = () => {
    const w = new THREE.Mesh(wheelGeo, rubberMat);
    w.castShadow = true;
    w.add(new THREE.Mesh(rimGeo, chromeMat));
    wheels.push(w);
    return w;
  };

  const frontFork = new THREE.Group();
  frontFork.position.set(0, 0.33, -1.36);
  for (const sx of [-0.88, 0.88]) {
    const fw = makeWheel();
    fw.position.set(sx, 0, 0);
    frontFork.add(fw);
  }
  group.add(frontFork);

  for (const sx of [-0.88, 0.88]) {
    const rw = makeWheel();
    rw.position.set(sx, 0.33, 1.36);
    group.add(rw);
  }

  return { group, bodyTilt, frontFork, wheels, driverRig, headlightMat, tailLightMat, boostGlowMat };
}

/** Pune Mini Pickup Tempo Truck ("Chhota Hathi" Blue/Silver with Flatbed & Market Crates) */
export function createPickupTempo(
  textures: ProceduralTextureSet,
  options?: { includeDriver?: boolean }
): PlayerVehicleRig {
  const group = new THREE.Group();
  const bodyTilt = new THREE.Group();
  group.add(bodyTilt);

  const blueMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.42, metalness: 0.25 });
  const silverMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.48, metalness: 0.38 });
  const crateMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.woodMap, roughness: 0.85 });
  const mangoMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.6 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x99c6dc,
    roughness: 0.14,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x1a1c1e, roughness: 0.92 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdbe2e8, roughness: 0.22, metalness: 0.85 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffd566,
    emissiveIntensity: 0.95,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.65,
  });
  const boostGlowMat = new THREE.MeshBasicMaterial({
    color: 0xffb703,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.7, 5.1),
    new THREE.MeshBasicMaterial({ map: textures.contactShadow, transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  // Chassis + Cab Forward body + Rear cargo flatbed
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.24, 4.3), silverMat);
  chassis.position.set(0, 0.42, 0);
  const cabLower = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.72, 1.48), blueMat);
  cabLower.position.set(0, 0.86, -1.32);
  cabLower.castShadow = true;
  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.14, 1.38), blueMat);
  cabRoof.position.set(0, 1.78, -1.26);
  const cabBack = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.64, 0.14), blueMat);
  cabBack.position.set(0, 1.45, -0.62);
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 0.58), glassMat);
  windshield.position.set(0, 1.48, -1.96);
  windshield.rotation.y = Math.PI;
  for (const sx of [-0.82, 0.82]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 0.12), blueMat);
    p.position.set(sx, 1.48, -1.92);
    bodyTilt.add(p);
  }

  // Open cargo bed walls & wooden mango crates
  const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.14, 2.58), silverMat);
  bedFloor.position.set(0, 0.58, 0.86);
  const bedWallL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.52, 2.58), silverMat);
  bedWallL.position.set(-0.88, 0.9, 0.86);
  const bedWallR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.52, 2.58), silverMat);
  bedWallR.position.set(0.88, 0.9, 0.86);
  const bedTail = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.52, 0.1), silverMat);
  bedTail.position.set(0, 0.9, 2.1);
  bodyTilt.add(chassis, cabLower, cabRoof, cabBack, windshield, bedFloor, bedWallL, bedWallR, bedTail);

  for (const [cx, cz, ch] of [
    [-0.36, 0.3, 0.58],
    [0.38, 0.42, 0.52],
    [-0.28, 1.28, 0.66],
    [0.36, 1.38, 0.55],
  ]) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.66, ch, 0.72), crateMat);
    c.position.set(cx, 0.65 + ch * 0.5, cz);
    c.castShadow = true;
    const tarp = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.08, 0.62), mangoMat);
    tarp.position.set(cx, 0.69 + ch, cz);
    bodyTilt.add(c, tarp);
  }

  for (const sx of [-0.62, 0.62]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.06), headlightMat);
    hl.position.set(sx, 0.72, -2.07);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.06), tailLightMat);
    tl.position.set(sx, 0.62, 2.16);
    bodyTilt.add(hl, tl);
  }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.8, 8), boostGlowMat);
  flame.rotation.x = Math.PI / 2;
  flame.position.set(0.42, 0.34, 2.55);
  bodyTilt.add(flame);

  let driverRig: PlayerCharacterRig | undefined;
  if (options?.includeDriver) {
    driverRig = createPlayerCharacter({ height: 1.34, seated: true });
    driverRig.group.position.set(0.32, 0.24, -1.22);
    bodyTilt.add(driverRig.group);
  }

  const wheels: THREE.Mesh[] = [];
  const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.22, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.24, 10);
  hubGeo.rotateZ(Math.PI / 2);
  const makeWheel = () => {
    const w = new THREE.Mesh(wheelGeo, rubberMat);
    w.castShadow = true;
    w.add(new THREE.Mesh(hubGeo, chromeMat));
    wheels.push(w);
    return w;
  };

  const frontFork = new THREE.Group();
  frontFork.position.set(0, 0.34, -1.4);
  for (const sx of [-0.82, 0.82]) {
    const fw = makeWheel();
    fw.position.set(sx, 0, 0);
    frontFork.add(fw);
  }
  group.add(frontFork);

  for (const sx of [-0.82, 0.82]) {
    const rw = makeWheel();
    rw.position.set(sx, 0.34, 1.38);
    group.add(rw);
  }

  return { group, bodyTilt, frontFork, wheels, driverRig, headlightMat, tailLightMat, boostGlowMat };
}

/** Drivable Pune PMPML City Transit Bus */
export function createDrivablePmpmlBus(
  textures: ProceduralTextureSet,
  options?: { includeDriver?: boolean }
): PlayerVehicleRig {
  const group = new THREE.Group();
  const bodyTilt = new THREE.Group();
  group.add(bodyTilt);

  const redMat = new THREE.MeshStandardMaterial({ color: 0xb92622, roughness: 0.4, metalness: 0.18 });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xf1e7d5, roughness: 0.48 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b5870,
    roughness: 0.14,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x1e2022, roughness: 0.92 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd8dde3, roughness: 0.25, metalness: 0.85 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffd566,
    emissiveIntensity: 1.0,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.7,
  });
  const boostGlowMat = new THREE.MeshBasicMaterial({
    color: 0xffb703,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 8.8),
    new THREE.MeshBasicMaterial({ map: textures.contactShadow, transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  const lower = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.15, 7.6), redMat);
  lower.position.y = 1.02;
  lower.castShadow = true;
  const band = new THREE.Mesh(new THREE.BoxGeometry(2.39, 0.34, 7.62), creamMat);
  band.position.y = 1.68;
  const upperFront = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.22, 7.52), redMat);
  upperFront.position.y = 2.9;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 7.3), creamMat);
  roof.position.y = 3.1;
  const winSide = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.88, 7.1), glassMat);
  winSide.position.y = 2.34;
  const destBoard = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.22, 0.08), headlightMat);
  destBoard.position.set(0, 2.86, -3.77);
  bodyTilt.add(lower, band, upperFront, roof, winSide, destBoard);

  for (const sx of [-0.74, 0.74]) {
    const hl = new THREE.Mesh(new THREE.CircleGeometry(0.16, 12), headlightMat);
    hl.position.set(sx, 0.88, -3.82);
    hl.rotation.y = Math.PI;
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.06), tailLightMat);
    tl.position.set(sx, 0.9, 3.82);
    bodyTilt.add(hl, tl);
  }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.05, 8), boostGlowMat);
  flame.rotation.x = Math.PI / 2;
  flame.position.set(0.6, 0.45, 4.3);
  bodyTilt.add(flame);

  let driverRig: PlayerCharacterRig | undefined;
  if (options?.includeDriver) {
    driverRig = createPlayerCharacter({ height: 1.45, seated: true });
    driverRig.group.position.set(0.55, 0.52, -3.0);
    bodyTilt.add(driverRig.group);
  }

  const wheels: THREE.Mesh[] = [];
  const wGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.28, 16);
  wGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.3, 10);
  hubGeo.rotateZ(Math.PI / 2);
  const makeWheel = () => {
    const w = new THREE.Mesh(wGeo, rubberMat);
    w.castShadow = true;
    w.add(new THREE.Mesh(hubGeo, chromeMat));
    wheels.push(w);
    return w;
  };

  const frontFork = new THREE.Group();
  frontFork.position.set(0, 0.46, -2.35);
  for (const sx of [-1.12, 1.12]) {
    const fw = makeWheel();
    fw.position.set(sx, 0, 0);
    frontFork.add(fw);
  }
  group.add(frontFork);

  for (const sx of [-1.12, 1.12]) {
    const rw = makeWheel();
    rw.position.set(sx, 0.46, 2.25);
    group.add(rw);
  }

  return { group, bodyTilt, frontFork, wheels, driverRig, headlightMat, tailLightMat, boostGlowMat };
}

/** Airport Utility Baggage Tug Cart (Yellow & White Apron Tractor with Beacon Bar) */
export function createAirportCart(
  textures: ProceduralTextureSet,
  options?: { includeDriver?: boolean }
): PlayerVehicleRig {
  const group = new THREE.Group();
  const bodyTilt = new THREE.Group();
  group.add(bodyTilt);

  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.35, metalness: 0.2 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78 });
  const amberBeacon = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.2,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x99c6dc,
    roughness: 0.14,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffd566,
    emissiveIntensity: 0.95,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.65,
  });
  const boostGlowMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 3.6),
    new THREE.MeshBasicMaterial({ map: textures.contactShadow, transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.56, 2.9), yellowMat);
  body.position.set(0, 0.54, 0);
  body.castShadow = true;
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.16, 3.02), darkMat);
  bumper.position.set(0, 0.28, 0);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.1, 1.5), whiteMat);
  roof.position.set(0, 1.72, -0.1);
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.14, 10), amberBeacon);
  beacon.position.set(0, 1.84, -0.1);
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.62), glassMat);
  windshield.position.set(0, 1.28, -0.82);
  windshield.rotation.y = Math.PI;
  for (const [px, pz] of [
    [-0.62, -0.78],
    [0.62, -0.78],
    [-0.62, 0.58],
    [0.62, 0.58],
  ]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.94, 6), darkMat);
    p.position.set(px, 1.24, pz);
    bodyTilt.add(p);
  }
  // Rear luggage tray with colorful suitcases!
  const tray = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.18, 0.9), darkMat);
  tray.position.set(0, 0.88, 0.92);
  const bag1 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.36, 0.44), new THREE.MeshStandardMaterial({ color: 0x0284c7 }));
  bag1.position.set(-0.3, 1.15, 0.92);
  const bag2 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.32, 0.4), new THREE.MeshStandardMaterial({ color: 0xdc2626 }));
  bag2.position.set(0.32, 1.13, 0.92);
  bodyTilt.add(body, bumper, roof, beacon, windshield, tray, bag1, bag2);

  for (const sx of [-0.46, 0.46]) {
    const hl = new THREE.Mesh(new THREE.CircleGeometry(0.11, 10), headlightMat);
    hl.position.set(sx, 0.58, -1.47);
    hl.rotation.y = Math.PI;
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.06), tailLightMat);
    tl.position.set(sx, 0.58, 1.47);
    bodyTilt.add(hl, tl);
  }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.72, 8), boostGlowMat);
  flame.rotation.x = Math.PI / 2;
  flame.position.set(0, 0.36, 1.82);
  bodyTilt.add(flame);

  let driverRig: PlayerCharacterRig | undefined;
  if (options?.includeDriver) {
    driverRig = createPlayerCharacter({ height: 1.32, seated: true });
    driverRig.group.position.set(0.24, 0.16, -0.14);
    bodyTilt.add(driverRig.group);
  }

  const wheels: THREE.Mesh[] = [];
  const wGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.18, 14);
  wGeo.rotateZ(Math.PI / 2);
  const makeWheel = () => {
    const w = new THREE.Mesh(wGeo, darkMat);
    w.castShadow = true;
    wheels.push(w);
    return w;
  };

  const frontFork = new THREE.Group();
  frontFork.position.set(0, 0.25, -0.96);
  for (const sx of [-0.66, 0.66]) {
    const fw = makeWheel();
    fw.position.set(sx, 0, 0);
    frontFork.add(fw);
  }
  group.add(frontFork);

  for (const sx of [-0.66, 0.66]) {
    const rw = makeWheel();
    rw.position.set(sx, 0.25, 0.96);
    group.add(rw);
  }

  return { group, bodyTilt, frontFork, wheels, driverRig, headlightMat, tailLightMat, boostGlowMat };
}

// ============================================================================
// 9 NEW PUNE OPEN-WORLD PLACES
// ============================================================================

/** 16. Nehru / MCA Cricket Maidan Stadium (Enterable Oval Pitch & 4 Floodlight Towers) */
export function createCricketMaidan(textures: ProceduralTextureSet): THREE.Group {
  // Centered at (186, 0, 118)
  const group = new THREE.Group();
  const standMat = new THREE.MeshStandardMaterial({ color: 0xd9cbb8, map: textures.sandstoneMap, roughness: 0.78 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.45 });
  const turfMat = new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.92 });
  const pitchMat = new THREE.MeshStandardMaterial({ color: 0xcab084, roughness: 0.88 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.7 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff8dc,
    emissiveIntensity: 1.5,
  });

  // Oval lush cricket outfield + center 22-yard pitch + white crease lines
  const field = new THREE.Mesh(new THREE.CylinderGeometry(20.5, 20.5, 0.14, 32), turfMat);
  field.scale.set(1.02, 1, 0.9);
  field.position.y = 0.07;
  field.receiveShadow = true;
  const pitch = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.16, 3.2), pitchMat);
  pitch.position.y = 0.09;
  const sightscreen = new THREE.Mesh(new THREE.BoxGeometry(3.0, 4.5, 8.0), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
  sightscreen.position.set(14.5, 2.25, 0);
  group.add(field, pitch, sightscreen);

  // Stands matching colliders: N (-26..-20), E (+20..+28), SW (-24..-6, +20..+26), SE (+6..+28, +20..+26)
  const standSpecs: [number, number, number, number, number][] = [
    [0, -23, 48, 6.0, 6.2],
    [24, 0, 8.0, 52, 6.8],
    [-15, 23, 18, 6.0, 6.2],
    [17, 23, 22, 6.0, 6.2],
  ];
  for (const [sx, sz, sw, sd, sh] of standSpecs) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sd), standMat);
    base.position.set(sx, sh * 0.5, sz);
    base.castShadow = true;
    base.receiveShadow = true;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(sw + 0.8, 0.5, sd + 0.8), roofMat);
    canopy.position.set(sx, sh + 0.25, sz);
    group.add(base, canopy);
  }

  // 4 Floodlight Towers at corners (±24, ±23)
  for (const [tx, tz] of [
    [-24, -23],
    [24, -23],
    [-24, 23],
    [24, 23],
  ]) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.75, 21, 10), steelMat);
    mast.position.set(tx, 10.5, tz);
    mast.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.1, 0.5), bulbMat);
    head.position.set(tx, 20.6, tz);
    head.lookAt(0, 0, 0);
    group.add(mast, head);
  }

  return group;
}

/** 17. Empress Botanical Big Garden (Central Fountain, Pergolas & Flower Beds) */
export function createBigGarden(textures: ProceduralTextureSet): THREE.Group {
  // Centered at (196, 0, -22)
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.sandstoneMap, roughness: 0.8 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.woodMap, roughness: 0.78 });
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.14, metalness: 0.35 });
  const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x2d6a2e, roughness: 0.9 });

  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 0.14, 28), stoneMat);
  plaza.position.y = 0.07;
  plaza.receiveShadow = true;
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.8, 0.85, 24), stoneMat);
  basin.position.y = 0.42;
  const pool = new THREE.Mesh(new THREE.CircleGeometry(3.15, 24), waterMat);
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.86;
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.65, 2.2, 12), stoneMat);
  spire.position.y = 1.1;
  group.add(plaza, basin, pool, spire);

  // Ornamental flower hedges & garden pergolas
  const flowerColors = [0xf43f5e, 0xf59e0b, 0xa855f7, 0xec4899];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const fx = Math.cos(a) * 10.5;
    const fz = Math.sin(a) * 10.5;
    const hedge = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.65, 2.6), hedgeMat);
    hedge.position.set(fx, 0.35, fz);
    hedge.rotation.y = -a;
    const blossoms = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 0.25, 1.6),
      new THREE.MeshStandardMaterial({ color: flowerColors[i], roughness: 0.7 })
    );
    blossoms.position.set(fx, 0.75, fz);
    blossoms.rotation.y = -a;
    group.add(hedge, blossoms);

    const pergolaRoof = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.22, 2.8), woodMat);
    pergolaRoof.position.set(Math.cos(a) * 18, 3.2, Math.sin(a) * 18);
    group.add(pergolaRoof);
  }

  return group;
}

/** 18. Pune Heritage School Campus (Red-Brick Schoolhouse, Clock Gable & Sports Court) */
export function createHeritageSchool(textures: ProceduralTextureSet): THREE.Group {
  // Centered at (-117, 0, -194)
  const group = new THREE.Group();
  const brickMat = new THREE.MeshStandardMaterial({ color: 0xb94a38, map: textures.sandstoneMap, roughness: 0.8 });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xf4ebd9, roughness: 0.75 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x8f3a24, map: textures.roofTileMap, roughness: 0.85 });
  const courtMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.86 });

  const mainHall = new THREE.Mesh(new THREE.BoxGeometry(34, 9.2, 14), brickMat);
  mainHall.position.set(0, 4.6, 0);
  mainHall.castShadow = true;
  mainHall.receiveShadow = true;
  const wingW = new THREE.Mesh(new THREE.BoxGeometry(8, 7.2, 8), brickMat);
  wingW.position.set(-13, 3.6, 11);
  wingW.castShadow = true;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(20, 2.6, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.25, 1, 0.56);
  roof.position.set(0, 10.5, 0);

  // Clock gable + school porch
  const gable = new THREE.Mesh(new THREE.BoxGeometry(5.6, 4.6, 2.2), creamMat);
  gable.position.set(0, 9.6, 6.8);
  const clockFace = new THREE.Mesh(
    new THREE.CircleGeometry(1.1, 16),
    new THREE.MeshStandardMaterial({ color: 0xfff8eb, emissive: 0xfde68a, emissiveIntensity: 0.3 })
  );
  clockFace.position.set(0, 10.1, 7.95);
  group.add(mainHall, wingW, roof, gable, clockFace);

  // Front blue basketball & assembly playground court
  const court = new THREE.Mesh(new THREE.BoxGeometry(19, 0.14, 11), courtMat);
  court.position.set(3, 0.07, 15.5);
  court.receiveShadow = true;
  group.add(court);

  return group;
}

/** 19. Shivajinagar Main Bus Stand (North Central Multi-Bay PMPML Transit Hub) */
export function createMainBusStand(textures: ProceduralTextureSet): THREE.Group {
  // Centered at (36, 0, -188)
  const group = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xd6d3cd, roughness: 0.8 });
  const redSteelMat = new THREE.MeshStandardMaterial({ color: 0xb92622, roughness: 0.45, metalness: 0.5 });
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.asphaltMap, roughness: 0.88 });

  const apron = new THREE.Mesh(new THREE.BoxGeometry(40, 0.14, 28), asphaltMat);
  apron.position.set(0, 0.07, 6);
  apron.receiveShadow = true;
  const terminal = new THREE.Mesh(new THREE.BoxGeometry(36, 7.4, 16), concreteMat);
  terminal.position.set(0, 3.7, -2);
  terminal.castShadow = true;
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(38, 0.55, 21), redSteelMat);
  canopy.position.set(0, 7.8, 0.8);
  canopy.castShadow = true;
  const kiosk = new THREE.Mesh(new THREE.BoxGeometry(16, 3.2, 2.5), concreteMat);
  kiosk.position.set(0, 1.6, 8.2);
  kiosk.castShadow = true;
  group.add(apron, terminal, canopy, kiosk);

  // Decorative parked bay PMPML bus
  const standbyBus = createPmpmlBus(textures).group;
  standbyBus.position.set(-11, 0, 13);
  standbyBus.rotation.y = Math.PI * 0.5;
  group.add(standbyBus);

  return group;
}

/** 20. Katraj Zoo Park (Safari Gate, Deer & Tiger Enclosures, Elephant Pavilion & Pond) */
export function createZooPark(textures: ProceduralTextureSet): THREE.Group {
  // Centered at (186, 0, 182)
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.woodMap, roughness: 0.82 });
  const thatchMat = new THREE.MeshStandardMaterial({ color: 0xc29b59, roughness: 0.92 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.basaltMap, roughness: 0.88 });
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.16, metalness: 0.3 });

  // Safari West Arch Gate (at local x = -34, leaving z: -5..+5 wide open!)
  const gateN = new THREE.Mesh(new THREE.BoxGeometry(4.0, 4.8, 11.0), woodMat);
  gateN.position.set(-34, 2.4, -10.5);
  gateN.castShadow = true;
  const gateS = new THREE.Mesh(new THREE.BoxGeometry(4.0, 4.8, 11.0), woodMat);
  gateS.position.set(-34, 2.4, 10.5);
  gateS.castShadow = true;
  const archBeam = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.6, 15.0), woodMat);
  archBeam.position.set(-34, 5.4, 0);
  group.add(gateN, gateS, archBeam);

  // Deer paddock (-10, -12), Tiger rock habitat (+17, -6), Elephant Pavilion (-10, +13)
  const deerFence = new THREE.Mesh(new THREE.BoxGeometry(20, 1.8, 10), woodMat);
  deerFence.position.set(-10, 0.9, -12);
  const deerRoof = new THREE.Mesh(new THREE.ConeGeometry(4.5, 2.0, 6), thatchMat);
  deerRoof.position.set(-10, 4.2, -12);

  const tigerRock = new THREE.Mesh(new THREE.BoxGeometry(22, 2.4, 20), stoneMat);
  tigerRock.position.set(17, 1.2, -6);
  const tigerSilhouette = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.95, 2.4),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6 })
  );
  tigerSilhouette.position.set(15, 2.9, -6);

  const elephantHall = new THREE.Mesh(new THREE.BoxGeometry(20, 4.2, 10), woodMat);
  elephantHall.position.set(-10, 2.1, 13);
  const elephantRoof = new THREE.Mesh(new THREE.ConeGeometry(11.5, 2.4, 4), thatchMat);
  elephantRoof.rotation.y = Math.PI / 4;
  elephantRoof.scale.set(1.2, 1, 0.7);
  elephantRoof.position.set(-10, 5.4, 13);

  // Zoo pond (+16, +14)
  const pond = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.7, 0.45, 24), stoneMat);
  pond.position.set(16, 0.22, 14);
  const pondWater = new THREE.Mesh(new THREE.CircleGeometry(5.0, 24), waterMat);
  pondWater.rotation.x = -Math.PI / 2;
  pondWater.position.set(16, 0.47, 14);

  group.add(deerFence, deerRoof, tigerRock, tigerSilhouette, elephantHall, elephantRoof, pond, pondWater);
  return group;
}

/** 21. Pune Lohegaon Airport (Runway 09/27, Glass Concourse, ATC Tower & Parked Airliner) */
export function createPuneAirport(textures: ProceduralTextureSet): THREE.Group {
  // Centered at (184, 0, -242)
  const group = new THREE.Group();
  const tarmacMat = new THREE.MeshStandardMaterial({ color: 0x2f333a, map: textures.asphaltMap, roughness: 0.85 });
  const terminalMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.35 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    roughness: 0.12,
    metalness: 0.3,
    transparent: true,
    opacity: 0.65,
  });
  const whitePlaneMat = new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.2, clearcoat: 0.9 });
  const saffronTailMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35 });
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, polygonOffset: true, polygonOffsetFactor: -2 });

  // Huge paved airport tarmac apron + Runway 09/27 (156m × 18m at local z = -16)
  const apron = new THREE.Mesh(new THREE.BoxGeometry(156, 0.16, 62), tarmacMat);
  apron.position.set(4, 0.08, 0);
  apron.receiveShadow = true;
  group.add(apron);

  for (let i = -64; i <= 72; i += 10) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 0.65), stripeMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(i, 0.18, -16);
    group.add(dash);
  }

  // Terminal Concourse (world x: 156..204, z: -234..-220 -> local x: -4, z: +15)
  const terminal = new THREE.Mesh(new THREE.BoxGeometry(48, 8.8, 14), terminalMat);
  terminal.position.set(-4, 4.4, 15);
  terminal.castShadow = true;
  const termGlass = new THREE.Mesh(new THREE.BoxGeometry(46, 5.2, 14.3), glassMat);
  termGlass.position.set(-4, 4.6, 15);
  const termRoof = new THREE.Mesh(new THREE.BoxGeometry(52, 0.8, 18), terminalMat);
  termRoof.position.set(-4, 9.2, 15);
  group.add(terminal, termGlass, termRoof);

  // ATC Control Tower (world x: 145, z: -229 -> local x: -39, z: +13)
  const atcShaft = new THREE.Mesh(new THREE.BoxGeometry(5.6, 20, 5.6), terminalMat);
  atcShaft.position.set(-39, 10, 13);
  atcShaft.castShadow = true;
  const atcCab = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 3.2, 3.4, 8), glassMat);
  atcCab.position.set(-39, 21.4, 13);
  const atcDish = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.6, 0.8), saffronTailMat);
  atcDish.position.set(-39, 24.0, 13);
  group.add(atcShaft, atcCab, atcDish);

  // Parked Commercial Jetliner on Apron (world x: 230, z: -238 -> local x: +46, z: +4)
  const jet = new THREE.Group();
  jet.position.set(46, 2.2, 4);
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 24, 16), whitePlaneMat);
  fuselage.rotation.z = Math.PI / 2;
  fuselage.castShadow = true;
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.74, 16, 12), whitePlaneMat);
  nose.scale.set(2.1, 1, 1);
  nose.position.set(-12, 0, 0);
  const wings = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.32, 22), whitePlaneMat);
  wings.position.set(-1, -0.35, 0);
  wings.castShadow = true;
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(3.2, 4.4, 0.36), saffronTailMat);
  tailFin.position.set(10.5, 2.6, 0);
  jet.add(fuselage, nose, wings, tailFin);
  group.add(jet);

  return group;
}

/** 22. Deccan Kirana & Grocery Store (Colorful Awning, Mango & Grain Crates) */
export function createGroceryStore(textures: ProceduralTextureSet): THREE.Group {
  // Centered at (-130, 0, -26)
  const group = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, map: textures.sandstoneMap, roughness: 0.78 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.75 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.woodMap, roughness: 0.85 });

  const shop = new THREE.Mesh(new THREE.BoxGeometry(14, 6.2, 16), wallMat);
  shop.position.set(-1, 3.1, 0);
  shop.castShadow = true;
  const awning = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.32, 15), roofMat);
  awning.position.set(7.1, 3.6, 0);
  awning.rotation.z = -0.25;
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 1.4, 10),
    new THREE.MeshStandardMaterial({ color: 0x16a34a, emissive: 0x15803d, emissiveIntensity: 0.35 })
  );
  sign.position.set(6.2, 5.4, 0);
  group.add(shop, awning, sign);

  // Fruit & grain display crates out front
  const produceColors = [0xf59e0b, 0xef4444, 0x22c55e, 0xeab308];
  for (let i = 0; i < 4; i++) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.75, 2.2), woodMat);
    crate.position.set(6.8, 0.38, -4.5 + i * 3.0);
    const fruit = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 0.25, 1.9),
      new THREE.MeshStandardMaterial({ color: produceColors[i], roughness: 0.65 })
    );
    fruit.position.set(6.8, 0.82, -4.5 + i * 3.0);
    group.add(crate, fruit);
  }

  return group;
}

/** 23. MG City Super Market (Glass Plaza Canopy & Shopping Bays) */
export function createSuperMarket(textures: ProceduralTextureSet): THREE.Group {
  // Centered at (204, 0, 46)
  const group = new THREE.Group();
  const facadeMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.55 });
  const tealMat = new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.4, metalness: 0.2 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x67e8f9,
    roughness: 0.12,
    transparent: true,
    opacity: 0.62,
  });
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.asphaltMap, roughness: 0.88 });

  const parking = new THREE.Mesh(new THREE.BoxGeometry(16, 0.14, 34), asphaltMat);
  parking.position.set(-18, 0.07, 0);
  parking.receiveShadow = true;

  const hall = new THREE.Mesh(new THREE.BoxGeometry(26, 9.2, 32), facadeMat);
  hall.position.set(1, 4.6, 0);
  hall.castShadow = true;
  const band = new THREE.Mesh(new THREE.BoxGeometry(26.4, 1.8, 32.4), tealMat);
  band.position.set(1, 8.6, 0);
  const windowFront = new THREE.Mesh(new THREE.BoxGeometry(0.4, 5.4, 24), glassMat);
  windowFront.position.set(-12.1, 3.1, 0);
  const marquee = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.45, 16),
    new THREE.MeshStandardMaterial({ color: 0xf4b400, emissive: 0xf4b400, emissiveIntensity: 0.4 })
  );
  marquee.position.set(-13.4, 5.6, 0);
  group.add(parking, hall, band, windowFront, marquee);

  return group;
}

/** 24. Chakan–Bhosari Big Factory (Saw-Tooth Sheds, Smokestacks & Steel Silos) */
export function createBigFactory(textures: ProceduralTextureSet): THREE.Group {
  // Centered at (-186, 0, -252)
  const group = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.48, metalness: 0.65 });
  const brickMat = new THREE.MeshStandardMaterial({ color: 0x8b4536, map: textures.sandstoneMap, roughness: 0.82 });
  const chimneyMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.65 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.78 });

  // Main factory plant (world x: -222..-158, z: -272..-236 -> local x: -4, z: -2)
  const plant = new THREE.Mesh(new THREE.BoxGeometry(64, 11.5, 36), steelMat);
  plant.position.set(-4, 5.75, -2);
  plant.castShadow = true;
  plant.receiveShadow = true;
  group.add(plant);

  // Saw-tooth roof ridges
  for (let i = -2; i <= 2; i++) {
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(10, 2.8, 36), concreteMat);
    ridge.position.set(-4 + i * 12, 12.6, -2);
    ridge.rotation.z = 0.28;
    group.add(ridge);
  }

  // Admin office wing (world x: -218..-196, z: -236..-225 -> local x: -21, z: +21.5)
  const office = new THREE.Mesh(new THREE.BoxGeometry(22, 7.2, 11), brickMat);
  office.position.set(-21, 3.6, 21.5);
  office.castShadow = true;
  group.add(office);

  // Twin Industrial Silos (world (-152, -242) & (-152, -252) -> local (+34, +10) & (+34, 0))
  for (const sz of [10, 0]) {
    const silo = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.1, 15, 16), concreteMat);
    silo.position.set(34, 7.5, sz);
    silo.castShadow = true;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(3.2, 2.2, 16), steelMat);
    cap.position.set(34, 16.0, sz);
    group.add(silo, cap);
  }

  // Tall twin factory smokestacks rising above main plant roof
  for (const sx of [-18, 8]) {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.8, 28, 12), chimneyMat);
    stack.position.set(sx, 14, -12);
    stack.castShadow = true;
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 2.5, 12), concreteMat);
    ring.position.set(sx, 25, -12);
    group.add(stack, ring);
  }

  return group;
}


