import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';
import type { WadaBlock } from './worldData';
import {
  createMarathaArchSurroundGeometry,
  createRoofFinialGeometry,
  createWaterTankGeometry,
} from './proceduralGeometry';

// Shared cached procedural architectural geometries (reused across all Wada blocks)
let _wadaArchGeo: THREE.ExtrudeGeometry | null = null;
let _wadaFinialGeo: THREE.LatheGeometry | null = null;
let _wadaTankGeo: THREE.LatheGeometry | null = null;
function getWadaSharedGeos() {
  if (!_wadaArchGeo) _wadaArchGeo = createMarathaArchSurroundGeometry(2.48, 2.55, 0.22);
  if (!_wadaFinialGeo) _wadaFinialGeo = createRoofFinialGeometry();
  if (!_wadaTankGeo) _wadaTankGeo = createWaterTankGeometry(true);
  return { archGeo: _wadaArchGeo, finialGeo: _wadaFinialGeo, tankGeo: _wadaTankGeo };
}

/** Authoritative requested PBR roughness standards across the entire game */
export const PBR_STANDARDS = {
  carPaintRoughness: 0.36,
  chromeRoughness: 0.16,
  leatherRoughness: 0.56,
  tireRoughness: 0.88,
} as const;

/**
 * Upgrade a car paint material to a mirror-smooth dual-lobe Clearcoat PBR finish
 * with its own custom grazing-angle Fresnel coat reflection via onBeforeCompile.
 */
export function upgradeCarPaintWithClearcoatFresnel(mat: THREE.Material): THREE.MeshPhysicalMaterial {
  if (!(mat instanceof THREE.MeshPhysicalMaterial)) {
    const src = mat as THREE.MeshStandardMaterial;
    const phys = new THREE.MeshPhysicalMaterial({
      color: src.color ? src.color.clone() : new THREE.Color(0xffffff),
      roughness: PBR_STANDARDS.carPaintRoughness,
      metalness: Math.max(src.metalness ?? 0.45, 0.42),
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      ior: 1.54,
      reflectivity: 1.0,
      envMapIntensity: 1.65,
    });
    injectClearcoatFresnelShader(phys);
    return phys;
  }
  mat.roughness = PBR_STANDARDS.carPaintRoughness;
  mat.clearcoat = 1.0;
  mat.clearcoatRoughness = 0.04;
  mat.ior = 1.54;
  mat.reflectivity = 1.0;
  mat.envMapIntensity = Math.max(mat.envMapIntensity ?? 1, 1.65);
  injectClearcoatFresnelShader(mat);
  return mat;
}

function injectClearcoatFresnelShader(mat: THREE.MeshPhysicalMaterial): void {
  if (mat.userData.__ccFresnelPatched) return;
  mat.userData.__ccFresnelPatched = true;
  mat.customProgramCacheKey = () => 'pune-clearcoat-fresnel-v2';
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      /* glsl */ `
      // Dedicated mirror-smooth clearcoat Fresnel rim sheen (GLSL ES safe pow)
      vec3 ccViewDir = normalize(vViewPosition);
      vec3 ccNorm = normalize(normal);
      float ccNdotV = clamp(dot(ccNorm, ccViewDir), 0.0, 1.0);
      float ccFresnel = 0.04 + 0.96 * pow(max(1.0 - ccNdotV, 0.0001), 5.0);
      vec3 ccSkyCoat = mix(vec3(0.75, 0.86, 1.0), vec3(1.0, 0.84, 0.62), smoothstep(0.0, 0.5, ccNorm.y));
      gl_FragColor.rgb += ccSkyCoat * ccFresnel * 0.42;
      #include <dithering_fragment>
      `
    );
  };
  mat.needsUpdate = true;
}

/**
 * Walk a vehicle rig and enforce exact PBR roughness standards:
 * car paint 0.36 (+ Fresnel clearcoat on desktop/flagship), chrome 0.16, leather 0.56, tires 0.88.
 */
export function enforceVehiclePbrStandards(
  rigRoot: THREE.Object3D,
  allowCustomClearcoat = true
): void {
  const matCache = new Map<string, THREE.Material>();
  rigRoot.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (Array.isArray(obj.material)) return;
    const m = obj.material;
    if (!(m instanceof THREE.MeshStandardMaterial)) return;
    // Skip glowing lights, glass, shadows, boost flares
    if (m.transparent && m.opacity < 0.95) return;
    if (m.emissive && m.emissiveIntensity > 0.15) return;

    const key = m.uuid;
    if (matCache.has(key)) {
      obj.material = matCache.get(key)!;
      return;
    }

    const r = m.roughness;
    const met = m.metalness;
    const lum = m.color.r * 0.299 + m.color.g * 0.587 + m.color.b * 0.114;

    if (met >= 0.82 && lum >= 0.5) {
      // Chrome
      m.roughness = PBR_STANDARDS.chromeRoughness;
      m.metalness = 0.96;
      m.envMapIntensity = allowCustomClearcoat ? 1.75 : 1.15;
      matCache.set(key, m);
    } else if (lum < 0.14 && r >= 0.8) {
      // Rubber / Tires
      m.roughness = PBR_STANDARDS.tireRoughness;
      m.metalness = 0.02;
      matCache.set(key, m);
    } else if (met < 0.15 && r >= 0.62 && r <= 0.86 && m.color.r >= m.color.b && lum < 0.38) {
      // Leather seats / grips / dash
      m.roughness = PBR_STANDARDS.leatherRoughness;
      m.metalness = 0.04;
      matCache.set(key, m);
    } else if (met >= 0.22 || (m instanceof THREE.MeshPhysicalMaterial && m.clearcoat > 0.1) || (r <= 0.48 && lum > 0.14 && lum < 0.95)) {
      if (allowCustomClearcoat) {
        // Car paint body panel -> roughness 0.36 + mirror clearcoat with Fresnel!
        const upgraded = upgradeCarPaintWithClearcoatFresnel(m);
        obj.material = upgraded;
        matCache.set(key, upgraded);
      } else {
        // Mobile-safe glossy PBR MeshStandardMaterial (no custom onBeforeCompile / clearcoat pass on PowerVR!)
        const std = new THREE.MeshStandardMaterial({
          color: m.color ? m.color.clone() : new THREE.Color(0xffffff),
          roughness: PBR_STANDARDS.carPaintRoughness,
          metalness: Math.max(m.metalness ?? 0.4, 0.38),
          envMapIntensity: 1.05,
        });
        obj.material = std;
        matCache.set(key, std);
      }
    } else {
      if (!allowCustomClearcoat && m instanceof THREE.MeshPhysicalMaterial) {
        const std = new THREE.MeshStandardMaterial({
          color: m.color ? m.color.clone() : new THREE.Color(0xffffff),
          roughness: m.roughness,
          metalness: m.metalness,
          transparent: m.transparent,
          opacity: m.opacity,
          envMapIntensity: 1.0,
        });
        obj.material = std;
        matCache.set(key, std);
      } else {
        matCache.set(key, m);
      }
    }
  });
}

export interface PlayerCharacterRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  hipsGroup: THREE.Group;
  spineGroup: THREE.Group;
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
  leftFoot: THREE.Group;
  rightFoot: THREE.Group;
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
 * Realistic Articulated 3D Pune Character Model (~7.5-head athletic proportions):
 * Hierarchical pelvis (`hipsGroup`) -> spine/chest (`spineGroup`) -> neck & head (`headGroup`),
 * broad sculpted shoulders with relaxed elbow flexion & detailed hands, tapered cotton kurta
 * with flared hem, curved maroon-gold gamcha/uparne shawl anchored to the spine, articulated
 * long-legged dhoti drape with knee joints, and sculpted Kolhapuri leather chappals.
 * Faces -Z in Pune Drift world space via inner root rotation.
 */
export function createPlayerCharacter(options?: {
  height?: number;
  seated?: boolean;
  includeShadow?: boolean;
  textures?: ProceduralTextureSet;
}): PlayerCharacterRig {
  const targetHeight = options?.height ?? 1.84;
  const designHeight = 2.58;
  const baseScale = targetHeight / designHeight;
  const seated = options?.seated ?? false;

  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.rotation.y = Math.PI; // Inner +Z faces -Z forward in world space
  bodyGroup.scale.setScalar(baseScale);
  group.add(bodyGroup);

  if (options?.includeShadow && options.textures) {
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 1.1),
      new THREE.MeshBasicMaterial({
        map: options.textures.contactShadow,
        transparent: true,
        depthWrite: false,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.005;
    group.add(shadow);
  }

  // Realistic cloth (with woven fabric normal map), leather (0.56), and skin PBR materials
  const fabricNormal = options?.textures?.fabricNormal ?? null;
  const fabricNormalScale = new THREE.Vector2(0.75, 0.75);
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc27e42, roughness: 0.54, metalness: 0.02 });
  const skinShadeMat = new THREE.MeshStandardMaterial({ color: 0xad6b34, roughness: 0.58 });
  const kurtaMat = new THREE.MeshStandardMaterial({
    color: 0xf4ecd8,
    roughness: 0.86,
    metalness: 0.02,
    normalMap: fabricNormal,
    normalScale: fabricNormalScale,
  });
  const kurtaTrimMat = new THREE.MeshStandardMaterial({
    color: 0xe3d6b8,
    roughness: 0.82,
    normalMap: fabricNormal,
    normalScale: fabricNormalScale,
  });
  const dhotiMat = new THREE.MeshStandardMaterial({
    color: 0xe9e3d2,
    roughness: 0.9,
    normalMap: fabricNormal,
    normalScale: fabricNormalScale,
  });
  const dhotiShadowMat = new THREE.MeshStandardMaterial({
    color: 0xd8d0bc,
    roughness: 0.92,
    normalMap: fabricNormal,
    normalScale: fabricNormalScale,
  });
  const shawlMat = new THREE.MeshStandardMaterial({
    color: 0x8b2332,
    roughness: 0.82,
    normalMap: fabricNormal,
    normalScale: fabricNormalScale,
  });
  const zariGoldMat = new THREE.MeshStandardMaterial({ color: 0xd9a438, roughness: 0.24, metalness: 0.78 });
  const turbanMat = new THREE.MeshStandardMaterial({
    color: 0xd97b1e,
    roughness: 0.78,
    normalMap: fabricNormal,
    normalScale: fabricNormalScale,
  });
  const turbanDarkMat = new THREE.MeshStandardMaterial({
    color: 0xc26514,
    roughness: 0.82,
    normalMap: fabricNormal,
    normalScale: fabricNormalScale,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x5c3419,
    roughness: PBR_STANDARDS.leatherRoughness,
    metalness: 0.04,
  });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0x2d1a0d, roughness: PBR_STANDARDS.tireRoughness });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1b1715, roughness: 0.88 });
  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xfaf7f0, roughness: 0.25 });
  const buttonMat = new THREE.MeshStandardMaterial({ color: 0xc99c38, roughness: PBR_STANDARDS.chromeRoughness, metalness: 0.92 });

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

  // --- PELVIS / HIPS PIVOT (y = 1.19 gives athletic ~46% leg proportion & flush soles) ---
  const hipY = 1.19;
  const hipsGroup = new THREE.Group();
  hipsGroup.position.set(0, hipY, 0);
  bodyGroup.add(hipsGroup);

  // Tapered pelvis dhoti wrap (fitted, athletic silhouette instead of barrel cylinder)
  const dhotiWaist = createMesh(new THREE.CylinderGeometry(0.245, 0.285, 0.32, 24), dhotiMat, 0, 0.04, 0);
  dhotiWaist.scale.set(1.06, 1, 0.78);
  hipsGroup.add(dhotiWaist);

  // Compact tucked center dhoti drape (ends above knee stride zone so legs never clip)
  const pleatMain = createMesh(new THREE.CylinderGeometry(0.08, 0.11, 0.42, 12), dhotiMat, 0, -0.18, 0.14);
  pleatMain.scale.set(1.1, 1, 0.52);
  pleatMain.rotation.x = -0.06;
  const pleatSubL = createMesh(new THREE.BoxGeometry(0.045, 0.38, 0.04), dhotiShadowMat, -0.06, -0.17, 0.13);
  pleatSubL.rotation.z = -0.06;
  const pleatSubR = createMesh(new THREE.BoxGeometry(0.045, 0.38, 0.04), dhotiShadowMat, 0.06, -0.17, 0.13);
  pleatSubR.rotation.z = 0.06;
  const pleatHem = createMesh(new THREE.BoxGeometry(0.13, 0.032, 0.055), zariGoldMat, 0, -0.38, 0.155);
  hipsGroup.add(pleatMain, pleatSubL, pleatSubR, pleatHem);

  // --- ARTICULATED LONG LEGS (THIGH -> KNEE -> SHIN -> ANKLE -> KOLHAPURI CHAPPAL) ---
  const makeDhotiLeg = (side: -1 | 1): { leg: THREE.Group; shin: THREE.Group; foot: THREE.Group } => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.135, -0.02, 0);

    // Sculpted draped upper dhoti thigh tapering cleanly into the knee
    const thigh = createMesh(new THREE.CylinderGeometry(0.152, 0.116, 0.56, 18), dhotiMat, 0, -0.28, 0);
    thigh.scale.set(0.98, 1, 1.04);
    const kneeCap = createMesh(new THREE.SphereGeometry(0.112, 14, 12), dhotiMat, 0, -0.56, 0.01);
    kneeCap.scale.set(0.96, 0.85, 0.98);
    const foldRing = createMesh(new THREE.TorusGeometry(0.116, 0.019, 8, 16), dhotiShadowMat, 0, -0.53, 0);
    foldRing.rotation.x = Math.PI / 2 + 0.12;
    leg.add(thigh, kneeCap, foldRing);

    // Articulated knee pivot at y = -0.56 -> ankle at -0.51 -> sole bottom at -0.60
    const shin = new THREE.Group();
    shin.position.set(0, -0.56, 0);

    const upperShin = createMesh(new THREE.CylinderGeometry(0.106, 0.078, 0.25, 16), dhotiMat, 0, -0.12, 0);
    const calfMuscle = createMesh(new THREE.SphereGeometry(0.07, 12, 10), skinMat, 0, -0.26, -0.012);
    calfMuscle.scale.set(0.9, 1.55, 0.96);
    const calfSkin = createMesh(new THREE.CylinderGeometry(0.062, 0.048, 0.34, 14), skinMat, 0, -0.36, 0);
    const ankleBand = createMesh(new THREE.SphereGeometry(0.052, 10, 8), skinMat, 0, -0.51, 0);

    // Articulated ankle / foot pivot for heel-strike dorsiflexion & toe-off push
    const footGroup = new THREE.Group();
    footGroup.position.set(0, -0.51, 0);

    const foot = createMesh(new THREE.BoxGeometry(0.106, 0.055, 0.23), skinMat, 0, -0.035, 0.065);
    const toes = createMesh(new THREE.SphereGeometry(0.052, 10, 8), skinMat, 0, -0.04, 0.17);
    toes.scale.set(1.02, 0.55, 0.88);
    const sole = createMesh(new THREE.BoxGeometry(0.128, 0.025, 0.285), soleMat, 0, -0.075, 0.068);
    const heel = createMesh(new THREE.BoxGeometry(0.122, 0.02, 0.085), soleMat, 0, -0.084, -0.03);
    const vampStrap = createMesh(new THREE.BoxGeometry(0.132, 0.028, 0.072), leatherMat, 0, -0.022, 0.095);
    const toeStrap = createMesh(new THREE.TorusGeometry(0.025, 0.009, 6, 10), leatherMat, side * -0.022, -0.035, 0.16);
    toeStrap.rotation.x = Math.PI / 2;

    footGroup.add(foot, toes, sole, heel, vampStrap, toeStrap);
    shin.add(upperShin, calfMuscle, calfSkin, ankleBand, footGroup);
    leg.add(shin);
    return { leg, shin, foot: footGroup };
  };

  const leftLegRig = makeDhotiLeg(-1);
  const rightLegRig = makeDhotiLeg(1);
  hipsGroup.add(leftLegRig.leg, rightLegRig.leg);

  // --- SPINE / TORSO PIVOT (allows natural chest posture, forward lean & shoulder twist) ---
  const spineGroup = new THREE.Group();
  spineGroup.position.set(0, 0.08, 0); // Relative to hipsGroup (y = 1.26 world)
  hipsGroup.add(spineGroup);

  // V-tapered athletic cotton kurta: tailored waist nip -> broad chest -> sculpted hem flare
  const kurtaProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.305, 0.02),
    new THREE.Vector2(0.275, 0.22),
    new THREE.Vector2(0.242, 0.42),
    new THREE.Vector2(0.295, 0.68),
    new THREE.Vector2(0.275, 0.84),
    new THREE.Vector2(0.13, 0.91),
    new THREE.Vector2(0.0, 0.91),
  ];
  const kurtaGeo = new THREE.LatheGeometry(kurtaProfile, 26);
  kurtaGeo.translate(0, -0.26, 0);
  const torsoMesh = createMesh(kurtaGeo, kurtaMat, 0, 0.06, 0);
  torsoMesh.scale.set(1.12, 1, 0.74);
  spineGroup.add(torsoMesh);

  // Broad upper thoracic chest + sloped trapezius shoulders (replaces flat shelf look)
  const chestPad = createMesh(new THREE.SphereGeometry(0.275, 20, 14), kurtaMat, 0, 0.50, 0.015);
  chestPad.scale.set(1.24, 0.58, 0.76);
  const backShoulderPad = createMesh(new THREE.SphereGeometry(0.25, 16, 12), kurtaMat, 0, 0.54, -0.025);
  backShoulderPad.scale.set(1.28, 0.42, 0.64);
  const collar = createMesh(new THREE.CylinderGeometry(0.118, 0.132, 0.085, 20), kurtaTrimMat, 0, 0.69, 0.012);
  const collarRim = createMesh(new THREE.TorusGeometry(0.12, 0.014, 8, 20), zariGoldMat, 0, 0.73, 0.012);
  collarRim.rotation.x = Math.PI / 2;

  const placket = createMesh(new THREE.BoxGeometry(0.052, 0.30, 0.026), kurtaTrimMat, 0, 0.51, 0.21);
  placket.rotation.x = -0.06;
  spineGroup.add(chestPad, backShoulderPad, collar, collarRim, placket);

  for (let i = 0; i < 4; i++) {
    const btn = createMesh(new THREE.SphereGeometry(0.012, 8, 8), buttonMat, 0, 0.61 - i * 0.068, 0.222);
    spineGroup.add(btn);
  }

  // Maroon Kamarbandh waistband with gold trim (anchored to waist base)
  const belt = createMesh(new THREE.TorusGeometry(0.258, 0.028, 10, 26), shawlMat, 0, 0.02, 0);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.1, 0.76, 1);
  const beltKnot = createMesh(new THREE.BoxGeometry(0.095, 0.10, 0.052), zariGoldMat, -0.14, 0.0, 0.20);
  spineGroup.add(belt, beltKnot);

  // Sculpted curved Maroon Uparne / Gamcha Shawl draping seamlessly over right shoulder inside spineGroup
  const shawlCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.20, 0.01, 0.205),
    new THREE.Vector3(0.225, 0.42, 0.21),
    new THREE.Vector3(0.215, 0.675, 0.09),
    new THREE.Vector3(0.215, 0.68, -0.09),
    new THREE.Vector3(0.22, 0.38, -0.20),
    new THREE.Vector3(0.20, -0.02, -0.205),
  ]);
  const shawlTube = createMesh(new THREE.TubeGeometry(shawlCurve, 28, 0.062, 10, false), shawlMat);
  shawlTube.scale.set(1.42, 1, 0.54);
  const shawlTrimFront = createMesh(new THREE.BoxGeometry(0.14, 0.036, 0.065), zariGoldMat, 0.215, 0.0, 0.20);
  const shawlTrimBack = createMesh(new THREE.BoxGeometry(0.14, 0.036, 0.065), zariGoldMat, 0.21, -0.02, -0.20);
  spineGroup.add(shawlTube, shawlTrimFront, shawlTrimBack);

  // --- ARTICULATED ARMS (DELTOID -> BICEP -> ELBOW -> FOREARM -> WRIST -> HAND) ---
  const makeArm = (side: -1 | 1): { arm: THREE.Group; forearm: THREE.Group } => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.355, 0.585, 0.005);

    // Rounded deltoid shoulder cap seated cleanly into chest shoulder socket
    const shoulderCap = createMesh(new THREE.SphereGeometry(0.096, 14, 12), kurtaMat, 0, -0.01, 0);
    shoulderCap.scale.set(1.06, 1.04, 0.96);
    const upperSleeve = createMesh(new THREE.CylinderGeometry(0.088, 0.074, 0.32, 14), kurtaMat, 0, -0.17, 0);
    const elbowJoint = createMesh(new THREE.SphereGeometry(0.072, 12, 10), kurtaMat, 0, -0.33, 0);

    const forearm = new THREE.Group();
    forearm.position.set(0, -0.33, 0);

    const lowerSleeve = createMesh(new THREE.CylinderGeometry(0.072, 0.058, 0.27, 14), kurtaMat, 0, -0.13, 0);
    const cuff = createMesh(new THREE.CylinderGeometry(0.062, 0.062, 0.032, 14), kurtaTrimMat, 0, -0.26, 0);
    const wrist = createMesh(new THREE.CylinderGeometry(0.044, 0.04, 0.052, 10), skinMat, 0, -0.295, 0);
    const palm = createMesh(new THREE.BoxGeometry(0.056, 0.095, 0.082), skinMat, 0, -0.36, 0.012);
    const fingers = createMesh(new THREE.BoxGeometry(0.05, 0.062, 0.068), skinShadeMat, side * -0.006, -0.42, 0.02);
    fingers.rotation.z = side * -0.12;
    const thumb = createMesh(new THREE.CylinderGeometry(0.014, 0.016, 0.056, 8), skinMat, side * -0.024, -0.35, 0.052);
    thumb.rotation.x = 0.45;
    thumb.rotation.z = side * -0.22;

    forearm.add(lowerSleeve, cuff, wrist, palm, fingers, thumb);
    arm.add(shoulderCap, upperSleeve, elbowJoint, forearm);
    // Natural relaxed shoulder abduction outward (-Z for left/-1, +Z for right/+1) + anatomical carrying angle
    arm.rotation.z = side === -1 ? -0.135 : 0.135;
    arm.rotation.x = -0.05;
    forearm.rotation.x = -0.26;
    forearm.rotation.z = side === -1 ? 0.045 : -0.045;
    return { arm, forearm };
  };
  const leftArmRig = makeArm(-1);
  const rightArmRig = makeArm(1);
  spineGroup.add(leftArmRig.arm, rightArmRig.arm);

  // --- SCULPTED HEAD, NATURAL NECK & LAYERED MAHARASHTRIAN PAGDI (Refined 7.5-head ratio) ---
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.74, 0.02); // Slightly forward cervical posture

  const neck = createMesh(new THREE.CylinderGeometry(0.074, 0.095, 0.14, 14), skinMat, 0, 0.03, -0.008);
  neck.rotation.x = 0.08; // Natural forward neck posture
  const head = createMesh(new THREE.SphereGeometry(0.178, 28, 24), skinMat, 0, 0.22, 0.01);
  head.scale.set(0.9, 1.08, 0.96);

  // Jaw & chin taper
  const chin = createMesh(new THREE.SphereGeometry(0.088, 14, 12), skinMat, 0, 0.10, 0.082);
  chin.scale.set(1.02, 0.72, 0.92);

  // Ears
  for (const sx of [-1, 1]) {
    const ear = createMesh(new THREE.SphereGeometry(0.036, 10, 8), skinShadeMat, sx * 0.165, 0.21, 0.0);
    ear.scale.set(0.36, 1.15, 0.75);
    headGroup.add(ear);
  }

  // Nose bridge + tip
  const noseBridge = createMesh(new THREE.BoxGeometry(0.032, 0.074, 0.042), skinMat, 0, 0.22, 0.174);
  noseBridge.rotation.x = -0.2;
  const noseTip = createMesh(new THREE.SphereGeometry(0.022, 10, 10), skinShadeMat, 0, 0.184, 0.192);

  // Detailed eyes (sclera + iris + eyebrows)
  for (const sx of [-1, 1]) {
    const sclera = createMesh(new THREE.SphereGeometry(0.023, 12, 10), scleraMat, sx * 0.062, 0.25, 0.164);
    sclera.scale.set(1.15, 0.8, 0.55);
    const iris = createMesh(new THREE.SphereGeometry(0.013, 10, 8), hairMat, sx * 0.062, 0.25, 0.174);
    const brow = createMesh(new THREE.BoxGeometry(0.056, 0.013, 0.016), hairMat, sx * 0.064, 0.285, 0.172);
    brow.rotation.z = sx * -0.08;
    headGroup.add(sclera, iris, brow);
  }

  // Natural mouth & curled Maratha moustache
  const lips = createMesh(new THREE.BoxGeometry(0.062, 0.015, 0.02), skinShadeMat, 0, 0.132, 0.172);
  for (const sx of [-1, 1]) {
    const stacheHalf = createMesh(new THREE.BoxGeometry(0.068, 0.02, 0.026), hairMat, sx * 0.032, 0.156, 0.178);
    stacheHalf.rotation.z = sx * 0.14;
    const tipCurl = createMesh(new THREE.SphereGeometry(0.013, 8, 8), hairMat, sx * 0.072, 0.165, 0.173);
    headGroup.add(stacheHalf, tipCurl);
  }

  // Layered Maharashtrian Saffron Pagdi / Pheta Turban proportioned cleanly to refined head
  const turbanFold1 = createMesh(new THREE.TorusGeometry(0.172, 0.054, 14, 28), turbanMat, 0, 0.305, 0.0);
  turbanFold1.rotation.set(Math.PI / 2 - 0.18, 0.12, 0.12);
  const turbanFold2 = createMesh(new THREE.TorusGeometry(0.176, 0.051, 14, 28), turbanDarkMat, 0, 0.318, 0.0);
  turbanFold2.rotation.set(Math.PI / 2 - 0.14, -0.15, -0.14);
  const turbanBand = createMesh(new THREE.TorusGeometry(0.181, 0.032, 10, 26), zariGoldMat, 0, 0.292, 0.01);
  turbanBand.rotation.set(Math.PI / 2 - 0.12, 0, 0);
  const turbanCrown = createMesh(new THREE.SphereGeometry(0.18, 22, 16), turbanMat, 0, 0.352, -0.01);
  turbanCrown.scale.set(1.02, 0.68, 1.06);
  const turraFan = createMesh(new THREE.CylinderGeometry(0.048, 0.016, 0.13, 8), turbanMat, -0.145, 0.405, 0.04);
  turraFan.rotation.z = 0.55;
  const phetaTail = createMesh(new THREE.BoxGeometry(0.09, 0.25, 0.024), turbanDarkMat, 0.04, 0.19, -0.18);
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
  spineGroup.add(headGroup);

  if (seated) {
    // Limb forward swing toward +Z inside rotated bodyGroup uses negative X rotation; knees bend +X; elbows bend -X; spine forward uses +X
    hipsGroup.position.y = 0.94;
    spineGroup.rotation.x = 0.12;
    headGroup.rotation.x = -0.1;
    pleatMain.visible = false;
    pleatSubL.visible = false;
    pleatSubR.visible = false;
    pleatHem.visible = false;
    leftLegRig.leg.rotation.x = -Math.PI * 0.44;
    rightLegRig.leg.rotation.x = -Math.PI * 0.44;
    leftLegRig.shin.rotation.x = Math.PI * 0.46;
    rightLegRig.shin.rotation.x = Math.PI * 0.46;
    leftArmRig.arm.rotation.x = -Math.PI * 0.26;
    leftArmRig.arm.rotation.z = 0.03;
    leftArmRig.forearm.rotation.x = -Math.PI * 0.30;
    leftArmRig.forearm.rotation.z = 0;
    rightArmRig.arm.rotation.x = -Math.PI * 0.26;
    rightArmRig.arm.rotation.z = -0.03;
    rightArmRig.forearm.rotation.x = -Math.PI * 0.30;
    rightArmRig.forearm.rotation.z = 0;
  }

  return {
    group,
    bodyGroup,
    hipsGroup,
    spineGroup,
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
    leftFoot: leftLegRig.foot,
    rightFoot: rightLegRig.foot,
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

  // Carved pointed Mughal-Maratha arch frame on Dilli Darwaza portal (stays above y=4.6 clearance!)
  const portalArchL = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.28, 8, 18, Math.PI), brickMat);
  portalArchL.position.set(0, 3.65, 12.52);
  const portalCrown = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.35, 4), brassMat);
  portalCrown.rotation.y = Math.PI / 4;
  portalCrown.position.set(0, 6.4, 12.55);
  group.add(portalArchL, portalCrown);

  // Carved stone corbel brackets supporting Nagarkhana jharokha balcony
  for (const bx of [-2.1, -0.7, 0.7, 2.1]) {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.75, 0.95), woodMat);
    bracket.position.set(bx, 7.28, 12.1);
    group.add(bracket);
  }

  // Ornamental carved Nagarkhana jharokha balcony above Dilli Darwaza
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
    const archRim = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.08, 6, 12, Math.PI), brassMat);
    archRim.position.set(ax, 9.0, 12.79);
    group.add(win, archRim);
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

  // Historic 7-storey palace foundation plinth outlines flanking inner courtyard
  for (const [tx, tz, tw, td] of [
    [-6.6, -2.5, 4.4, 7.2],
    [6.6, -2.5, 4.4, 7.2],
  ]) {
    const plinthOutline = new THREE.Mesh(new THREE.BoxGeometry(tw, 0.24, td), brickMat);
    plinthOutline.position.set(tx, 0.22, tz);
    plinthOutline.receiveShadow = true;
    group.add(plinthOutline);
  }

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
  for (let p = 0; p < 16; p++) {
    const pa = (p / 16) * Math.PI * 2;
    const petal = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.46, 5), brassMat);
    petal.position.set(Math.cos(pa) * 0.95, 1.72, -0.5 + Math.sin(pa) * 0.95);
    petal.rotation.z = -Math.cos(pa) * 0.65;
    petal.rotation.x = Math.sin(pa) * 0.65;
    group.add(petal);
  }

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

  // Red ceremonial entrance carpet runner leading straight to Ganpati throne
  const carpet = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.04, 8.2),
    new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.92 })
  );
  carpet.position.set(0, 0.41, -1.6);
  group.add(carpet);

  // Carved golden pillars flanking North archway & interior mandap + ornate Torana arch
  for (const sx of [-2.15, 2.15]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 5.4, 12), goldMat);
    pillar.position.set(sx, 3.1, -5.8);
    pillar.castShadow = true;
    group.add(pillar);

    const innerPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 5.4, 12), stoneMat);
    innerPillar.position.set(sx * 1.45, 3.1, -0.8);
    group.add(innerPillar);
  }

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.15, 1.65), goldMat);
  lintel.position.set(0, 5.35, -5.5);
  const archTorana = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.2, 8, 22, Math.PI), goldMat);
  archTorana.position.set(0, 3.85, -6.3);
  const garland = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.2, 8, 20, Math.PI), marigoldMat);
  garland.position.set(0, 3.55, -6.42);
  group.add(lintel, archTorana, garland);

  for (const bx of [-0.7, 0.7]) {
    const bellChain = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6), goldMat);
    bellChain.position.set(bx, 4.4, -5.2);
    const bell = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.38, 12), goldMat);
    bell.position.set(bx, 3.9, -5.2);
    group.add(bellChain, bell);
  }

  // --- GARBHAGRIHA INNER SANCTUM: CARVED LOTUS THRONE, GOLDEN GANESHA MURTI & OIL LAMPS ---
  const altarBase = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.05, 2.1), stoneMat);
  altarBase.position.set(0, 0.92, 3.4);
  altarBase.receiveShadow = true;
  group.add(altarBase);

  const goldenMakhar = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.18, 10, 24, Math.PI), goldMat);
  goldenMakhar.position.set(0, 2.55, 4.1);
  group.add(goldenMakhar);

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
    const armBless = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.62, 8), goldMat);
    armBless.position.set(ex * 1.18, 1.16, -0.14);
    armBless.rotation.z = ex > 0 ? -0.42 : 0.42;
    idolGroup.add(ear, armBless);
  }
  const crown = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.72, 10), goldMat);
  crown.position.set(0, 2.48, 0.04);
  idolGroup.add(lotusSeat, legsDhoti, torso, head, trunk, crown);
  group.add(idolGroup);

  for (const lx of [-1.65, 1.65]) {
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.22, 1.25, 10), goldMat);
    stand.position.set(lx, 1.02, 2.55);
    const diyaBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.1, 0.12, 10), goldMat);
    diyaBowl.position.set(lx, 1.66, 2.55);
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), flameMat);
    flame.position.set(lx, 1.82, 2.55);
    group.add(stand, diyaBowl, flame);
  }

  // Layered Maratha-Nagara Shikhara spire with corner Urushringa mini-spires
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
  const kalash = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.95, 10), goldMat);
  kalash.position.set(0, 15.75, 0.6);
  group.add(dome, kalash);

  for (const [cx, cz] of [
    [-3.4, -3.4],
    [3.4, -3.4],
    [-3.4, 4.2],
    [3.4, 4.2],
    [0, -4.6],
  ]) {
    const ms = new THREE.Mesh(new THREE.ConeGeometry(0.85, 2.5, 6), goldMat);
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

  // Grand projecting Italianate center portico & two-tier veranda arches
  const midBelt = new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.36, 13.1), trimMat);
  midBelt.position.set(0, 3.8, -1);
  const portico = new THREE.Mesh(new THREE.BoxGeometry(6.8, 7.8, 2.4), creamMat);
  portico.position.set(0, 3.9, 6.2);
  portico.castShadow = true;
  group.add(midBelt, portico);

  for (let i = -3; i <= 3; i++) {
    const ax = i * 2.4;
    const voidLower = new THREE.Mesh(new THREE.BoxGeometry(1.45, 2.75, 0.35), archVoidMat);
    voidLower.position.set(ax, 1.45, 5.26);
    const archLower = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.12, 6, 12, Math.PI), trimMat);
    archLower.position.set(ax, 2.82, 5.32);
    const voidUpper = new THREE.Mesh(new THREE.BoxGeometry(1.35, 2.25, 0.35), archVoidMat);
    voidUpper.position.set(ax, 5.2, 5.26);
    const archUpper = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.11, 6, 12, Math.PI), trimMat);
    archUpper.position.set(ax, 6.32, 5.32);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 7.4, 8), creamMat);
    col.position.set(ax + 1.2, 3.7, 5.45);
    group.add(voidLower, archLower, voidUpper, archUpper, col);
  }

  // Corner palace chhatri finials + Signature central dome turret pavilion
  for (const [cx, cz] of [
    [-8.6, 4.6],
    [8.6, 4.6],
    [-8.6, -6.6],
    [8.6, -6.6],
  ]) {
    const chhatriDome = new THREE.Mesh(new THREE.SphereGeometry(1.05, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2), creamMat);
    chhatriDome.position.set(cx, 9.0, cz);
    group.add(chhatriDome);
  }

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

/** 4. Fergusson College Gate & Street-side Vada Pav Stall (Bombay-Gothic basalt replica) */
export function createFcCollegeGate(textures: ProceduralTextureSet): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.basaltMap,
    normalMap: textures.basaltNormal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.85,
  });
  const trimStoneMat = new THREE.MeshStandardMaterial({ color: 0xd9cbb4, roughness: 0.78 });
  const brickMat = new THREE.MeshStandardMaterial({
    color: 0x9b412c,
    map: textures.roofTileMap,
    normalMap: textures.roofTileNormal,
    roughness: 0.82,
  });
  const slateMat = new THREE.MeshStandardMaterial({ color: 0x3a4046, roughness: 0.72, metalness: 0.25 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.42, metalness: 0.78 });
  const glassGlowMat = new THREE.MeshStandardMaterial({
    color: 0x26323f,
    emissive: 0xffc66d,
    emissiveIntensity: 0.28,
    roughness: 0.25,
    metalness: 0.65,
  });
  const awningMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.84 });

  // Twin Bombay-Gothic basalt towers flanking Laxmi/FC entrance (open road between z=-6..6!)
  for (const sz of [-8.2, 8.2]) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(5.5, 9.2, 5.5), stoneMat);
    tower.position.set(0, 4.6, sz);
    tower.castShadow = true;
    tower.receiveShadow = true;
    group.add(tower);

    // Molded plinth & carved stringcourse cornices
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(5.95, 1.0, 5.95), trimStoneMat);
    plinth.position.set(0, 0.5, sz);
    const corniceMid = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.34, 5.9), trimStoneMat);
    corniceMid.position.set(0, 5.1, sz);
    const corniceTop = new THREE.Mesh(new THREE.BoxGeometry(6.15, 0.42, 6.15), trimStoneMat);
    corniceTop.position.set(0, 9.15, sz);
    group.add(plinth, corniceMid, corniceTop);

    // Gothic corner buttresses
    for (const bx of [-2.68, 2.68]) {
      for (const bz of [-2.68, 2.68]) {
        const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.55, 8.8, 0.55), trimStoneMat);
        buttress.position.set(bx, 4.4, sz + bz);
        group.add(buttress);
      }
    }

    // Tall Gothic pyramidal spire with brass finial
    const spire = new THREE.Mesh(new THREE.ConeGeometry(3.45, 4.4, 4), brickMat);
    spire.rotation.y = Math.PI / 4;
    spire.position.set(0, 11.4, sz);
    spire.castShadow = true;
    const finial = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.14, 1.2, 8),
      new THREE.MeshStandardMaterial({ color: 0xe6b43c, metalness: 0.85, roughness: 0.25 })
    );
    finial.position.set(0, 14.0, sz);
    group.add(spire, finial);

    // Gothic rose window medallion + pointed lancet slits on road-facing east wall
    const roseRing = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.14, 8, 20), trimStoneMat);
    roseRing.rotation.y = Math.PI / 2;
    roseRing.position.set(2.8, 7.1, sz);
    const roseGlass = new THREE.Mesh(new THREE.CircleGeometry(0.8, 16), glassGlowMat);
    roseGlass.rotation.y = Math.PI / 2;
    roseGlass.position.set(2.77, 7.1, sz);
    group.add(roseRing, roseGlass);

    for (const lz of [-1.25, 0, 1.25]) {
      const lancet = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.1, 0.52), glassGlowMat);
      lancet.position.set(2.76, 3.0, sz + lz);
      const lancetHood = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.58, 3), trimStoneMat);
      lancetHood.rotation.y = Math.PI / 2;
      lancetHood.position.set(2.8, 4.25, sz + lz);
      group.add(lancet, lancetHood);
    }

    // Adjacent red-brick & basalt heritage academic wing with pitched tiled roof & dormer gables
    const wingZ = sz + (sz < 0 ? -3 : 3);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(6.5, 6.2, 8.2), stoneMat);
    wing.position.set(-4.2, 3.1, wingZ);
    wing.castShadow = true;
    wing.receiveShadow = true;
    group.add(wing);

    const wingCornice = new THREE.Mesh(new THREE.BoxGeometry(6.85, 0.32, 8.5), trimStoneMat);
    wingCornice.position.set(-4.2, 6.15, wingZ);
    const wingRoof = new THREE.Mesh(new THREE.ConeGeometry(5.6, 2.2, 4), brickMat);
    wingRoof.rotation.y = Math.PI / 4;
    wingRoof.scale.set(0.86, 1, 1.08);
    wingRoof.position.set(-4.2, 7.35, wingZ);
    wingRoof.castShadow = true;
    group.add(wingCornice, wingRoof);

    // Arched heritage veranda bays along the wing facade
    for (const wz of [-2.2, 0, 2.2]) {
      const wPane = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.0, 1.0), glassGlowMat);
      wPane.position.set(-0.92, 3.4, wingZ + wz);
      const wFrame = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 1.2), trimStoneMat);
      wFrame.position.set(-0.9, 4.5, wingZ + wz);
      group.add(wPane, wFrame);
    }

    // Open decorative wrought-iron gate leaf tucked cleanly against inner tower face
    const gateLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.8, 2.0), ironMat);
    gateLeaf.position.set(1.2, 1.9, sz + (sz < 0 ? 3.05 : -3.05));
    group.add(gateLeaf);
  }

  // Overhead Gothic wrought-iron heritage arch + crest medallion connecting twin towers
  const archBeam = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.95, 12.2), ironMat);
  archBeam.position.set(1.2, 8.2, 0);
  const archCurve = new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.26, 8, 24, Math.PI), ironMat);
  archCurve.rotation.y = Math.PI / 2;
  archCurve.position.set(1.2, 7.6, 0);
  const archInner = new THREE.Mesh(new THREE.TorusGeometry(4.9, 0.14, 6, 22, Math.PI), ironMat);
  archInner.rotation.y = Math.PI / 2;
  archInner.position.set(1.2, 7.6, 0);
  const crestPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 1.05, 5.2),
    new THREE.MeshStandardMaterial({ color: 0x16382b, roughness: 0.42, metalness: 0.35 })
  );
  crestPlate.position.set(1.2, 8.95, 0);
  const crestTrim = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.12, 5.4),
    new THREE.MeshStandardMaterial({ color: 0xf4c44e, roughness: 0.3, metalness: 0.8 })
  );
  crestTrim.position.set(1.2, 9.48, 0);
  const crestTrimLow = crestTrim.clone();
  crestTrimLow.position.y = 8.42;
  group.add(archBeam, archCurve, archInner, crestPlate, crestTrim, crestTrimLow);

  // Cute FC Road Vada Pav & Cutting Chai stall near south tower
  const stall = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 2.2, 3.6),
    new THREE.MeshStandardMaterial({ color: 0xf4e4cb, roughness: 0.78 })
  );
  stall.position.set(5.2, 1.1, 9.5);
  stall.castShadow = true;
  const counter = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.95, 3.4), slateMat);
  counter.position.set(6.55, 0.52, 9.5);
  const stallSign = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.52, 3.4), awningMat);
  stallSign.position.set(6.5, 2.25, 9.5);
  const stallRoof = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, 4.3), awningMat);
  stallRoof.position.set(5.3, 2.55, 9.5);
  stallRoof.rotation.z = -0.15;
  group.add(stall, counter, stallSign, stallRoof);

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
  const winMat = new THREE.MeshStandardMaterial({
    color: 0x382d26,
    emissive: 0xffb357,
    emissiveIntensity: 1.45,
    roughness: 0.34,
  });
  const shutterMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.65, metalness: 0.35 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.78 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xf2e4cc, roughness: 0.72 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(block.w, block.h, block.d), wallMat);
  body.position.y = block.h / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const { archGeo, finialGeo, tankGeo } = getWadaSharedGeos();

  // Mid-level Maratha plaster belt molding + flared rooftop eave cornice
  const belt = new THREE.Mesh(new THREE.BoxGeometry(block.w + 0.26, 0.22, block.d + 0.26), trimMat);
  belt.position.y = block.h * 0.49;
  const eaveCornice = new THREE.Mesh(new THREE.BoxGeometry(block.w + 0.56, 0.26, block.d + 0.56), trimMat);
  eaveCornice.position.y = block.h - 0.06;
  const eaveStep = new THREE.Mesh(new THREE.BoxGeometry(block.w + 0.34, 0.16, block.d + 0.34), frameMat);
  eaveStep.position.y = block.h - 0.26;
  group.add(belt, eaveCornice, eaveStep);

  // Sloped hipped terracotta roof with ridge cap + lathe-turned finial spires
  const roofH = 1.78;
  const roofGeo = new THREE.ConeGeometry(Math.max(block.w, block.d) * 0.78, roofH, 4);
  roofGeo.rotateY(Math.PI / 4);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.scale.set(block.w / Math.max(block.w, block.d), 1, block.d / Math.max(block.w, block.d));
  roof.position.y = block.h + roofH * 0.48;
  roof.castShadow = true;
  group.add(roof);

  const ridge = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.9, block.w * 0.28), 0.22, Math.max(0.4, block.d * 0.18)), trimMat);
  ridge.position.y = block.h + roofH * 0.92;
  group.add(ridge);

  const finialMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.58, metalness: 0.18 });
  const finial = new THREE.Mesh(finialGeo, finialMat);
  finial.position.y = block.h + roofH * 0.98;
  group.add(finial);

  // Authentic rooftop ribbed Sintex overhead water tank on alternate Pune wadas
  const hashVal = Math.abs(Math.round(block.x * 3 + block.z * 7));
  if (hashVal % 2 === 0) {
    const tankMat = new THREE.MeshStandardMaterial({
      color: hashVal % 4 === 0 ? 0x1e293b : 0x0284c7,
      roughness: 0.52,
      metalness: 0.12,
    });
    const tank = new THREE.Mesh(tankGeo, tankMat);
    tank.scale.setScalar(0.88);
    tank.position.set(block.w * 0.24, block.h + 0.08, -block.d * 0.22);
    group.add(tank);
  }

  // Timber balcony rail + carved brackets on front face
  const balcony = new THREE.Mesh(new THREE.BoxGeometry(block.w * 0.78, 0.24, 0.72), trimMat);
  balcony.position.set(0, block.h * 0.51, block.d / 2 + 0.3);
  const balRail = new THREE.Mesh(new THREE.BoxGeometry(block.w * 0.78, 0.14, 0.1), trimMat);
  balRail.position.set(0, block.h * 0.51 + 0.72, block.d / 2 + 0.6);
  group.add(balcony, balRail);

  const numBrackets = Math.max(2, Math.floor(block.w / 3.4));
  for (let i = 0; i < numBrackets; i++) {
    const bx = -block.w * 0.34 + (numBrackets > 1 ? (i / (numBrackets - 1)) * block.w * 0.68 : 0);
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.52, 0.52), trimMat);
    bracket.position.set(bx, block.h * 0.47, block.d / 2 + 0.22);
    group.add(bracket);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.7, 0.1), trimMat);
    post.position.set(bx, block.h * 0.51 + 0.38, block.d / 2 + 0.6);
    group.add(post);
  }

  // Upper wooden shuttered windows with cream surrounds + angled chajja rain hoods
  const numWins = Math.max(2, Math.floor(block.w / 3.2));
  for (let i = 0; i < numWins; i++) {
    const wx = -block.w * 0.32 + (numWins > 1 ? (i / (numWins - 1)) * block.w * 0.64 : 0);
    const fFrame = new THREE.Mesh(new THREE.BoxGeometry(1.16, 1.56, 0.08), frameMat);
    fFrame.position.set(wx, block.h * 0.72, block.d / 2 + 0.02);
    const winFront = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 1.32), winMat);
    winFront.position.set(wx, block.h * 0.72, block.d / 2 + 0.07);
    const fChajja = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.1, 0.42), frameMat);
    fChajja.position.set(wx, block.h * 0.72 + 0.84, block.d / 2 + 0.2);
    fChajja.rotation.x = 0.26;
    group.add(fFrame, winFront, fChajja);

    const bFrame = new THREE.Mesh(new THREE.BoxGeometry(1.16, 1.56, 0.08), frameMat);
    bFrame.position.set(wx, block.h * 0.72, -block.d / 2 - 0.02);
    const winBack = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 1.32), winMat);
    winBack.rotation.y = Math.PI;
    winBack.position.set(wx, block.h * 0.72, -block.d / 2 - 0.07);
    group.add(bFrame, winBack);
  }

  // Ground-floor Pune shop shutters framed by beveled pointed Maratha archways!
  const shopCount = Math.max(1, Math.floor(block.w / 4.2));
  for (let i = 0; i < shopCount; i++) {
    const sx = -block.w * 0.28 + (shopCount > 1 ? (i / (shopCount - 1)) * block.w * 0.56 : 0);
    const archSurround = new THREE.Mesh(archGeo, frameMat);
    archSurround.position.set(sx, 0.45, block.d / 2 + 0.06);
    const door = new THREE.Mesh(
      new THREE.PlaneGeometry(1.85, 2.2),
      i === 0 ? winMat : shutterMat
    );
    door.position.set(sx, 1.48, block.d / 2 + 0.03);
    group.add(door, archSurround);
  }

  // Side windows so no Wada building ever looks like a blank wall
  const sideWins = Math.max(1, Math.floor(block.d / 3.8));
  for (let i = 0; i < sideWins; i++) {
    const wz = -block.d * 0.28 + (sideWins > 1 ? (i / (sideWins - 1)) * block.d * 0.56 : 0);
    const winRight = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.3), winMat);
    winRight.rotation.y = Math.PI / 2;
    winRight.position.set(block.w / 2 + 0.04, block.h * 0.72, wz);
    group.add(winRight);

    const winLeft = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.3), winMat);
    winLeft.rotation.y = -Math.PI / 2;
    winLeft.position.set(-block.w / 2 - 0.04, block.h * 0.72, wz);
    group.add(winLeft);
  }

  // Dark plinth foundation band grounding the building firmly
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(block.w + 0.2, 0.55, block.d + 0.2),
    new THREE.MeshStandardMaterial({ color: 0x5c4f44, roughness: 0.94 })
  );
  plinth.position.y = 0.27;
  group.add(plinth);

  // Ground floor market awning + fascia signboard
  if (block.hasAwning) {
    const awColor = block.awningColor ?? '#d97706';
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(block.w * 0.88, 0.14, 1.45),
      new THREE.MeshStandardMaterial({ color: awColor, roughness: 0.85 })
    );
    awning.position.set(0, 2.86, block.d / 2 + 0.68);
    awning.rotation.x = 0.28;
    const signboard = new THREE.Mesh(
      new THREE.BoxGeometry(block.w * 0.64, 0.48, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde68a, emissiveIntensity: 1.15, roughness: 0.48 })
    );
    signboard.position.set(0, 3.28, block.d / 2 + 0.12);
    group.add(awning, signboard);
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

  // Front arched portico windows & projecting center gable facing North (-Z toward Laxmi–Camp Rd)
  for (let i = -5; i <= 5; i++) {
    const wx = i * 3.3;
    const arch = new THREE.Mesh(new THREE.BoxGeometry(1.75, 3.6, 0.3), archMat);
    arch.position.set(wx, 2.0, -8.02);
    const archTop = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.14, 6, 12, Math.PI), rustMat);
    archTop.position.set(wx, 3.8, -8.04);
    const upperWin = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.8, 0.28), archMat);
    upperWin.position.set(wx, 6.1, -8.02);
    group.add(arch, archTop, upperWin);
  }

  // Indo-Saracenic Station Chhatri Clock Tower + Express Train on Platform!
  const tower = new THREE.Mesh(new THREE.BoxGeometry(7.2, 15.2, 6.8), creamMat);
  tower.position.set(0, 7.6, -2.4);
  tower.castShadow = true;
  group.add(tower);

  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 2.2, 8), creamMat);
  lantern.position.set(0, 16.0, -2.4);
  const towerRoof = new THREE.Mesh(new THREE.SphereGeometry(2.7, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), rustMat);
  towerRoof.position.set(0, 17.0, -2.4);
  group.add(lantern, towerRoof);

  // Glowing heritage clock faces on North & South sides
  for (const sz of [-5.88, 1.08]) {
    const dial = new THREE.Mesh(new THREE.CircleGeometry(1.5, 16), clockMat);
    dial.position.set(0, 11.8, sz);
    if (sz < 0) dial.rotation.y = Math.PI;
    group.add(dial);
  }

  // Parked Indian Railways Express Train (WAP Engine + Blue LHB Coaches) on Platform!
  const locoMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42 });
  const coachMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.46 });
  const stripeCoachMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });
  const loco = new THREE.Mesh(new THREE.BoxGeometry(10.5, 3.2, 2.6), locoMat);
  loco.position.set(-12, 2.4, 5.4);
  loco.castShadow = true;
  group.add(loco);
  for (const cx of [-0.5, 11.5]) {
    const coach = new THREE.Mesh(new THREE.BoxGeometry(11.2, 3.1, 2.6), coachMat);
    coach.position.set(cx, 2.35, 5.4);
    coach.castShadow = true;
    const bandC = new THREE.Mesh(new THREE.BoxGeometry(11.26, 0.42, 2.64), stripeCoachMat);
    bandC.position.set(cx, 2.5, 5.4);
    group.add(coach, bandC);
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

/** 10. Pune Modern IT Park & Skyscraper Curtain-Wall Tower */
export function createGlassTower(
  w: number,
  d: number,
  h: number,
  glassColor: string,
  accentColor: string
): THREE.Group {
  const group = new THREE.Group();
  const isMega = h >= 36;
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: glassColor,
    roughness: 0.12,
    metalness: 0.78,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.3,
    metalness: 0.62,
  });
  const podiumMat = new THREE.MeshStandardMaterial({
    color: 0x2f3742,
    roughness: 0.52,
    metalness: 0.38,
  });
  const lobbyGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff1cc,
    emissive: 0xffc86b,
    emissiveIntensity: 0.45,
    roughness: 0.25,
  });
  const officeStripMat = new THREE.MeshStandardMaterial({
    color: 0xe6f4ff,
    emissive: 0x93c5fd,
    emissiveIntensity: 0.22,
    roughness: 0.2,
  });

  // Double-height grand lobby podium anchoring skyscraper
  const podiumH = isMega ? 5.6 : 4.2;
  const podium = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, podiumH, d + 0.35), podiumMat);
  podium.position.y = podiumH * 0.5;
  podium.castShadow = true;
  podium.receiveShadow = true;
  group.add(podium);

  // Warm illuminated ground lobby glazing
  const lobbyBand = new THREE.Mesh(new THREE.BoxGeometry(w + 0.42, podiumH * 0.62, d + 0.42), lobbyGlowMat);
  lobbyBand.position.y = podiumH * 0.46;
  group.add(lobbyBand);

  // Glass canopy marquee on south-facing front entrance
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(w * 0.54, 0.22, 2.2), frameMat);
  canopy.position.set(0, podiumH * 0.78, d * 0.5 + 1.0);
  group.add(canopy);

  // Main shaft — split with architectural setback upper tier on mega skyscrapers
  const lowerH = isMega ? (h - podiumH) * 0.72 : h - podiumH;
  const lowerCore = new THREE.Mesh(new THREE.BoxGeometry(w, lowerH, d), glassMat);
  lowerCore.position.y = podiumH + lowerH * 0.5;
  lowerCore.castShadow = true;
  lowerCore.receiveShadow = true;
  group.add(lowerCore);

  // Horizontal aluminum floor spandrel bands + glowing interior office strips
  const bandStep = 3.8;
  const lowerBands = Math.max(3, Math.floor(lowerH / bandStep));
  for (let i = 1; i <= lowerBands; i++) {
    const y = podiumH + (i / (lowerBands + 0.15)) * lowerH;
    const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.34, d + 0.24), frameMat);
    band.position.y = y;
    group.add(band);
    if (i % 2 === 1 && y + 1.35 < podiumH + lowerH) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.85, d + 0.08), officeStripMat);
      strip.position.y = y + 1.25;
      group.add(strip);
    }
  }

  // Vertical curtain-wall mullions on all 4 facades
  const finCountX = Math.max(3, Math.floor(w / 4.2));
  for (let i = 0; i < finCountX; i++) {
    const fx = -w * 0.44 + (finCountX > 1 ? (i / (finCountX - 1)) * w * 0.88 : 0);
    for (const side of [-1, 1]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.24, lowerH, 0.28), frameMat);
      fin.position.set(fx, podiumH + lowerH * 0.5, side * (d * 0.5 + 0.08));
      group.add(fin);
    }
  }
  const finCountZ = Math.max(3, Math.floor(d / 4.2));
  for (let i = 0; i < finCountZ; i++) {
    const fz = -d * 0.44 + (finCountZ > 1 ? (i / (finCountZ - 1)) * d * 0.88 : 0);
    for (const side of [-1, 1]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.28, lowerH, 0.24), frameMat);
      fin.position.set(side * (w * 0.5 + 0.08), podiumH + lowerH * 0.5, fz);
      group.add(fin);
    }
  }

  if (isMega) {
    const upperW = w * 0.78;
    const upperD = d * 0.78;
    const upperH = h - podiumH - lowerH;
    const upperCore = new THREE.Mesh(new THREE.BoxGeometry(upperW, upperH, upperD), glassMat);
    upperCore.position.y = podiumH + lowerH + upperH * 0.5;
    upperCore.castShadow = true;
    group.add(upperCore);

    // Glass setback terrace railing collar
    const collar = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 0.9, d + 0.35), frameMat);
    collar.position.y = podiumH + lowerH + 0.4;
    group.add(collar);

    const upperBands = Math.max(2, Math.floor(upperH / 3.8));
    for (let i = 1; i <= upperBands; i++) {
      const y = podiumH + lowerH + (i / (upperBands + 0.2)) * upperH;
      const ub = new THREE.Mesh(new THREE.BoxGeometry(upperW + 0.22, 0.32, upperD + 0.22), frameMat);
      ub.position.y = y;
      group.add(ub);
    }

    // Rooftop crown parapet + illuminated skyline trim + helipad / communications spire
    const crown = new THREE.Mesh(new THREE.BoxGeometry(upperW * 0.72, 2.2, upperD * 0.72), frameMat);
    crown.position.y = h + 1.1;
    const skyGlow = new THREE.Mesh(
      new THREE.BoxGeometry(upperW + 0.3, 0.45, upperD + 0.3),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    skyGlow.position.y = h + 0.08;
    group.add(crown, skyGlow);

    // Communications spire + red aviation warning beacon
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, 9.5, 8), frameMat);
    spire.position.y = h + 6.9;
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    beacon.position.y = h + 11.75;
    group.add(spire, beacon);

    // Helipad ring painted on top of mechanical crown
    const heliPad = new THREE.Mesh(
      new THREE.RingGeometry(2.1, 2.45, 20),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
    );
    heliPad.rotation.x = -Math.PI / 2;
    heliPad.position.y = h + 2.24;
    group.add(heliPad);
  } else {
    // Mid-rise mechanical penthouse & roof trim
    const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 0.65, 1.8, d * 0.65), frameMat);
    crown.position.y = h + 0.9;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 4.2, 6), frameMat);
    mast.position.set(w * 0.2, h + 3.4, d * 0.15);
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    beacon.position.set(w * 0.2, h + 5.55, d * 0.15);
    group.add(crown, mast, beacon);
  }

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
  const trimWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf4e8d3, roughness: 0.72 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.woodMap, normalMap: textures.woodNormal, roughness: 0.72 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x8b3a24, map: textures.roofTileMap, normalMap: textures.roofTileNormal, roughness: 0.82 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe6b43c, roughness: 0.28, metalness: 0.85 });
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

  // Cusped Maratha arch rib & cream cornice on main entrance gate
  const gateArch = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.22, 8, 20, Math.PI), trimWhiteMat);
  gateArch.rotation.y = Math.PI / 2;
  gateArch.position.set(-8.02, 4.05, 0);
  const gateCornice = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.34, 14.3), trimWhiteMat);
  gateCornice.position.set(-7.2, 6.3, 0);
  group.add(gateArch, gateCornice);

  // Maratha kangura merlons atop front parapet
  for (let mz = -6.0; mz <= 6.0; mz += 2.0) {
    const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.8, 0.95), redBrickMat);
    merlon.position.set(-7.2, 7.15, mz);
    group.add(merlon);
  }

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
  // Twin golden kalash finials on ridge
  for (const kz of [-2.4, 2.4]) {
    const kalash = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.95, 8), goldMat);
    kalash.position.set(5.0, 10.1, kz);
    group.add(kalash);
  }
  group.add(frontN, frontS, archTop, wallN, wallS, hallE, hallRoof);

  // Carved timber balcony Jharokha, cusped arches & colonnade facing inner courtyard
  const balcony = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.35, 8.8), woodMat);
  balcony.position.set(1.5, 3.9, 0);
  const balRail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.9, 8.8), woodMat);
  balRail.position.set(0.84, 4.5, 0);
  group.add(balcony, balRail);
  for (const pz of [-3.2, 0, 3.2]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 3.6, 8), woodMat);
    post.position.set(1.7, 1.95, pz);
    group.add(post);
  }
  for (const az of [-1.6, 1.6]) {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.14, 6, 14, Math.PI), trimWhiteMat);
    arch.rotation.y = Math.PI / 2;
    arch.position.set(1.75, 2.7, az);
    group.add(arch);
  }

  // Saffron Maratha pennant flag at front corner
  const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.2, 6), woodMat);
  flagPole.position.set(-7.2, 8.4, 6.0);
  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(1.6, 0.9),
    new THREE.MeshStandardMaterial({ color: 0xf97316, side: THREE.DoubleSide })
  );
  flag.position.set(-6.4, 9.4, 6.0);
  group.add(flagPole, flag);

  return group;
}

/** 14. Vishrambaug Wada — Three-Storey Carved Teakwood Peshwa Wada with Meghadambari Balcony */
export function createVishrambaugWada(textures: ProceduralTextureSet): THREE.Group {
  // Centered at (21, 0, 58)
  const group = new THREE.Group();
  const plasterMat = new THREE.MeshStandardMaterial({ color: 0xe6d4b8, map: textures.sandstoneMap, normalMap: textures.sandstoneNormal, roughness: 0.76 });
  const teakMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.woodMap, normalMap: textures.woodNormal, roughness: 0.68 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x94422a, map: textures.roofTileMap, normalMap: textures.roofTileNormal, roughness: 0.82 });
  const lanternMat = new THREE.MeshBasicMaterial({ color: 0xffc857 });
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

  // Ornate protruding Meghadambari carved teakwood balcony overlooking West road!
  const meghadambari = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.0, 4.6), teakMat);
  meghadambari.position.set(-7.55, 6.4, 0);
  const meghaRoof = new THREE.Mesh(new THREE.ConeGeometry(3.4, 1.4, 4), roofMat);
  meghaRoof.rotation.y = Math.PI / 4;
  meghaRoof.scale.set(0.68, 1, 1.25);
  meghaRoof.position.set(-7.55, 8.0, 0);
  const meghaCornice = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.24, 4.9), teakMat);
  meghaCornice.position.set(-7.55, 7.38, 0);
  group.add(frontN, frontS, galleryTop, meghadambari, meghaRoof, meghaCornice);

  // Carved cypress timber brackets & hanging brass lamps flanking Meghadambari
  for (const bz of [-1.8, -0.6, 0.6, 1.8]) {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.72, 0.18), teakMat);
    bracket.position.set(-7.1, 5.15, bz);
    group.add(bracket);
  }
  for (const lz of [-2.0, 2.0]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), lanternMat);
    lamp.position.set(-8.15, 5.1, lz);
    group.add(lamp);
  }

  // Timber balcony stringcourse running across front wings
  for (const sz of [-4.1, 4.1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.22, 3.6), teakMat);
    rail.position.set(-7.1, 4.1, sz);
    group.add(rail);
  }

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

  // Oval lush cricket outfield + white boundary ring + 22-yard pitch + wooden stumps
  const field = new THREE.Mesh(new THREE.CylinderGeometry(20.5, 20.5, 0.14, 32), turfMat);
  field.scale.set(1.02, 1, 0.9);
  field.position.y = 0.07;
  field.receiveShadow = true;
  const boundaryRope = new THREE.Mesh(
    new THREE.TorusGeometry(19.2, 0.16, 6, 40),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 })
  );
  boundaryRope.rotation.x = Math.PI / 2;
  boundaryRope.scale.set(1.02, 0.9, 1);
  boundaryRope.position.y = 0.18;
  const pitch = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.16, 3.2), pitchMat);
  pitch.position.y = 0.09;
  const stumpMat = new THREE.MeshStandardMaterial({ color: 0xe6c88a, roughness: 0.65 });
  for (const px of [-4.4, 4.4]) {
    const crease = new THREE.Mesh(
      new THREE.PlaneGeometry(0.14, 3.0),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    crease.rotation.x = -Math.PI / 2;
    crease.position.set(px, 0.18, 0);
    group.add(crease);
    for (const sz of [-0.14, 0, 0.14]) {
      const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 6), stumpMat);
      stump.position.set(px, 0.52, sz);
      group.add(stump);
    }
  }
  const sightscreen = new THREE.Mesh(new THREE.BoxGeometry(3.0, 4.5, 8.0), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
  sightscreen.position.set(14.5, 2.25, 0);
  group.add(field, boundaryRope, pitch, sightscreen);

  // Tiered stadium stands + stepped seating rows matching colliders
  const seatMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.68 });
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
    const tier = new THREE.Mesh(new THREE.BoxGeometry(sw * 0.92, 1.4, sd * 0.85), seatMat);
    tier.position.set(sx, sh * 0.52, sz);
    group.add(base, canopy, tier);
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

  // Runway 09/27 centerline + threshold piano keys + edge beacons
  for (let i = -64; i <= 72; i += 10) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 0.65), stripeMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(i, 0.18, -16);
    group.add(dash);
  }
  const edgeLightMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.4 });
  for (let lx = -66; lx <= 74; lx += 14) {
    for (const lz of [-24.5, -7.5]) {
      const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.35, 8), edgeLightMat);
      beacon.position.set(lx, 0.32, lz);
      group.add(beacon);
    }
  }

  // Terminal Concourse + Elevated Glass Jet-Bridge
  const terminal = new THREE.Mesh(new THREE.BoxGeometry(48, 8.8, 14), terminalMat);
  terminal.position.set(-4, 4.4, 15);
  terminal.castShadow = true;
  const termGlass = new THREE.Mesh(new THREE.BoxGeometry(46, 5.2, 14.3), glassMat);
  termGlass.position.set(-4, 4.6, 15);
  const termRoof = new THREE.Mesh(new THREE.BoxGeometry(52, 0.9, 18), terminalMat);
  termRoof.position.set(-4, 9.2, 15);
  const jetBridge = new THREE.Mesh(new THREE.BoxGeometry(18, 2.2, 2.4), terminalMat);
  jetBridge.position.set(27, 4.2, 7.5);
  jetBridge.rotation.y = 0.25;
  group.add(terminal, termGlass, termRoof, jetBridge);

  // ATC Control Tower (world x: 145, z: -229 -> local x: -39, z: +13)
  const atcShaft = new THREE.Mesh(new THREE.BoxGeometry(5.6, 20, 5.6), terminalMat);
  atcShaft.position.set(-39, 10, 13);
  atcShaft.castShadow = true;
  const atcCab = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 3.2, 3.4, 8), glassMat);
  atcCab.position.set(-39, 21.4, 13);
  const atcDish = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.6, 0.8), saffronTailMat);
  atcDish.position.set(-39, 24.0, 13);
  group.add(atcShaft, atcCab, atcDish);

  // Detailed Twin-Engine Commercial Airliner (Swept Wings, Turbofans, Window Line, Landing Gear)
  const jet = new THREE.Group();
  jet.position.set(46, 2.2, 4);
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 24, 16), whitePlaneMat);
  fuselage.rotation.z = Math.PI / 2;
  fuselage.castShadow = true;
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.74, 16, 12), whitePlaneMat);
  nose.scale.set(2.1, 1, 1);
  nose.position.set(-12, 0, 0);
  const cockpitGlass = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.65, 2.0), glassMat);
  cockpitGlass.position.set(-12.8, 0.55, 0);
  const wings = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.32, 22), whitePlaneMat);
  wings.position.set(-1, -0.35, 0);
  wings.castShadow = true;
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.22, 8.2), whitePlaneMat);
  hStab.position.set(10.8, 0.4, 0);
  for (const ez of [-5.2, 5.2]) {
    const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.62, 2.8, 12), terminalMat);
    engine.rotation.z = Math.PI / 2;
    engine.position.set(-2.2, -1.0, ez);
    jet.add(engine);
  }
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(3.2, 4.4, 0.36), saffronTailMat);
  tailFin.position.set(10.5, 2.6, 0);
  jet.add(fuselage, nose, cockpitGlass, wings, hStab, tailFin);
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

// ============================================================================
// LUXURY SALOON, LUXURY SUV & INDIAN FARM TRACTOR
// ============================================================================

/** Helper for sculpted multi-spoke alloy car wheels with brake rotor & caliper */
function createLuxuryAlloyWheel(
  radius: number,
  width: number,
  rubberMat: THREE.Material,
  alloyMat: THREE.Material,
  caliperMat: THREE.Material
): THREE.Mesh {
  const wheelGeo = new THREE.CylinderGeometry(radius, radius, width, 24);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheel = new THREE.Mesh(wheelGeo, rubberMat);
  wheel.castShadow = true;

  const rimGeo = new THREE.CylinderGeometry(radius * 0.64, radius * 0.64, width + 0.018, 18);
  rimGeo.rotateZ(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, alloyMat);
  wheel.add(rim);

  const rotorGeo = new THREE.CylinderGeometry(radius * 0.46, radius * 0.46, width - 0.04, 14);
  rotorGeo.rotateZ(Math.PI / 2);
  wheel.add(new THREE.Mesh(rotorGeo, caliperMat));

  // Crossed alloy spokes for realistic spinning read
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.028, radius * 1.18, radius * 0.14),
      alloyMat
    );
    spoke.rotation.x = (i / 5) * Math.PI;
    wheel.add(spoke);
  }
  return wheel;
}

/** 9. Pune Executive Luxury Sedan (Pearl Obsidian Long-Wheelbase Saloon with Sunroof & Chrome Grille) */
export function createLuxurySedan(
  textures: ProceduralTextureSet,
  options?: { includeDriver?: boolean }
): PlayerVehicleRig {
  const group = new THREE.Group();
  const bodyTilt = new THREE.Group();
  group.add(bodyTilt);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: 0x162233,
    roughness: 0.12,
    metalness: 0.68,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.65,
  });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe8eef5, roughness: 0.12, metalness: 0.96, envMapIntensity: 1.7 });
  const darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.42, metalness: 0.55 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0xb08968, roughness: 0.68 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x16181a, roughness: 0.92 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.35, metalness: 0.7 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x7db9d8,
    roughness: 0.08,
    transparent: true,
    opacity: 0.46,
    clearcoat: 1.0,
    depthWrite: false,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe0f2fe,
    emissiveIntensity: 1.25,
    roughness: 0.12,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.8,
    roughness: 0.22,
  });
  const boostGlowMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 5.4),
    new THREE.MeshBasicMaterial({ map: textures.contactShadow, transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  // Sculpted extruded luxury saloon side profile (4.7m length, fastback C-pillar, long hood)
  const profile = new THREE.Shape();
  profile.moveTo(-2.36, 0.26);
  profile.lineTo(2.36, 0.26);
  profile.lineTo(2.38, 0.72);
  profile.lineTo(1.75, 0.84);
  profile.lineTo(1.08, 1.38);
  profile.lineTo(-0.48, 1.42);
  profile.lineTo(-1.12, 0.92);
  profile.lineTo(-2.22, 0.82);
  profile.lineTo(-2.36, 0.56);
  profile.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(profile, {
    depth: 1.76,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.08,
    bevelSegments: 3,
  });
  bodyGeo.rotateY(Math.PI / 2); // +X profile length -> -Z forward (Wait: +PI/2 maps +X to -Z)
  bodyGeo.translate(-0.88, 0, 0);
  const hull = new THREE.Mesh(bodyGeo, paintMat);
  hull.castShadow = true;
  hull.receiveShadow = true;
  bodyTilt.add(hull);

  // Lower rocker skirts & chrome waist belt molding
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.12, 4.68), darkTrimMat);
  skirt.position.set(0, 0.26, 0);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.04, 4.45), chromeMat);
  belt.position.set(0, 0.84, 0);
  // Panoramic dark glass sunroof + flush windshields
  const sunroof = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.04, 1.3), darkTrimMat);
  sunroof.position.set(0, 1.46, 0.24);
  const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 0.78), glassMat);
  frontGlass.position.set(0, 1.14, -0.84);
  frontGlass.rotation.x = -0.78;
  frontGlass.rotation.y = Math.PI;
  const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 0.74), glassMat);
  rearGlass.position.set(0, 1.14, 1.42);
  rearGlass.rotation.x = -0.82;
  bodyTilt.add(skirt, belt, sunroof, frontGlass, rearGlass);

  // Beige leather seats + dashboard visible through panoramic glass
  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.56, 0.22), leatherMat);
  seatBack.position.set(0, 0.92, 0.45);
  bodyTilt.add(seatBack);

  // Vertical-slat chrome luxury grille + dual LED projector headlamps
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.38, 0.08), chromeMat);
  grille.position.set(0, 0.58, -2.42);
  const grilleCore = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.32, 0.1), darkTrimMat);
  grilleCore.position.set(0, 0.58, -2.42);
  bodyTilt.add(grille, grilleCore);
  for (let gx = -0.32; gx <= 0.32; gx += 0.16) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.32, 0.11), chromeMat);
    slat.position.set(gx, 0.58, -2.43);
    bodyTilt.add(slat);
  }
  const hoodMascot = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.05, 0.11, 8), chromeMat);
  hoodMascot.position.set(0, 0.88, -2.26);
  bodyTilt.add(hoodMascot);

  for (const sx of [-0.68, 0.68]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.13, 0.08), headlightMat);
    hl.position.set(sx, 0.66, -2.41);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.14), paintMat);
    mirror.position.set(sx * 1.46, 0.96, -0.58);
    const ex = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.12), chromeMat);
    ex.position.set(sx * 0.78, 0.28, 2.41);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.85, 8), boostGlowMat);
    fl.rotation.x = Math.PI / 2;
    fl.position.set(sx * 0.78, 0.28, 2.9);
    bodyTilt.add(hl, mirror, ex, fl);
  }

  // Full-width crystal LED tail light bar
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.11, 0.06), tailLightMat);
  tailBar.position.set(0, 0.74, 2.42);
  bodyTilt.add(tailBar);

  let driverRig: PlayerCharacterRig | undefined;
  if (options?.includeDriver) {
    driverRig = createPlayerCharacter({ height: 1.28, seated: true });
    driverRig.group.position.set(0.32, 0.14, 0.12);
    bodyTilt.add(driverRig.group);
  }

  const wheels: THREE.Mesh[] = [];
  const frontFork = new THREE.Group();
  frontFork.position.set(0, 0.36, -1.48);
  for (const sx of [-0.92, 0.92]) {
    const fw = createLuxuryAlloyWheel(0.36, 0.24, rubberMat, chromeMat, caliperMat);
    fw.position.set(sx, 0, 0);
    wheels.push(fw);
    frontFork.add(fw);
  }
  group.add(frontFork);

  for (const sx of [-0.92, 0.92]) {
    const rw = createLuxuryAlloyWheel(0.36, 0.24, rubberMat, chromeMat, caliperMat);
    rw.position.set(sx, 0.36, 1.48);
    wheels.push(rw);
    group.add(rw);
  }

  return { group, bodyTilt, frontFork, wheels, driverRig, headlightMat, tailLightMat, boostGlowMat };
}

/** 10. Sahyadri Executive Luxury SUV (Champagne-Pearl 4x4 with Roof Rails & Wide Fenders) */
export function createLuxurySuv(
  textures: ProceduralTextureSet,
  options?: { includeDriver?: boolean }
): PlayerVehicleRig {
  const group = new THREE.Group();
  const bodyTilt = new THREE.Group();
  group.add(bodyTilt);

  const champagneMat = new THREE.MeshPhysicalMaterial({
    color: 0xd8c8ae,
    roughness: 0.14,
    metalness: 0.52,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.6,
  });
  const blackRoofMat = new THREE.MeshStandardMaterial({ color: 0x16191e, roughness: 0.28, metalness: 0.65 });
  const claddingMat = new THREE.MeshStandardMaterial({ color: 0x1f242b, roughness: 0.72 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.14, metalness: 0.95, envMapIntensity: 1.65 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x181a1c, roughness: 0.92 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35, metalness: 0.65 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x6ea8c7,
    roughness: 0.1,
    transparent: true,
    opacity: 0.48,
    clearcoat: 1.0,
    depthWrite: false,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe0f2fe,
    emissiveIntensity: 1.25,
    roughness: 0.12,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.8,
    roughness: 0.22,
  });
  const boostGlowMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.0, 5.5),
    new THREE.MeshBasicMaterial({ map: textures.contactShadow, transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  // Muscular extruded SUV body shell
  const suvShape = new THREE.Shape();
  suvShape.moveTo(-2.36, 0.36);
  suvShape.lineTo(2.36, 0.36);
  suvShape.lineTo(2.36, 1.02);
  suvShape.lineTo(1.94, 1.72);
  suvShape.lineTo(-0.46, 1.74);
  suvShape.lineTo(-1.12, 1.16);
  suvShape.lineTo(-2.30, 1.04);
  suvShape.lineTo(-2.38, 0.54);
  suvShape.closePath();

  const suvGeo = new THREE.ExtrudeGeometry(suvShape, {
    depth: 1.88,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  suvGeo.rotateY(-Math.PI / 2);
  suvGeo.translate(0.94, 0, 0);
  const hull = new THREE.Mesh(suvGeo, champagneMat);
  hull.castShadow = true;
  hull.receiveShadow = true;
  bodyTilt.add(hull);

  // Contrast black floating roof, satin chrome roof rails & rugged wheel arch cladding
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.12, 2.52), blackRoofMat);
  roof.position.set(0, 1.78, 0.72);
  bodyTilt.add(roof);
  for (const rx of [-0.78, 0.78]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 2.25), chromeMat);
    rail.position.set(rx, 1.88, 0.72);
    const stepBoard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 2.15), claddingMat);
    stepBoard.position.set(rx * 1.32, 0.34, 0.0);
    bodyTilt.add(rail, stepBoard);
  }

  // Wraparound SUV glazing
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.66, 0.76), glassMat);
  windshield.position.set(0, 1.44, -0.78);
  windshield.rotation.x = -0.62;
  windshield.rotation.y = Math.PI;
  const sideGlassL = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 0.56), glassMat);
  sideGlassL.position.set(-1.02, 1.42, 0.65);
  sideGlassL.rotation.y = -Math.PI / 2;
  const sideGlassR = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 0.56), glassMat);
  sideGlassR.position.set(1.02, 1.42, 0.65);
  sideGlassR.rotation.y = Math.PI / 2;
  const rearGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(1.64, 0.58),
    new THREE.MeshPhysicalMaterial({ color: 0x16222c, roughness: 0.12, metalness: 0.65, clearcoat: 1.0 })
  );
  rearGlass.position.set(0, 1.40, 2.24);
  rearGlass.rotation.x = -0.54;
  const rearSpoiler = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.1, 0.28), blackRoofMat);
  rearSpoiler.position.set(0, 1.80, 2.02);
  const rearWiper = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.04), blackRoofMat);
  rearWiper.position.set(0.16, 1.24, 2.34);
  rearWiper.rotation.z = 0.2;
  const rearTrim = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 0.06), chromeMat);
  rearTrim.position.set(0, 1.01, 2.45);
  const rearPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.16),
    new THREE.MeshStandardMaterial({ color: 0xfef9c3, roughness: 0.5 })
  );
  rearPlate.position.set(0, 0.82, 2.46);
  const rearSkid = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.16, 0.12), chromeMat);
  rearSkid.position.set(0, 0.42, 2.43);
  bodyTilt.add(
    windshield,
    sideGlassL,
    sideGlassR,
    rearGlass,
    rearSpoiler,
    rearWiper,
    rearTrim,
    rearPlate,
    rearSkid
  );

  // Bold 7-slot chrome SUV grille & bash skid plate
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.44, 0.09), chromeMat);
  grille.position.set(0, 0.82, -2.42);
  const skid = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.18, 0.24), chromeMat);
  skid.position.set(0, 0.36, -2.35);
  bodyTilt.add(grille, skid);
  for (let gx = -0.4; gx <= 0.4; gx += 0.2) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.12), blackRoofMat);
    slot.position.set(gx, 0.82, -2.43);
    bodyTilt.add(slot);
  }

  for (const sx of [-0.74, 0.74]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.08), headlightMat);
    hl.position.set(sx, 0.86, -2.41);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.08), tailLightMat);
    tl.position.set(sx, 0.94, 2.41);
    const ex = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.14), chromeMat);
    ex.position.set(sx * 0.78, 0.34, 2.42);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.9, 8), boostGlowMat);
    fl.rotation.x = Math.PI / 2;
    fl.position.set(sx * 0.78, 0.34, 2.94);
    bodyTilt.add(hl, tl, ex, fl);
  }

  let driverRig: PlayerCharacterRig | undefined;
  if (options?.includeDriver) {
    driverRig = createPlayerCharacter({ height: 1.36, seated: true });
    driverRig.group.position.set(0.35, 0.36, 0.06);
    bodyTilt.add(driverRig.group);
  }

  const wheels: THREE.Mesh[] = [];
  const frontFork = new THREE.Group();
  frontFork.position.set(0, 0.42, -1.52);
  for (const sx of [-0.96, 0.96]) {
    const fw = createLuxuryAlloyWheel(0.42, 0.28, rubberMat, chromeMat, caliperMat);
    fw.position.set(sx, 0, 0);
    wheels.push(fw);
    frontFork.add(fw);
  }
  group.add(frontFork);

  for (const sx of [-0.96, 0.96]) {
    const rw = createLuxuryAlloyWheel(0.42, 0.28, rubberMat, chromeMat, caliperMat);
    rw.position.set(sx, 0.42, 1.52);
    wheels.push(rw);
    group.add(rw);
  }

  return { group, bodyTilt, frontFork, wheels, driverRig, headlightMat, tailLightMat, boostGlowMat };
}

/** 11. Deccan Swaraj Indian Agricultural Tractor (Deep-Lugged Huge Rear Wheels & Vertical Exhaust) */
export function createTractor(
  textures: ProceduralTextureSet,
  options?: { includeDriver?: boolean }
): PlayerVehicleRig {
  const group = new THREE.Group();
  const bodyTilt = new THREE.Group();
  group.add(bodyTilt);

  const redHoodMat = new THREE.MeshPhysicalMaterial({
    color: 0xdc2626,
    roughness: 0.24,
    metalness: 0.32,
    clearcoat: 0.75,
  });
  const castIronMat = new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.65, metalness: 0.7 });
  const creamRimMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.42, metalness: 0.25 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.16, metalness: 0.92, envMapIntensity: 1.5 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: 0.94 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x4b2e1b, roughness: 0.85 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    emissive: 0xfef08a,
    emissiveIntensity: 1.15,
    roughness: 0.15,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.7,
    roughness: 0.28,
  });
  const boostGlowMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 4.1),
    new THREE.MeshBasicMaterial({ map: textures.contactShadow, transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  // Heavy cast-iron backbone transmission & front axle bolster
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 2.75), castIronMat);
  chassis.position.set(0, 0.68, 0.08);
  chassis.castShadow = true;
  const frontAxleBeam = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.14, 0.22), castIronMat);
  frontAxleBeam.position.set(0, 0.38, -1.16);
  const footRestL = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.82), castIronMat);
  footRestL.position.set(-0.46, 0.64, 0.45);
  const footRestR = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.82), castIronMat);
  footRestR.position.set(0.46, 0.64, 0.45);
  bodyTilt.add(chassis, frontAxleBeam, footRestL, footRestR);

  // Classic curved crimson tractor engine bonnet + cream side emblem strip + front grille
  const bonnet = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.68, 1.56), redHoodMat);
  bonnet.position.set(0, 1.24, -0.58);
  bonnet.castShadow = true;
  const bonnetTop = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.56, 12), redHoodMat);
  bonnetTop.rotation.x = Math.PI / 2;
  bonnetTop.scale.set(1.0, 1.0, 0.32);
  bonnetTop.position.set(0, 1.58, -0.58);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.12, 1.48), creamRimMat);
  stripe.position.set(0, 1.28, -0.58);
  const frontMesh = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 0.08), castIronMat);
  frontMesh.position.set(0, 1.2, -1.36);
  const bullBar = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.36, 0.12), castIronMat);
  bullBar.position.set(0, 0.68, -1.44);
  bodyTilt.add(bonnet, bonnetTop, stripe, frontMesh, bullBar);

  // Tall vertical chrome diesel exhaust stack + rain flapper & canister
  const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.56, 10), castIronMat);
  muffler.position.set(0.28, 1.84, -0.78);
  const stackPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.62, 10), chromeMat);
  stackPipe.position.set(0.28, 2.34, -0.78);
  const airFilter = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.36, 10), castIronMat);
  airFilter.position.set(-0.28, 1.72, -0.92);
  bodyTilt.add(muffler, stackPipe, airFilter);

  // Twin side round lamps + curved rear mudguard fenders + tail lamps + ROPS rollbar
  for (const sx of [-0.52, 0.52]) {
    const lampPod = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.16, 12), castIronMat);
    lampPod.rotation.x = Math.PI / 2;
    lampPod.position.set(sx, 1.18, -1.24);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.095, 12), headlightMat);
    lens.rotation.y = Math.PI;
    lens.position.set(sx, 1.18, -1.33);

    const fender = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 1.24), redHoodMat);
    fender.position.set(sx * 1.44, 1.44, 0.92);
    fender.castShadow = true;
    const fenderRear = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.12), redHoodMat);
    fenderRear.position.set(sx * 1.44, 1.18, 1.48);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.06), tailLightMat);
    tl.position.set(sx * 1.44, 1.26, 1.56);
    bodyTilt.add(lampPod, lens, fender, fenderRear, tl);
  }

  // Dashboard console + angled large tractor steering wheel + driver spring seat + rear hitch bar
  const dash = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.28), castIronMat);
  dash.position.set(0, 1.32, 0.22);
  const steerCol = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.52, 8), castIronMat);
  steerCol.position.set(0, 1.56, 0.36);
  steerCol.rotation.x = -0.58;
  const steerRim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.028, 8, 18), castIronMat);
  steerRim.position.set(0, 1.76, 0.48);
  steerRim.rotation.x = Math.PI / 2 - 0.58;
  const seatPan = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.12, 0.48), leatherMat);
  seatPan.position.set(0, 1.32, 0.98);
  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.42, 0.1), leatherMat);
  seatBack.position.set(0, 1.52, 1.2);
  const hitch = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.42), castIronMat);
  hitch.position.set(0, 0.52, 1.52);
  const boostFlame = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.7, 8), boostGlowMat);
  boostFlame.position.set(0.28, 2.86, -0.78);
  bodyTilt.add(dash, steerCol, steerRim, seatPan, seatBack, hitch, boostFlame);

  let driverRig: PlayerCharacterRig | undefined;
  if (options?.includeDriver) {
    driverRig = createPlayerCharacter({ height: 1.56, seated: true });
    driverRig.group.position.set(0, 0.74, 0.92);
    bodyTilt.add(driverRig.group);
  }

  // Front steering tires + massive lugged rear agricultural tires!
  const wheels: THREE.Mesh[] = [];
  const frontTireGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.2, 18);
  frontTireGeo.rotateZ(Math.PI / 2);
  const frontRimGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.22, 12);
  frontRimGeo.rotateZ(Math.PI / 2);

  const frontFork = new THREE.Group();
  frontFork.position.set(0, 0.34, -1.16);
  for (const sx of [-0.74, 0.74]) {
    const fw = new THREE.Mesh(frontTireGeo, rubberMat);
    fw.castShadow = true;
    fw.add(new THREE.Mesh(frontRimGeo, creamRimMat));
    fw.position.set(sx, 0, 0);
    wheels.push(fw);
    frontFork.add(fw);
  }
  group.add(frontFork);

  const rearTireGeo = new THREE.CylinderGeometry(0.68, 0.68, 0.4, 24);
  rearTireGeo.rotateZ(Math.PI / 2);
  const rearRimGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.42, 16);
  rearRimGeo.rotateZ(Math.PI / 2);
  const lugGeo = new THREE.BoxGeometry(0.36, 0.09, 0.14);

  for (const sx of [-0.76, 0.76]) {
    const rw = new THREE.Mesh(rearTireGeo, rubberMat);
    rw.castShadow = true;
    rw.add(new THREE.Mesh(rearRimGeo, creamRimMat));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const lug = new THREE.Mesh(lugGeo, rubberMat);
      lug.position.set(0, Math.cos(a) * 0.69, Math.sin(a) * 0.69);
      lug.rotation.x = a;
      rw.add(lug);
    }
    rw.position.set(sx, 0.68, 0.94);
    wheels.push(rw);
    group.add(rw);
  }

  return { group, bodyTilt, frontFork, wheels, driverRig, headlightMat, tailLightMat, boostGlowMat };
}



