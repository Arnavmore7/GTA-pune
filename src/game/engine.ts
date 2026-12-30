import * as THREE from 'three';
import { PuneAudio } from './audio';
import { GpuParticleSystem } from './gpuParticles';
import { isNativeMobileApp, triggerHaptic } from './nativeMobile';
import { CinematicPostPipeline } from './postfx';
import {
  createAgaKhanPalace,
  createAirportCart,
  createAutoRickshaw,
  createBeacon,
  createBigFactory,
  createBigGarden,
  createChaiPickup,
  createCricketMaidan,
  createDagdushethTemple,
  createDrivablePmpmlBus,
  createFcCollegeGate,
  createGlassTower,
  createGroceryStore,
  createHeritageSchool,
  createKatrajLake,
  createLalMahal,
  createLuxurySedan,
  createLuxurySuv,
  createMainBusStand,
  createOshoPavilion,
  createParvatiTemple,
  createPataleshwarCave,
  createPickupTempo,
  createPlayerCharacter,
  createPmpmlBus,
  createPuneAirport,
  createPuneTaxi,
  createRailwayStation,
  createRoyalEnfieldMotorcycle,
  createSarasbaugIslandTemple,
  createScooter,
  createShaniwarWada,
  createSinhagadFort,
  createSportsCar,
  createSuperMarket,
  createSwargateDepot,
  createTractor,
  createVishrambaugWada,
  createWadaHouse,
  createZooPark,
  enforceVehiclePbrStandards,
  type PlayerCharacterRig,
  type PlayerVehicleRig,
} from './models';
import {
  createBasaltBollardGeometry,
  createBasaltRockGeometry,
  createChaiKettleGeometry,
  createCurvedShelterRoofGeometry,
  createFlaredTreeTrunkGeometry,
  createHeritageLampHoodGeometry,
  createHeritageLampPostGeometry,
  createOrganicCanopyGeometry,
  createPlanterUrnGeometry,
  createTreeBranchGeometry,
} from './proceduralGeometry';
import {
  VEHICLE_SPECS,
  createInitialVehicle,
  createInitialWalker,
  getInteriorCeilingHeight,
  groundHeightAt,
  normalizeAngle,
  sampleTrafficLoop,
  stepVehicle,
  stepWalker,
  type VehicleInput,
  type VehicleState,
  type WalkerState,
} from './physics';
import {
  claimLandmarkStamp,
  completeActiveMission,
  createRunState,
  cycleCameraMode,
  cycleTimeOfDay,
  pushToast,
  startExpressMission,
  tickRunTimers,
  type CameraMode,
  type GamePhase,
  type GameSnapshot,
  type RunState,
  type TimeOfDay,
} from './state';
import { createMorningSkyHDRI, createProceduralTextures, type ProceduralTextureSet } from './textures';
import {
  BRIDGES,
  CHAI_SPOTS,
  CITY_TREES,
  IT_TOWERS,
  LAMP_POLES,
  LANDMARKS,
  PARKED_VEHICLES,
  PARVATI_HILL,
  PICKUP_SPOTS,
  RIVER_CENTER_X,
  RIVER_HALF_WIDTH,
  RIVER_WALLS,
  ROADS,
  SARASBAUG,
  SINHAGAD_HILL,
  SPAWN_POINT,
  TRAFFIC_LANES,
  WADA_BLOCKS,
  WORLD_RADIUS,
  WORLD_TERRAIN_RADIUS,
  type VehicleKind,
} from './worldData';

const BEST_SCORE_KEY = 'pune-drift-best-score';

// Module-level reusable math helpers (zero allocations inside render loop)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();
const _color = new THREE.Color();

function getVisualRoadSurfaceY(x: number, z: number): number {
  let y = 0;
  for (const r of ROADS) {
    if (r.isBridge) continue;
    const dx = r.x2 - r.x1;
    const dz = r.z2 - r.z1;
    const isHorizontal = Math.abs(dx) > Math.abs(dz);
    const halfW = r.width * 0.5;
    if (isHorizontal) {
      const minX = Math.min(r.x1, r.x2) - 1;
      const maxX = Math.max(r.x1, r.x2) + 1;
      if (x >= minX && x <= maxX && Math.abs(z - r.z1) <= halfW) {
        y = Math.max(y, 0.08);
      }
    } else {
      const minZ = Math.min(r.z1, r.z2) - 1;
      const maxZ = Math.max(r.z1, r.z2) + 1;
      if (z >= minZ && z <= maxZ && Math.abs(x - r.x1) <= halfW) {
        y = Math.max(y, 0.06);
      }
    }
  }
  return y;
}

interface ParticleSlot {
  active: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  gravity: number;
  color: number;
}

interface TrafficAgent {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  laneIndex: number;
  distance: number;
  speed: number;
  kind: 'auto' | 'bus' | 'scooter' | 'taxi';
  x: number;
  z: number;
  hornYieldTimer: number;
}

interface DrivableVehicleEntry {
  kind: VehicleKind;
  label: string;
  rig: PlayerVehicleRig;
  state: VehicleState;
}

interface ChaiEntity {
  id: string;
  mesh: THREE.Group;
  x: number;
  z: number;
  baseY: number;
  respawnTimer: number;
}

interface LandmarkBeacon {
  id: string;
  group: THREE.Group;
  ring: THREE.Mesh;
  column: THREE.Mesh;
}

const TIME_PRESETS: Record<
  TimeOfDay,
  {
    skyTop: string;
    skyHorizon: string;
    fog: string;
    fogNear: number;
    fogFar: number;
    sunColor: string;
    sunInt: number;
    sunPos: [number, number, number];
    hemiSky: string;
    hemiGround: string;
    hemiInt: number;
    exposure: number;
    lampsOn: boolean;
  }
> = {
  morning: {
    skyTop: '#4b89cf',
    skyHorizon: '#f4cfa4',
    fog: '#dfccb2',
    fogNear: 175,
    fogFar: 550,
    sunColor: '#ffbc6b',
    sunInt: 2.75,
    sunPos: [165, 38, 88],
    hemiSky: '#9ec8f5',
    hemiGround: '#756248',
    hemiInt: 1.0,
    exposure: 1.02,
    lampsOn: false,
  },
  golden: {
    skyTop: '#4c7fb8',
    skyHorizon: '#f5cfa0',
    fog: '#dfbe95',
    fogNear: 180,
    fogFar: 540,
    sunColor: '#ffd494',
    sunInt: 2.55,
    sunPos: [-130, 110, 120],
    hemiSky: '#a8cbe8',
    hemiGround: '#6e573e',
    hemiInt: 0.9,
    exposure: 1.03,
    lampsOn: false,
  },
  twilight: {
    skyTop: '#1f294d',
    skyHorizon: '#b56e57',
    fog: '#473d52',
    fogNear: 145,
    fogFar: 460,
    sunColor: '#ff9d6e',
    sunInt: 1.15,
    sunPos: [-150, 48, 86],
    hemiSky: '#4e6396',
    hemiGround: '#2f2428',
    hemiInt: 0.85,
    exposure: 1.15,
    lampsOn: true,
  },
};

function loadBestScore(): number {
  try {
    const raw = window.localStorage.getItem(BEST_SCORE_KEY);
    return raw ? Math.max(0, parseInt(raw, 10) || 0) : 0;
  } catch {
    return 0;
  }
}

function saveBestScore(val: number): void {
  try {
    window.localStorage.setItem(BEST_SCORE_KEY, String(Math.round(val)));
  } catch {
    // ignore storage errors
  }
}

export class PuneGameEngine {
  private container: HTMLElement;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private onSnapshot: (snap: GameSnapshot) => void;

  private renderer: THREE.WebGLRenderer;
  private postPipeline: CinematicPostPipeline | null = null;
  private gpuParticles: GpuParticleSystem | null = null;
  private roadMeshes: THREE.Object3D[] = [];
  private roadReflectionUniforms: {
    tReflection: { value: THREE.Texture | null };
    uMirrorMatrix: { value: THREE.Matrix4 };
    uRefStrength: { value: number };
  } = {
    tReflection: { value: null },
    uMirrorMatrix: { value: new THREE.Matrix4() },
    uRefStrength: { value: 0.0 },
  };
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  private isSoftwareGl: boolean;
  private isLowMemoryMobile: boolean;
  private isLowTierGpu: boolean;
  private audio = new PuneAudio();

  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight?: THREE.DirectionalLight;
  private skyMat!: THREE.ShaderMaterial;
  private lampBulbMat!: THREE.MeshStandardMaterial;
  private lampPoolMat!: THREE.MeshBasicMaterial;
  private riverMat!: THREE.MeshStandardMaterial;
  private headlightSpot!: THREE.SpotLight;
  private headlightTarget!: THREE.Object3D;
  private headlightBeamGroup!: THREE.Group;
  private brakeRoadLight?: THREE.PointLight;
  private brakeGlowDecal!: THREE.Mesh;
  private brakeGlowMat!: THREE.MeshBasicMaterial;
  private dustPoints: THREE.Points | null = null;
  private dustBasePos: Float32Array | null = null;
  private birds: {
    group: THREE.Group;
    wingL: THREE.Mesh;
    wingR: THREE.Mesh;
    cx: number;
    cz: number;
    r: number;
    y: number;
    speed: number;
    phase: number;
  }[] = [];
  private currentSunPos: [number, number, number] = [165, 38, 88];
  private envTex: THREE.Texture | null = null;

  private vehicle: VehicleState;
  private walker: WalkerState;
  private playerMode: 'driving' | 'walking' = 'driving';
  private crouchToggle = false;
  private pendingJump = false;
  private headlightsOn = false;
  private activeVehicleKind: VehicleKind = 'auto';
  private drivableVehicles: Map<VehicleKind, DrivableVehicleEntry> = new Map();
  private playerRig!: PlayerVehicleRig;
  private walkerRig!: PlayerCharacterRig;
  private walkBlend = 0;
  private crouchBlend = 0;
  private lastFootHalfIndex = 0;
  private tireSprayAccum = 0;
  private run: RunState;
  private timeOfDay: TimeOfDay = 'morning';
  private cameraMode: CameraMode = 'chase';
  private minimapZoom: 'local' | 'full' = 'local';
  private flags: THREE.Mesh[] = [];
  private traffic: TrafficAgent[] = [];
  private chais: ChaiEntity[] = [];
  private landmarkBeacons: Map<string, LandmarkBeacon> = new Map();
  private pickupBeacon!: { group: THREE.Group; ring: THREE.Mesh; column: THREE.Mesh };
  private destBeacon!: { group: THREE.Group; ring: THREE.Mesh; column: THREE.Mesh };

  private particleMesh!: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;

  private camPos = new THREE.Vector3(0, 14, 34);
  private camLook = new THREE.Vector3(0, 2, -6);
  private smoothCamYaw = 0;
  private smoothWalkYaw = 0;
  private smoothOrbitPitch = 0.28;
  private smoothOrbitDistScale = 1.0;
  private smoothCamDist = 9.5;
  private smoothDt = 1 / 60;
  private snapCamera = false;
  private orbitYawOffset = 0;
  private walkOrbitYaw = 0;
  private orbitPitch = 0.28;
  private orbitDistScale = 1.0;
  private orbitIdleTimer = 0;
  private activePointers: Map<number, { x: number; y: number }> = new Map();
  private lastPinchDist = 0;
  private trauma = 0;
  private hitstopTimer = 0;
  private bumpCooldown = 0;
  private titleAngle = 0;
  private elapsedClock = 0;
  private lastHudPush = 0;
  private lastMinimapPush = 0;

  private keys = new Set<string>();
  private touchInput: Partial<VehicleInput> = {};
  private frameId = 0;
  private lastTimestamp = 0;
  private disposed = false;

  constructor(container: HTMLElement, onSnapshot: (snap: GameSnapshot) => void) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.vehicle = createInitialVehicle(SPAWN_POINT.x, SPAWN_POINT.z, SPAWN_POINT.heading);
    this.walker = createInitialWalker(SPAWN_POINT.x + 2.2, SPAWN_POINT.z, SPAWN_POINT.heading);
    this.run = createRunState(loadBestScore());

    let detectedGpu = '';
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        detectedGpu = String(gl.getParameter(param) || '');
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(detectedGpu);
      } catch {
        return true;
      }
    })();

    this.isLowTierGpu = /PowerVR|Rogue|GE83|Mali-G31|Mali-G52|Mali-T|Adreno\s*\(TM\)\s*[345]|Adreno\s*[345]/i.test(
      detectedGpu
    );
    const devMem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
    const hasCoarse =
      window.matchMedia?.('(pointer: coarse)').matches || (navigator.maxTouchPoints ?? 0) > 0;
    this.isLowMemoryMobile =
      this.isLowTierGpu ||
      isNativeMobileApp() ||
      (typeof devMem === 'number' && devMem <= 4) ||
      hasCoarse;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !this.isLowMemoryMobile,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.03;
    // Lower internal render scale on budget mobile GPUs (Oppo A57 PowerVR GE8320) to double fillrate!
    const maxDpr = this.isSoftwareGl ? 1 : this.isLowTierGpu ? 0.85 : this.isLowMemoryMobile ? 1.0 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    // Skip expensive full-scene real-time shadow pass on PowerVR/low-tier GPUs (contact shadows stay crisp!)
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && !this.isLowTierGpu;
    this.renderer.shadowMap.type = this.isLowMemoryMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.tabIndex = 0;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(56, aspect, 0.25, this.isLowMemoryMobile ? 480 : 950);

    // Morning Sky IBL via PMREMGenerator (strict 32-bit RGBA8 UnsignedByteType everywhere)
    const sunInitDir = new THREE.Vector3(165, 38, 88).normalize();
    this.envTex = createMorningSkyHDRI(this.renderer, sunInitDir, 256, 128, false);
    this.scene.environment = this.envTex;

    this.textures = createProceduralTextures(
      this.renderer.capabilities.getMaxAnisotropy(),
      this.isLowMemoryMobile
    );
    // Tile grass texture & normal proportionally across expanded 1120m valley
    this.textures.grassMap.repeat.set(68, 68);
    this.textures.grassNormal.repeat.set(68, 68);

    this.buildSkyAndLights();
    this.buildTerrainAndRiver();
    this.buildRoadsAndBridges();
    this.buildLandmarks();
    this.buildCityBuildingsAndProps();
    this.buildRainTreeGroves();
    this.buildPickupsAndBeacons();
    this.buildPlayerAndTraffic();
    this.buildParticlePool();

    this.applyTimeOfDay(this.timeOfDay);

    if (!this.isSoftwareGl && !this.isLowMemoryMobile) {
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      this.postPipeline = new CinematicPostPipeline(
        this.renderer,
        this.scene,
        this.camera,
        w,
        h,
        false
      );
      this.roadReflectionUniforms.tReflection.value = this.postPipeline.reflectionTarget.texture;
      this.roadReflectionUniforms.uRefStrength.value = 1.0;
      this.renderer.compile(this.scene, this.camera);
    } else {
      // Direct native rendering on budget/mobile GPUs (Oppo A57) avoids 19-pass HalfFloat FBO bugs!
      this.roadReflectionUniforms.uRefStrength.value = 0.0;
    }

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleBlur);

    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('pointercancel', this.handlePointerUp);
    this.renderer.domElement.addEventListener('wheel', this.handleWheel, { passive: false });

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      this.startGame(false);
    } else {
      document.body.dataset.state = 'title';
      this.pushSnapshot(true);
    }

    this.lastTimestamp = performance.now();
    this.scheduleNextFrame(true);
  }

  public setMinimapCanvas(canvas: HTMLCanvasElement | null): void {
    this.minimapCanvas = canvas;
  }

  public setTouchInput(patch: Partial<VehicleInput>): void {
    this.touchInput = { ...this.touchInput, ...patch };
  }

  public toggleMinimapZoom(): void {
    this.minimapZoom = this.minimapZoom === 'local' ? 'full' : 'local';
    this.renderMinimap();
    this.pushSnapshot(true);
  }

  public startGame(fromUserGesture = true): void {
    if (fromUserGesture) {
      this.audio.unlock();
    }
    this.keys.clear();
    this.touchInput = {};
    this.orbitYawOffset = 0;
    this.orbitPitch = 0.28;
    this.orbitDistScale = 1.0;
    this.smoothCamYaw = this.vehicle.heading;
    this.smoothWalkYaw = this.walker.heading;
    this.smoothOrbitPitch = 0.28;
    this.smoothOrbitDistScale = 1.0;
    this.smoothCamDist = 9.5;
    this.run.phase = 'playing';
    document.body.dataset.state = 'playing';
    const fx = -Math.sin(this.vehicle.heading);
    const fz = -Math.cos(this.vehicle.heading);
    this.camPos.set(this.vehicle.x - fx * 9.5, this.vehicle.y + 4.8, this.vehicle.z - fz * 9.5);
    this.camLook.set(this.vehicle.x + fx * 6, this.vehicle.y + 1.8, this.vehicle.z + fz * 6);
    this.renderer.domElement.focus();
    this.pushSnapshot(true);
  }

  public restartGame(): void {
    this.audio.unlock();
    this.keys.clear();
    this.touchInput = {};
    for (const spawn of PARKED_VEHICLES) {
      const entry = this.drivableVehicles.get(spawn.kind);
      if (entry) {
        entry.state = createInitialVehicle(spawn.x, spawn.z, spawn.heading);
        entry.rig.group.position.set(entry.state.x, entry.state.y, entry.state.z);
        entry.rig.group.rotation.y = entry.state.heading;
        if (entry.rig.driverRig) {
          entry.rig.driverRig.group.visible = spawn.kind === 'auto';
        }
      }
    }
    this.activeVehicleKind = 'auto';
    const autoEntry = this.drivableVehicles.get('auto')!;
    this.vehicle = autoEntry.state;
    this.playerRig = autoEntry.rig;

    this.walker = createInitialWalker(SPAWN_POINT.x + 2.2, SPAWN_POINT.z, SPAWN_POINT.heading);
    this.playerMode = 'driving';
    this.orbitYawOffset = 0;
    this.orbitPitch = 0.28;
    this.orbitDistScale = 1.0;
    this.smoothCamYaw = this.vehicle.heading;
    this.smoothWalkYaw = this.walker.heading;
    this.smoothOrbitPitch = 0.28;
    this.smoothOrbitDistScale = 1.0;
    this.smoothCamDist = 9.5;
    if (this.walkerRig) this.walkerRig.group.visible = false;
    if (this.playerRig?.driverRig) this.playerRig.driverRig.group.visible = true;
    const best = this.run.bestScore;
    this.run = createRunState(best);
    this.run.phase = 'playing';
    document.body.dataset.state = 'playing';
    for (const c of this.chais) {
      c.respawnTimer = 0;
      c.mesh.visible = true;
    }
    for (const b of this.landmarkBeacons.values()) {
      b.group.visible = true;
    }
    const fx = -Math.sin(this.vehicle.heading);
    const fz = -Math.cos(this.vehicle.heading);
    this.camPos.set(this.vehicle.x - fx * 9.5, this.vehicle.y + 4.8, this.vehicle.z - fz * 9.5);
    this.camLook.set(this.vehicle.x + fx * 6, this.vehicle.y + 1.8, this.vehicle.z + fz * 6);
    this.renderer.domElement.focus();
    this.pushSnapshot(true);
  }

  public continueExploring(): void {
    this.audio.unlock();
    this.run.freeRoamAfterVictory = true;
    this.run.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.renderer.domElement.focus();
    this.pushSnapshot(true);
  }

  public togglePause(): void {
    if (this.run.phase === 'playing') {
      this.run.phase = 'paused';
      document.body.dataset.state = 'paused';
      this.keys.clear();
      this.audio.updateContinuous(0, false, false, false);
      this.pushSnapshot(true);
    } else if (this.run.phase === 'paused') {
      this.run.phase = 'playing';
      document.body.dataset.state = 'playing';
      this.renderer.domElement.focus();
      this.pushSnapshot(true);
    }
  }

  public returnToTitle(): void {
    this.run.phase = 'title';
    document.body.dataset.state = 'title';
    this.keys.clear();
    this.audio.updateContinuous(0, false, false, false);
    this.pushSnapshot(true);
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.isMuted());
    this.pushSnapshot(true);
  }

  public toggleTimeOfDay(): void {
    this.timeOfDay = cycleTimeOfDay(this.timeOfDay);
    this.applyTimeOfDay(this.timeOfDay);
    this.pushSnapshot(true);
  }

  public toggleCameraMode(): void {
    this.cameraMode = cycleCameraMode(this.cameraMode);
    this.orbitYawOffset = 0;
    this.orbitDistScale = 1.0;
    this.orbitPitch = this.cameraMode === 'high' ? 0.65 : 0.28;
    if (this.playerMode === 'walking') {
      this.walkOrbitYaw = this.walker.heading;
      this.snapCamera = true;
    }
    this.pushSnapshot(true);
  }

  public switchVehicle(target?: VehicleKind): void {
    if (this.run.phase !== 'playing') return;
    const order: VehicleKind[] = [
      'auto',
      'scooter',
      'taxi',
      'motorcycle',
      'sportscar',
      'luxury_sedan',
      'luxury_suv',
      'tractor',
      'tempo',
      'bus',
      'airport_cart',
    ];
    const nextKind =
      target ?? order[(order.indexOf(this.activeVehicleKind) + 1) % order.length];
    const nextEntry = this.drivableVehicles.get(nextKind);
    if (!nextEntry) return;

    this.vehicle.vx = 0;
    this.vehicle.vz = 0;
    this.vehicle.speed = 0;
    if (this.playerRig?.driverRig) {
      this.playerRig.driverRig.group.visible = false;
    }

    this.activeVehicleKind = nextKind;
    this.vehicle = nextEntry.state;
    this.playerRig = nextEntry.rig;

    if (this.playerMode === 'walking') {
      this.playerMode = 'driving';
      this.walkerRig.group.visible = false;
    }
    if (this.playerRig.driverRig) {
      this.playerRig.driverRig.group.visible = true;
    }
    this.orbitYawOffset = 0;
    this.orbitIdleTimer = 0;
    this.snapCamera = true;
    this.audio.playHorn();
    pushToast(this.run, nextEntry.label, 'Ready to roll · Drag screen for 360° view', 'chai', 2.2);
    this.pushSnapshot(true);
  }

  public toggleHeadlights(): void {
    if (this.run.phase !== 'playing') return;
    this.headlightsOn = !this.headlightsOn;
    this.updateHeadlightVisuals();
    pushToast(
      this.run,
      this.headlightsOn ? 'Headlights ON' : 'Headlights OFF',
      this.headlightsOn ? 'High-beam lamp illuminated ahead' : 'Daytime running lights',
      'chai',
      1.4
    );
    this.pushSnapshot(true);
  }

  public toggleWalkMode(): void {
    if (this.run.phase !== 'playing') return;
    if (this.playerMode === 'driving') {
      // Step out to the right side of the parked vehicle
      const rx = Math.cos(this.vehicle.heading);
      const rz = -Math.sin(this.vehicle.heading);
      this.vehicle.vx = 0;
      this.vehicle.vz = 0;
      this.vehicle.speed = 0;
      this.walker = createInitialWalker(
        this.vehicle.x + rx * 2.15,
        this.vehicle.z + rz * 2.15,
        this.vehicle.heading
      );
      this.crouchToggle = false;
      this.pendingJump = false;
      stepWalker(this.walker, { throttle: 0, steer: 0, drift: false, boost: false }, 0.016);
      this.playerMode = 'walking';
      this.walkOrbitYaw = normalizeAngle(this.vehicle.heading + this.orbitYawOffset);
      this.orbitPitch = 0.28;
      this.walkerRig.group.visible = true;
      if (this.playerRig.driverRig) this.playerRig.driverRig.group.visible = false;
      this.walkerRig.group.position.set(this.walker.x, this.walker.y, this.walker.z);
      this.walkerRig.group.rotation.y = this.walker.heading;
      this.snapCamera = true;
      pushToast(this.run, 'On Foot', 'Use MOVE joystick to walk · Drag 360° · DRIVE to mount', 'chai', 2.4);
    } else {
      let boardEntry = this.drivableVehicles.get(this.activeVehicleKind)!;
      let bestDist = Infinity;
      for (const entry of this.drivableVehicles.values()) {
        const d = Math.hypot(this.walker.x - entry.state.x, this.walker.z - entry.state.z);
        if (d < 6.0 && d < bestDist) {
          bestDist = d;
          boardEntry = entry;
        }
      }
      if (this.playerRig?.driverRig) this.playerRig.driverRig.group.visible = false;
      this.activeVehicleKind = boardEntry.kind;
      this.vehicle = boardEntry.state;
      this.playerRig = boardEntry.rig;

      this.playerMode = 'driving';
      this.crouchToggle = false;
      this.pendingJump = false;
      this.walkerRig.group.visible = false;
      if (this.playerRig.driverRig) this.playerRig.driverRig.group.visible = true;
      this.orbitYawOffset = 0;
      this.snapCamera = true;
      pushToast(this.run, 'Driving', `In the ${boardEntry.label}`, 'chai', 1.8);
    }
    this.audio.updateContinuous(0, false, false, false);
    this.pushSnapshot(true);
  }

  public toggleCrouch(): void {
    if (this.run.phase !== 'playing' || this.playerMode !== 'walking') return;
    this.crouchToggle = !this.crouchToggle;
    this.walker.crouching = this.crouchToggle;
    this.pushSnapshot(true);
  }

  public triggerJump(): void {
    if (this.run.phase !== 'playing' || this.playerMode !== 'walking') return;
    if (this.walker.grounded) {
      this.pendingJump = true;
      this.crouchToggle = false;
    }
  }

  public orbitCameraBy(dYaw: number, dPitch = 0): void {
    if (this.run.phase !== 'playing') return;
    this.orbitPitch = Math.max(0.04, Math.min(1.05, this.orbitPitch + dPitch));
    if (this.playerMode === 'walking') {
      this.walkOrbitYaw = normalizeAngle(this.walkOrbitYaw + dYaw);
    } else {
      this.orbitYawOffset = normalizeAngle(this.orbitYawOffset + dYaw);
      this.orbitIdleTimer = 4.5;
    }
  }

  public triggerInteract(): void {
    if (this.run.phase !== 'playing') return;
    this.audio.unlock();
    const isWalking = this.playerMode === 'walking';
    const px = isWalking ? this.walker.x : this.vehicle.x;
    const pz = isWalking ? this.walker.z : this.vehicle.z;

    // 1. Collect nearby Cutting Chai glass
    for (const c of this.chais) {
      if (c.respawnTimer > 0) continue;
      if (Math.hypot(px - c.x, pz - c.z) < 6.4) {
        c.respawnTimer = 18;
        c.mesh.visible = false;
        this.vehicle.boostFuel = Math.min(100, this.vehicle.boostFuel + 42);
        this.run.score += 35;
        if (this.run.score > this.run.bestScore) {
          this.run.bestScore = this.run.score;
          saveBestScore(this.run.bestScore);
        }
        this.audio.playChaiPickup();
        triggerHaptic('light');
        this.spawnBurst(c.x, c.baseY, c.z, 14, 0xf5b800, 6.0);
        pushToast(this.run, 'Cutting Chai Picked Up!', '+42% Boost · +₹35', 'chai', 2.0);
        this.pushSnapshot(true);
        return;
      }
    }

    // 2. Start passenger pickup mission if nearby
    const pickup = PICKUP_SPOTS[this.run.currentPickupIndex];
    if (!this.run.activeMission && Math.hypot(px - pickup.x, pz - pickup.z) < 8.5) {
      startExpressMission(this.run, this.run.currentPickupIndex, Math.floor(this.elapsedClock));
      this.audio.playChaiPickup();
      this.spawnBurst(pickup.x, groundHeightAt(pickup.x, pickup.z) + 1.2, pickup.z, 14, 0x22c55e, 6);
      this.pushSnapshot(true);
      return;
    }

    // 3. Board nearby parked vehicle if walking next to one
    if (isWalking) {
      for (const entry of this.drivableVehicles.values()) {
        if (Math.hypot(px - entry.state.x, pz - entry.state.z) < 5.2) {
          this.toggleWalkMode();
          return;
        }
      }
    }

    // 4. Contextual Heritage Landmark Interactions inside temples, forts, and wadas!
    if (Math.hypot(px - 34, pz - 38) < 12 || Math.hypot(px - -71, pz - -10) < 11) {
      this.audio.playLandmarkFanfare();
      this.spawnBurst(px, groundHeightAt(px, pz) + 2.2, pz, 18, 0xf5b800, 6);
      pushToast(this.run, 'Mandir Bell Rung!', 'Blessings of Pune · Ganpati Bappa Morya!', 'landmark', 2.5);
      this.pushSnapshot(true);
      return;
    }
    if (Math.hypot(px - 0, pz - -24) < 13) {
      this.audio.playChaiPickup();
      this.spawnBurst(0, 1.8, -24, 24, 0x7dd3fc, 7.5);
      pushToast(this.run, 'Hazari Karanje Fountain', 'Sixteen-petal lotus fountain shimmering in courtyard!', 'landmark', 2.5);
      this.pushSnapshot(true);
      return;
    }
    if (Math.hypot(px - -148, pz - 141) < 14) {
      this.audio.playBump(14);
      this.trauma = Math.min(1, this.trauma + 0.3);
      this.spawnBurst(-143, groundHeightAt(-143, 145) + 1.6, 145, 22, 0xf97316, 8);
      pushToast(this.run, 'Sinhagad Cannon Salute', 'Jai Bhavani across the Sahyadri ridge!', 'landmark', 2.5);
      this.pushSnapshot(true);
      return;
    }

    // 5. Inspect nearest landmark plaque if within 22m
    for (const lm of LANDMARKS) {
      if (Math.hypot(px - lm.x, pz - lm.z) < 22) {
        this.audio.playHorn();
        pushToast(this.run, lm.name, lm.fact, 'landmark', 3.0);
        this.pushSnapshot(true);
        return;
      }
    }

    pushToast(this.run, 'Explore Pune', 'Walk near Chai, Passengers, Temples or Wadas to interact', 'chai', 1.8);
    this.pushSnapshot(true);
  }

  public honk(): void {
    this.audio.unlock();
    this.audio.playHorn();
    triggerHaptic('light');
    const hx = this.playerMode === 'walking' ? this.walker.x : this.vehicle.x;
    const hy = (this.playerMode === 'walking' ? this.walker.y : this.vehicle.y) + 1.4;
    const hz = this.playerMode === 'walking' ? this.walker.z : this.vehicle.z;
    this.spawnBurst(hx, hy, hz, 8, 0xf4b400, 6);
    for (const agent of this.traffic) {
      if (Math.hypot(agent.x - hx, agent.z - hz) < 20) {
        agent.hornYieldTimer = 1.6;
      }
    }
  }

  private buildSkyAndLights(): void {
    const skyGeo = new THREE.SphereGeometry(this.isLowMemoryMobile ? 440 : 720, this.isLowMemoryMobile ? 24 : 32, this.isLowMemoryMobile ? 16 : 22);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color('#4c7fb8') },
        uHorizon: { value: new THREE.Color('#f5cfa0') },
        uSunDir: { value: new THREE.Vector3(-130, 110, 120).normalize() },
        uSunColor: { value: new THREE.Color('#ffd494') },
        uCloudTint: { value: new THREE.Color('#fff1dc') },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uHorizon;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uCloudTint;
        uniform float uTime;
        varying vec3 vWorldPos;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float amp = 0.5;
          for (int i = 0; i < 4; i++) {
            v += amp * noise2(p);
            p = p * 2.03 + vec2(17.1, 31.7);
            amp *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y * 1.45, 0.0, 1.0);
          vec3 col = mix(uHorizon, uTop, pow(max(h, 0.0001), 0.62));

          vec3 sunNorm = normalize(uSunDir);
          float sunAmt = max(dot(dir, sunNorm), 0.0001);
          float sunGlow = pow(sunAmt, 10.0) * 0.55 + pow(sunAmt, 90.0) * 1.65;
          float sunDisc = smoothstep(0.9984, 0.99935, sunAmt);
          // HDR sun disk far brighter than white (> 14.0) drives 7-level HDR bloom & god-rays!
          col += uSunColor * (sunGlow + sunDisc * 15.0);

          // Lightweight sky clouds on mobile (skips 8-octave fbm noise loop for smooth FPS!)
          if (dir.y > 0.025) {
            ${
              this.isLowMemoryMobile
                ? `
            vec2 uv = dir.xz / (dir.y + 0.25);
            float w = sin(uv.x * 1.4 + uTime * 0.08) * cos(uv.y * 1.15 - uTime * 0.05);
            float w2 = cos((uv.x - uv.y) * 2.1 + uTime * 0.06) * 0.5;
            float density = smoothstep(0.18, 0.92, w * 0.7 + w2 + 0.32);
            float horizonFade = smoothstep(0.025, 0.28, dir.y);
            vec3 cloudShade = mix(uTop * 0.76 + uHorizon * 0.24, uCloudTint, 0.62);
            col = mix(col, cloudShade, density * horizonFade * 0.45);
            `
                : `
            vec2 uv = dir.xz / (dir.y + 0.16);
            uv += vec2(uTime * 0.012, uTime * 0.004);
            float n = fbm(uv * 1.55);
            float detail = fbm(uv * 3.8 - vec2(uTime * 0.016, 0.0));
            float density = smoothstep(0.47, 0.78, n * 0.76 + detail * 0.28);
            float horizonFade = smoothstep(0.025, 0.24, dir.y);
            vec3 cloudShade = mix(uTop * 0.78 + uHorizon * 0.22, uCloudTint, 0.55 + 0.45 * pow(sunAmt, 2.0));
            cloudShade += uSunColor * pow(sunAmt, 6.0) * 0.38;
            col = mix(col, cloudShade, density * horizonFade * 0.72);
            `
            }
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.scene.add(new THREE.Mesh(skyGeo, this.skyMat));

    this.hemiLight = new THREE.HemisphereLight(0x9ec8f5, 0x756248, 1.0);
    this.scene.add(this.hemiLight);

    // Single mobile-friendly sun shadow map (disabled on PowerVR/low-tier GPUs where contact shadows shine at 2x FPS)
    this.sunLight = new THREE.DirectionalLight(0xffbc6b, 2.4);
    this.sunLight.position.set(165, 38, 88);
    this.sunLight.castShadow = !this.isSoftwareGl && !this.isLowTierGpu;
    const shadowSize = this.isLowMemoryMobile ? 512 : 1024;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 380;
    const dShadow = this.isLowMemoryMobile ? 42 : 68;
    this.sunLight.shadow.camera.left = -dShadow;
    this.sunLight.shadow.camera.right = dShadow;
    this.sunLight.shadow.camera.top = dShadow;
    this.sunLight.shadow.camera.bottom = -dShadow;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.032;
    this.sunLight.shadow.radius = this.isLowMemoryMobile ? 1.5 : 2.2;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    if (!this.isLowMemoryMobile) {
      this.rimLight = new THREE.DirectionalLight(0x88b8e6, 0.55);
      this.rimLight.position.set(-140, 68, -110);
      this.scene.add(this.rimLight);

      // Dedicated brake-light PointLight (mobile uses zero-cost additive crimson road decal below)
      this.brakeRoadLight = new THREE.PointLight(0xff1e1e, 0, 14, 1.5);
      this.scene.add(this.brakeRoadLight);
    }

    this.brakeGlowMat = new THREE.MeshBasicMaterial({
      map: this.textures.particleGlow,
      color: 0xff1414,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const brakeGlowGeo = new THREE.PlaneGeometry(5.6, 7.2);
    brakeGlowGeo.rotateX(-Math.PI / 2);
    this.brakeGlowDecal = new THREE.Mesh(brakeGlowGeo, this.brakeGlowMat);
    this.brakeGlowDecal.position.y = 0.115;
    this.scene.add(this.brakeGlowDecal);

    // Reusable vehicle high-beam headlight SpotLight + volumetric beam cone
    this.headlightSpot = new THREE.SpotLight(0xfff1cc, 0, 58, Math.PI / 5.5, 0.55, 1.35);
    this.headlightSpot.castShadow = false;
    this.headlightTarget = new THREE.Object3D();
    this.scene.add(this.headlightSpot, this.headlightTarget);
    this.headlightSpot.target = this.headlightTarget;

    this.headlightBeamGroup = new THREE.Group();
    const coneGeo = new THREE.ConeGeometry(2.2, 13.5, 16, 1, true);
    coneGeo.translate(0, -6.75, 0);
    coneGeo.rotateX(Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfff3c4,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const beamCone = new THREE.Mesh(coneGeo, beamMat);
    this.headlightBeamGroup.add(beamCone);
    this.headlightBeamGroup.visible = false;
    this.scene.add(this.headlightBeamGroup);

    // Extra sanctuary point lights only on desktop/flagship GPUs (saves ~30% fragment cost per pixel on mobile!)
    if (!this.isLowMemoryMobile) {
      const dagLight = new THREE.PointLight(0xffb84d, 4.5, 18, 1.5);
      dagLight.position.set(34, 3.8, 40.4);
      this.scene.add(dagLight);

      const wadaLight = new THREE.PointLight(0xffaa44, 4.0, 22, 1.4);
      wadaLight.position.set(0, 3.8, -30.5);
      this.scene.add(wadaLight);

      const caveLight = new THREE.PointLight(0xff9f38, 4.2, 16, 1.5);
      caveLight.position.set(-71, 2.8, -12.0);
      this.scene.add(caveLight);
    }
  }

  private applyTimeOfDay(tod: TimeOfDay): void {
    const p = TIME_PRESETS[tod];
    this.currentSunPos = p.sunPos;
    this.skyMat.uniforms.uTop.value.set(p.skyTop);
    this.skyMat.uniforms.uHorizon.value.set(p.skyHorizon);
    this.skyMat.uniforms.uSunDir.value.set(p.sunPos[0], p.sunPos[1], p.sunPos[2]).normalize();
    this.skyMat.uniforms.uSunColor.value.set(p.sunColor);
    this.skyMat.uniforms.uCloudTint.value.set(
      tod === 'morning' ? '#ffebd1' : tod === 'twilight' ? '#e69b86' : '#fff0d8'
    );
    const fogNear = this.isLowMemoryMobile ? Math.min(p.fogNear, 130) : p.fogNear;
    const fogFar = this.isLowMemoryMobile ? Math.min(p.fogFar, 385) : p.fogFar;
    this.scene.fog = new THREE.Fog(p.fog, fogNear, fogFar);
    this.scene.background = new THREE.Color(p.fog);
    this.sunLight.color.set(p.sunColor);
    this.sunLight.intensity = p.sunInt;
    this.sunLight.position.set(p.sunPos[0], p.sunPos[1], p.sunPos[2]);
    this.hemiLight.color.set(p.hemiSky);
    this.hemiLight.groundColor.set(p.hemiGround);
    this.hemiLight.intensity = this.isLowMemoryMobile ? p.hemiInt + 0.22 : p.hemiInt;
    this.renderer.toneMappingExposure = p.exposure;
    if (this.lampBulbMat) {
      this.lampBulbMat.emissiveIntensity = p.lampsOn ? 3.2 : 0.45;
    }
    if (this.lampPoolMat) {
      this.lampPoolMat.opacity = p.lampsOn ? 0.42 : 0.0;
    }
    this.updateHeadlightVisuals();
  }

  private updateHeadlightVisuals(): void {
    const p = TIME_PRESETS[this.timeOfDay];
    const activeOn = this.headlightsOn && this.playerMode === 'driving';
    for (const entry of this.drivableVehicles.values()) {
      const isPlayerActive = entry.kind === this.activeVehicleKind && this.playerMode === 'driving';
      entry.rig.headlightMat.emissiveIntensity =
        isPlayerActive && this.headlightsOn ? 3.2 : p.lampsOn ? 2.6 : 0.75;
    }
    if (this.headlightSpot) {
      this.headlightSpot.intensity = activeOn ? 18 : 0;
    }
    if (this.headlightBeamGroup) {
      this.headlightBeamGroup.visible = activeOn;
    }
  }

  private buildTerrainAndRiver(): void {
    const segs = this.isLowMemoryMobile ? 64 : 96;
    const size = WORLD_TERRAIN_RADIUS * 2;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      let y = groundHeightAt(x, z);
      if (Math.abs(x - RIVER_CENTER_X) < RIVER_HALF_WIDTH + 1.4 && Math.abs(z) < WORLD_RADIUS + 40) {
        const onBridgeZone = BRIDGES.some((b) => Math.abs(z - b.zCenter) < b.halfWidth);
        if (!onBridgeZone) y -= 1.4;
      }
      pos.setY(i, y);
    }
    geo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.grassMap,
      roughness: 0.92,
      metalness: 0.02,
      envMapIntensity: this.isLowMemoryMobile ? 0.35 : 0.55,
    });
    if (!this.isLowMemoryMobile) {
      terrainMat.normalMap = this.textures.grassNormal;
      terrainMat.normalScale = new THREE.Vector2(0.75, 0.75);
    }
    const terrain = new THREE.Mesh(geo, terrainMat);
    terrain.receiveShadow = !this.isLowTierGpu;
    this.scene.add(terrain);

    // 360° Distant Sahyadri Mountain Range encircling the Pune Valley
    const buildRidgeRing = (
      innerR: number,
      outerR: number,
      peakH: number,
      seedPhase: number,
      lowHex: number,
      highHex: number
    ) => {
      const radialSegs = 88;
      const ringGeo = new THREE.RingGeometry(innerR, outerR, radialSegs, 3);
      ringGeo.rotateX(-Math.PI / 2);
      const rPos = ringGeo.attributes.position;
      const colors = new Float32Array(rPos.count * 3);
      const lowCol = new THREE.Color(lowHex);
      const highCol = new THREE.Color(highHex);
      const tmpCol = new THREE.Color();

      for (let i = 0; i < rPos.count; i++) {
        const vx = rPos.getX(i);
        const vz = rPos.getZ(i);
        const rad = Math.hypot(vx, vz);
        const ang = Math.atan2(vz, vx);
        const t = Math.max(0, Math.min(1, (rad - innerR) / Math.max(1, outerR - innerR)));
        // Ridge peaks softly near middle/outer edge and dips smoothly to y = -1.5 at inner edge
        const profile = Math.sin(t * Math.PI * 0.88);
        const ridgeWave =
          0.55 +
          0.3 * Math.sin(ang * 7 + seedPhase) +
          0.2 * Math.cos(ang * 13 - seedPhase * 1.7) +
          0.14 * Math.sin(ang * 23 + seedPhase * 2.3);
        const h = t < 0.05 ? -2.0 : profile * peakH * Math.max(0.28, ridgeWave);
        rPos.setY(i, h);
        tmpCol.copy(lowCol).lerp(highCol, Math.min(1, profile * 1.1));
        colors[i * 3] = tmpCol.r;
        colors[i * 3 + 1] = tmpCol.g;
        colors[i * 3 + 2] = tmpCol.b;
      }
      ringGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      ringGeo.computeVertexNormals();
      const ridgeMesh = new THREE.Mesh(
        ringGeo,
        new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.94,
          metalness: 0.02,
          flatShading: true,
        })
      );
      this.scene.add(ridgeMesh);
    };
    buildRidgeRing(365, 480, 42, 0.8, 0x4d613c, 0x625a4d);
    buildRidgeRing(455, 610, 86, 2.4, 0x566154, 0x736c66);

    // Shimmering Mutha River across entire north-south valley with animated water normal waves
    this.riverMat = new THREE.MeshStandardMaterial({
      color: 0x248299,
      roughness: 0.14,
      metalness: 0.44,
      envMapIntensity: this.isLowMemoryMobile ? 0.9 : 1.65,
    });
    if (!this.isLowMemoryMobile) {
      this.riverMat.normalMap = this.textures.waterNormal;
      this.riverMat.normalScale = new THREE.Vector2(0.45, 0.45);
    }
    const riverPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(RIVER_HALF_WIDTH * 2 + 1.8, 740),
      this.riverMat
    );
    riverPlane.rotation.x = -Math.PI / 2;
    riverPlane.position.set(RIVER_CENTER_X, -0.58, 0);
    riverPlane.receiveShadow = !this.isLowTierGpu;
    this.scene.add(riverPlane);

    // Continuous stone embankment walls — rendered from EXACT same RIVER_WALLS collider array!
    const bankMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.basaltMap,
      roughness: 0.86,
    });
    if (!this.isLowMemoryMobile) {
      bankMat.normalMap = this.textures.basaltNormal;
      bankMat.normalScale = new THREE.Vector2(1.0, 1.0);
    }
    for (const w of RIVER_WALLS) {
      const width = w.maxX - w.minX;
      const len = w.maxZ - w.minZ;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(width, w.height, len), bankMat);
      wall.position.set((w.minX + w.maxX) * 0.5, 0.15, (w.minZ + w.maxZ) * 0.5);
      wall.receiveShadow = !this.isLowTierGpu;
      wall.castShadow = !this.isLowTierGpu;
      this.scene.add(wall);
    }
  }

  private buildRoadsAndBridges(): void {
    const dashMat = new THREE.MeshBasicMaterial({
      color: 0xe6d5b8,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const bridgeStoneMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.basaltMap,
      roughness: 0.84,
    });
    if (!this.isLowMemoryMobile) {
      bridgeStoneMat.normalMap = this.textures.basaltNormal;
      bridgeStoneMat.normalScale = new THREE.Vector2(1.0, 1.0);
    }
    const curbMat = new THREE.MeshStandardMaterial({
      color: 0xb5aba0,
      map: this.textures.courtyardMap,
      roughness: 0.88,
    });

    const curbTransforms: { x: number; y: number; z: number; sx: number; sz: number; rotY: number }[] = [];

    for (const r of ROADS) {
      if (r.isBridge) continue;
      const dx = r.x2 - r.x1;
      const dz = r.z2 - r.z1;
      const len = Math.hypot(dx, dz);
      const angle = Math.atan2(dx, dz);
      const isHorizontal = Math.abs(dx) > Math.abs(dz);
      const repY = Math.max(1, len / 12);

      const puddleClone = this.textures.asphaltPuddleMask.clone();
      puddleClone.wrapS = THREE.RepeatWrapping;
      puddleClone.wrapT = THREE.RepeatWrapping;
      puddleClone.needsUpdate = true;
      puddleClone.repeat.set(1, repY);

      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.textures.asphaltMap.clone(),
        roughnessMap: this.textures.asphaltRoughness.clone(),
        roughness: 0.94,
        envMapIntensity: this.isLowMemoryMobile ? 0.35 : 0.52,
      });
      mat.map!.needsUpdate = true;
      mat.map!.repeat.set(1, repY);
      mat.roughnessMap!.needsUpdate = true;
      mat.roughnessMap!.repeat.set(1, repY);
      if (!this.isLowMemoryMobile) {
        mat.normalMap = this.textures.asphaltNormal.clone();
        mat.normalScale = new THREE.Vector2(0.46, 0.46);
        mat.normalMap.needsUpdate = true;
        mat.normalMap.repeat.set(1, repY);
      }

      // Planar mirror reflection in puddles (sharp) & damp asphalt (blurry) on desktop/flagship GPUs.
      // Skipped on low-memory/PowerVR mobile GPUs (Oppo A57) to keep road shaders rock-solid and fast.
      if (!this.isSoftwareGl && !this.isLowMemoryMobile) {
        const sharedRefUniforms = this.roadReflectionUniforms;
        mat.customProgramCacheKey = () => 'pune-planar-wet-road-v2';
        mat.onBeforeCompile = (shader) => {
          shader.uniforms.tReflection = sharedRefUniforms.tReflection;
          shader.uniforms.uMirrorMatrix = sharedRefUniforms.uMirrorMatrix;
          shader.uniforms.uRefStrength = sharedRefUniforms.uRefStrength;
          shader.uniforms.tPuddleMask = { value: puddleClone };
          shader.uniforms.uPuddleRepeat = { value: repY };

          shader.vertexShader = shader.vertexShader
            .replace(
              '#include <common>',
              /* glsl */ `
              #include <common>
              uniform mat4 uMirrorMatrix;
              varying vec4 vMirrorCoord;
              varying vec2 vRoadUv;
              `
            )
            .replace(
              '#include <worldpos_vertex>',
              /* glsl */ `
              #include <worldpos_vertex>
              vMirrorCoord = uMirrorMatrix * modelMatrix * vec4(transformed, 1.0);
              vRoadUv = uv;
              `
            );

          shader.fragmentShader = shader.fragmentShader
            .replace(
              '#include <common>',
              /* glsl */ `
              #include <common>
              uniform sampler2D tReflection;
              uniform sampler2D tPuddleMask;
              uniform float uRefStrength;
              uniform float uPuddleRepeat;
              varying vec4 vMirrorCoord;
              varying vec2 vRoadUv;
              `
            )
            .replace(
              '#include <dithering_fragment>',
              /* glsl */ `
              if (uRefStrength > 0.01 && vMirrorCoord.w > 0.01) {
                vec2 mUv = vMirrorCoord.xy / vMirrorCoord.w;
                if (mUv.x > 0.01 && mUv.x < 0.99 && mUv.y > 0.01 && mUv.y < 0.99) {
                  float pMask = texture2D(tPuddleMask, vec2(vRoadUv.x, vRoadUv.y * uPuddleRepeat)).r;
                  vec3 vDir = normalize(vViewPosition);
                  float ndotv = clamp(dot(normalize(normal), vDir), 0.0, 1.0);
                  float fres = 0.08 + 0.92 * pow(max(1.0 - ndotv, 0.0001), 3.6);

                  // Sharp mirror reflection inside standing puddles
                  vec3 sharpRef = texture2D(tReflection, clamp(mUv, 0.002, 0.998)).rgb;

                  // Blurry streaked reflection across damp asphalt
                  vec2 blurStep = vec2(0.0085, 0.016);
                  vec3 dampRef =
                    texture2D(tReflection, clamp(mUv + vec2(-blurStep.x, 0.0), 0.002, 0.998)).rgb * 0.2 +
                    texture2D(tReflection, clamp(mUv + vec2( blurStep.x, 0.0), 0.002, 0.998)).rgb * 0.2 +
                    texture2D(tReflection, clamp(mUv + vec2(0.0, -blurStep.y), 0.002, 0.998)).rgb * 0.2 +
                    texture2D(tReflection, clamp(mUv + vec2(0.0,  blurStep.y), 0.002, 0.998)).rgb * 0.2 +
                    sharpRef * 0.2;

                  float isPuddle = smoothstep(0.48, 0.88, pMask);
                  vec3 reflCol = mix(dampRef, sharpRef, isPuddle);
                  float reflAmt = mix(0.14, 0.68, isPuddle) * fres * uRefStrength;
                  gl_FragColor.rgb = mix(gl_FragColor.rgb, reflCol, clamp(reflAmt, 0.0, 0.68));
                }
              }
              #include <dithering_fragment>
              `
            );
        };
      }

      const road = new THREE.Mesh(new THREE.PlaneGeometry(r.width, len), mat);
      road.rotation.x = -Math.PI / 2;
      road.rotation.z = angle;
      road.position.set((r.x1 + r.x2) * 0.5, isHorizontal ? 0.08 : 0.06, (r.z1 + r.z2) * 0.5);
      road.receiveShadow = true;
      this.scene.add(road);
      this.roadMeshes.push(road);

      // Decorative stone curb stones along road shoulders (purely low trim outside intersections & river)
      const count = Math.floor(len / 7.5);
      const perpX = Math.cos(angle);
      const perpZ = -Math.sin(angle);
      const halfSpan = r.width * 0.5 + 0.25;
      for (let i = 0; i < count; i++) {
        const t = (i + 0.5) / count;
        const px = r.x1 + dx * t;
        const pz = r.z1 + dz * t;
        if (Math.abs(px - RIVER_CENTER_X) < RIVER_HALF_WIDTH + 3.2) continue;
        if (Math.hypot(px, pz - 12) < 5.8) continue;
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 2.4), dashMat);
        dash.rotation.x = -Math.PI / 2;
        dash.rotation.z = angle;
        dash.position.set(px, 0.10, pz);
        this.scene.add(dash);

        if (i % 2 === 0) {
          for (const side of [-1, 1]) {
            const cx = px + perpX * side * halfSpan;
            const cz = pz + perpZ * side * halfSpan;
            if (Math.abs(cx - RIVER_CENTER_X) < RIVER_HALF_WIDTH + 3.0) continue;
            // Skip curbs overlapping any perpendicular road intersection
            const hitsPerpRoad = ROADS.some((other) => {
              if (other.isBridge || other.id === r.id) return false;
              const oHoriz = Math.abs(other.x2 - other.x1) > Math.abs(other.z2 - other.z1);
              if (oHoriz === isHorizontal) return false;
              if (oHoriz) {
                const minX = Math.min(other.x1, other.x2) - 1;
                const maxX = Math.max(other.x1, other.x2) + 1;
                return cx >= minX && cx <= maxX && Math.abs(cz - other.z1) < other.width * 0.5 + 2.8;
              }
              const minZ = Math.min(other.z1, other.z2) - 1;
              const maxZ = Math.max(other.z1, other.z2) + 1;
              return cz >= minZ && cz <= maxZ && Math.abs(cx - other.x1) < other.width * 0.5 + 2.8;
            });
            if (hitsPerpRoad) continue;
            curbTransforms.push({ x: cx, y: 0.09, z: cz, sx: 0.36, sz: 5.2, rotY: angle });
          }
        }
      }
    }

    if (curbTransforms.length > 0) {
      const curbMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.14, 1), curbMat, curbTransforms.length);
      for (let i = 0; i < curbTransforms.length; i++) {
        const c = curbTransforms[i];
        _vecA.set(c.x, c.y, c.z);
        _quat.setFromEuler(_euler.set(0, c.rotY, 0));
        _scale.set(c.sx, 1, c.sz);
        _mat4.compose(_vecA, _quat, _scale);
        curbMesh.setMatrixAt(i, _mat4);
      }
      curbMesh.instanceMatrix.needsUpdate = true;
      curbMesh.computeBoundingSphere();
      curbMesh.receiveShadow = true;
      this.scene.add(curbMesh);
    }

    // 7 Arched Stone Bridges over Mutha River with grounded riverbed stone piers!
    for (const b of BRIDGES) {
      const segs = 12;
      const segLen = b.length / segs;
      for (let i = 0; i < segs; i++) {
        const lx = -b.length * 0.5 + (i + 0.5) * segLen;
        const t = Math.abs(lx) / (b.length * 0.5);
        const h = Math.cos(t * Math.PI * 0.5) * 0.6;
        const deck = new THREE.Mesh(
          new THREE.BoxGeometry(segLen + 0.14, 0.85, b.halfWidth * 2),
          new THREE.MeshStandardMaterial({
            color: 0xffffff,
            map: this.textures.asphaltMap,
            normalMap: this.textures.asphaltNormal,
            roughness: 0.82,
          })
        );
        deck.position.set(RIVER_CENTER_X + lx, h - 0.38, b.zCenter);
        deck.receiveShadow = true;
        this.scene.add(deck);

        for (const side of [-1, 1]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.14, 0.92, 0.72), bridgeStoneMat);
          rail.position.set(RIVER_CENTER_X + lx, h + 0.45, b.zCenter + side * (b.halfWidth + 0.18));
          rail.castShadow = true;
          this.scene.add(rail);
        }
      }
      // Twin underwater basalt piers anchoring the bridge into the Mutha riverbed
      for (const px of [-4.2, 4.2]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, b.halfWidth * 2.02), bridgeStoneMat);
        pier.position.set(RIVER_CENTER_X + px, -1.1, b.zCenter);
        pier.receiveShadow = true;
        this.scene.add(pier);
      }
    }

    // Overhead Highway Directional Gantries with readable Pune destination boards (high y=6.3m clearance!)
    const gantrySteelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.38, metalness: 0.75 });
    const gantries: { x: number; z: number; span: number; rotY: number; line1: string; line2: string }[] = [
      { x: 46, z: 12, span: 17.5, rotY: Math.PI / 2, line1: '← SHANIWAR WADA', line2: 'PUNE JUNCTION · CAMP →' },
      { x: -124, z: -126, span: 16.5, rotY: Math.PI / 2, line1: '← HINJEWADI IT PARK', line2: 'KOREGAON PARK →' },
      { x: 68, z: -30, span: 16.5, rotY: 0, line1: '↑ PUNE AIRPORT', line2: 'PUNE JUNCTION ↓' },
      { x: -88, z: 54, span: 16.5, rotY: 0, line1: '↑ FC ROAD · DECCAN', line2: 'SINHAGAD FORT ↓' },
      { x: -148, z: -168, span: 16.5, rotY: 0, line1: '↑ CHAKAN FACTORY', line2: 'HINJEWADI SKYLINE ↓' },
      { x: 184, z: -210, span: 17.5, rotY: Math.PI / 2, line1: '← AIRPORT TERMINAL', line2: 'KHARADI WTC →' },
    ];
    for (const g of gantries) {
      const gg = new THREE.Group();
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 6.6, 8), gantrySteelMat);
        post.position.set(side * (g.span * 0.5), 3.3, 0);
        post.castShadow = true;
        gg.add(post);
      }
      const truss = new THREE.Mesh(new THREE.BoxGeometry(g.span + 0.6, 0.42, 0.42), gantrySteelMat);
      truss.position.set(0, 6.4, 0);

      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 128;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#047857';
        ctx.fillRect(0, 0, 512, 128);
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 8;
        ctx.strokeRect(8, 8, 496, 112);
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 34px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(g.line1, 256, 44);
        ctx.fillStyle = '#fde68a';
        ctx.font = 'bold 28px sans-serif';
        ctx.fillText(g.line2, 256, 88);
      }
      const signTex = new THREE.CanvasTexture(canvas);
      signTex.colorSpace = THREE.SRGBColorSpace;
      const signMat = new THREE.MeshBasicMaterial({ map: signTex });
      const signBackMat = new THREE.MeshStandardMaterial({ color: 0x065f46, roughness: 0.45 });
      const sign = new THREE.Mesh(new THREE.BoxGeometry(7.6, 1.72, 0.24), [
        signBackMat,
        signBackMat,
        signBackMat,
        signBackMat,
        signMat,
        signMat,
      ]);
      sign.position.set(0, 6.48, 0);
      gg.add(truss, sign);
      gg.position.set(g.x, 0, g.z);
      gg.rotation.y = g.rotY;
      this.scene.add(gg);
    }

    // Instanced low center median dividers on outer ring expressways (purely crisp visual guide outside intersections & bridges)
    const medianIds = new Set(['north-outer-ring', 'south-outer-ring', 'east-outer-ave', 'west-outer-ave']);
    const medianTransforms: { x: number; z: number; sx: number; sz: number; rotY: number }[] = [];
    for (const r of ROADS) {
      if (!medianIds.has(r.id)) continue;
      const dx = r.x2 - r.x1;
      const dz = r.z2 - r.z1;
      const len = Math.hypot(dx, dz);
      const angle = Math.atan2(dx, dz);
      const count = Math.floor(len / 9.5);
      for (let i = 0; i < count; i++) {
        const t = (i + 0.5) / count;
        const px = r.x1 + dx * t;
        const pz = r.z1 + dz * t;
        if (Math.abs(px - RIVER_CENTER_X) < RIVER_HALF_WIDTH + 6.5) continue;
        // Leave wide openings at intersections
        const nearX = [-246, -148, -88, 0, 68, 136, 232].some((ix) => Math.abs(px - ix) < 10.5 && Math.abs(dx) > Math.abs(dz));
        const nearZ = [-210, -126, -56, 12, 82, 152, 212].some((iz) => Math.abs(pz - iz) < 10.5 && Math.abs(dz) > Math.abs(dx));
        if (nearX || nearZ) continue;
        medianTransforms.push({ x: px, z: pz, sx: 0.42, sz: 4.8, rotY: angle });
      }
    }
    if (medianTransforms.length > 0) {
      const medMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.65 });
      const medMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.22, 1), medMat, medianTransforms.length);
      for (let i = 0; i < medianTransforms.length; i++) {
        const m = medianTransforms[i];
        _vecA.set(m.x, 0.14, m.z);
        _quat.setFromEuler(_euler.set(0, m.rotY, 0));
        _scale.set(m.sx, 1, m.sz);
        _mat4.compose(_vecA, _quat, _scale);
        medMesh.setMatrixAt(i, _mat4);
      }
      medMesh.instanceMatrix.needsUpdate = true;
      medMesh.computeBoundingSphere();
      this.scene.add(medMesh);
    }

    // Parvati Hill driving ramp surface (connecting FC Rd West to Parvati plateau)
    const rampMat = new THREE.MeshStandardMaterial({
      color: 0xc2b29b,
      map: this.textures.sandstoneMap,
      roughness: 0.9,
    });
    for (let i = 0; i < 12; i++) {
      const tm = (i + 0.5) / 12;
      const rx = PARVATI_HILL.rampStartX - tm * (PARVATI_HILL.rampStartX - PARVATI_HILL.rampEndX);
      const ry = groundHeightAt(rx, PARVATI_HILL.rampZ);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.42, PARVATI_HILL.rampHalfWidth * 1.8), rampMat);
      slab.position.set(rx, ry - 0.15, PARVATI_HILL.rampZ);
      slab.receiveShadow = true;
      this.scene.add(slab);
    }

    // Sinhagad Fort mountain switchback ramp & solid cliffside stone guardrails!
    const railStone = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.basaltMap,
      roughness: 0.9,
    });
    for (let i = 0; i < 14; i++) {
      const tm = (i + 0.5) / 14;
      const rz = SINHAGAD_HILL.rampStartZ + tm * (SINHAGAD_HILL.rampEndZ - SINHAGAD_HILL.rampStartZ);
      const ry = groundHeightAt(SINHAGAD_HILL.rampX, rz);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(SINHAGAD_HILL.rampHalfWidth * 2.0, 0.5, 2.4), rampMat);
      slab.position.set(SINHAGAD_HILL.rampX, ry - 0.2, rz);
      slab.receiveShadow = true;
      this.scene.add(slab);

      // Solid stone side guardrails matching sinhagad-ramp-rail-w & e colliders
      for (const side of [-1, 1]) {
        const g = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.15, 2.3), railStone);
        g.position.set(SINHAGAD_HILL.rampX + side * (SINHAGAD_HILL.rampHalfWidth + 0.45), ry + 0.52, rz);
        g.castShadow = true;
        this.scene.add(g);
      }
    }

    // Central Chowk mosaic ring at Shivaji & Laxmi Rd + crisp zebra crosswalks
    const mosaic = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 3.9, 28),
      new THREE.MeshBasicMaterial({
        color: 0xd9a05b,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })
    );
    mosaic.rotation.x = -Math.PI / 2;
    mosaic.position.set(0, 0.095, 12);
    this.scene.add(mosaic);

    const zebraMat = new THREE.MeshBasicMaterial({
      color: 0xf4eee0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const chowks: [number, number][] = [
      [0, 12],
      [68, 12],
      [136, 12],
      [-88, 12],
      [68, -56],
      [136, -56],
      [-88, -56],
      [0, 82],
      [68, 82],
      [136, -126],
    ];
    const zebraMatrices: THREE.Matrix4[] = [];
    for (const [cx, cz] of chowks) {
      for (let s = -2; s <= 2; s++) {
        for (const dz of [-6.8, 6.8]) {
          const mat = new THREE.Matrix4();
          _vecA.set(cx + s * 1.35, 0.105, cz + dz);
          _quat.setFromEuler(_euler.set(-Math.PI / 2, 0, 0));
          _scale.set(1, 1, 1);
          mat.compose(_vecA, _quat, _scale);
          zebraMatrices.push(mat);
        }
        for (const dx of [-6.8, 6.8]) {
          const mat = new THREE.Matrix4();
          _vecA.set(cx + dx, 0.105, cz + s * 1.35);
          _quat.setFromEuler(_euler.set(-Math.PI / 2, 0, Math.PI / 2));
          _scale.set(1, 1, 1);
          mat.compose(_vecA, _quat, _scale);
          zebraMatrices.push(mat);
        }
      }
    }
    const zebraMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.65, 2.2), zebraMat, zebraMatrices.length);
    for (let i = 0; i < zebraMatrices.length; i++) {
      zebraMesh.setMatrixAt(i, zebraMatrices[i]);
    }
    zebraMesh.instanceMatrix.needsUpdate = true;
    zebraMesh.computeBoundingSphere();
    this.scene.add(zebraMesh);
  }

  private buildLandmarks(): void {
    // 1. Shaniwar Wada
    const wada = createShaniwarWada(this.textures);
    wada.group.position.set(0, 0, -24);
    this.scene.add(wada.group);
    this.flags.push(...wada.flags);

    // 2. Dagdusheth Halwai Ganpati Mandir
    const dagdusheth = createDagdushethTemple(this.textures);
    dagdusheth.position.set(34, 0, 38);
    this.scene.add(dagdusheth);

    // 3. Aga Khan Palace
    const palace = createAgaKhanPalace(this.textures);
    palace.position.set(102, 0, -40);
    this.scene.add(palace);

    // 4. Fergusson College Gate
    const fcGate = createFcCollegeGate(this.textures);
    fcGate.position.set(-114, 0, 12);
    this.scene.add(fcGate);

    // 5. Parvati Hill Temple
    const parvati = createParvatiTemple();
    parvati.position.set(-130, PARVATI_HILL.height - 0.15, 46);
    this.scene.add(parvati);

    // 6. Pune Railway Station & Camp
    const station = createRailwayStation(this.textures);
    station.position.set(104, 0, 50);
    this.scene.add(station);

    // 7. Koregaon Park & Osho Garden Pavilion
    const osho = createOshoPavilion(this.textures);
    osho.position.set(174, 0, -104);
    this.scene.add(osho);

    // 8. Swargate Bus Depot & Parked PMPML Buses
    const depot = createSwargateDepot(this.textures);
    depot.position.set(33, 0, 118);
    this.scene.add(depot);

    // 9. Sarasbaug Lotus Pond Island Temple
    const sarasbaug = createSarasbaugIslandTemple();
    sarasbaug.position.set(SARASBAUG.x, 0, SARASBAUG.z);
    this.scene.add(sarasbaug);

    // 10. Hinjewadi IT Park Reflective Glass Towers
    for (const t of IT_TOWERS) {
      const tower = createGlassTower(t.w, t.d, t.h, t.glassColor, t.accentColor);
      tower.position.set(t.x, 0, t.z);
      this.scene.add(tower);
    }

    // 11. Sinhagad Fort Overlook Stronghold (aligned directly to Sinhagad colliders)
    const sinhagad = createSinhagadFort(this.textures);
    sinhagad.group.position.set(-148, SINHAGAD_HILL.height - 0.15, 141);
    this.scene.add(sinhagad.group);
    this.flags.push(sinhagad.flag);

    // 12. Pataleshwar Cave Temple
    const pataleshwar = createPataleshwarCave(this.textures);
    pataleshwar.position.set(-71, 0, -8);
    this.scene.add(pataleshwar);

    // 13. Lal Mahal Red Palace
    const lalMahal = createLalMahal(this.textures);
    lalMahal.position.set(47, 0, -72);
    this.scene.add(lalMahal);

    // 14. Vishrambaug Wada Teak Mansion
    const vishrambaug = createVishrambaugWada(this.textures);
    vishrambaug.position.set(21, 0, 58);
    this.scene.add(vishrambaug);

    // 15. Katraj Lake & Heritage Arch
    const katraj = createKatrajLake(this.textures);
    katraj.position.set(66, 0, 186);
    this.scene.add(katraj);

    // 16. Nehru Cricket Maidan Stadium
    const cricket = createCricketMaidan(this.textures);
    cricket.position.set(186, 0, 118);
    this.scene.add(cricket);

    // 17. Empress Botanical Big Garden
    const garden = createBigGarden(this.textures);
    garden.position.set(196, 0, -22);
    this.scene.add(garden);

    // 18. Pune Heritage School Campus
    const school = createHeritageSchool(this.textures);
    school.position.set(-117, 0, -194);
    this.scene.add(school);

    // 19. Shivajinagar Main Bus Stand
    const mainBusStand = createMainBusStand(this.textures);
    mainBusStand.position.set(36, 0, -188);
    this.scene.add(mainBusStand);

    // 20. Katraj Zoo Park
    const zoo = createZooPark(this.textures);
    zoo.position.set(186, 0, 182);
    this.scene.add(zoo);

    // 21. Pune Lohegaon Airport
    const airport = createPuneAirport(this.textures);
    airport.position.set(184, 0, -242);
    this.scene.add(airport);

    // 22. Deccan Kirana & Grocery Store
    const grocery = createGroceryStore(this.textures);
    grocery.position.set(-130, 0, -26);
    this.scene.add(grocery);

    // 23. MG City Super Market
    const superMarket = createSuperMarket(this.textures);
    superMarket.position.set(204, 0, 46);
    this.scene.add(superMarket);

    // 24. Chakan Auto Big Factory
    const factory = createBigFactory(this.textures);
    factory.position.set(-186, 0, -252);
    this.scene.add(factory);
  }

  private buildCityBuildingsAndProps(): void {
    // Traditional Pune Wadas & Camp Arcades
    for (const block of WADA_BLOCKS) {
      this.scene.add(createWadaHouse(block, this.textures));
    }

    // Ornate Heritage Street Lamp Posts (fluted base + shaft + curved arm + lantern hood + glowing bulb + twilight pool!)
    const poleMat = new THREE.MeshStandardMaterial({
      color: 0x1e2429,
      roughness: 0.38,
      metalness: 0.78,
      envMapIntensity: 1.3,
    });
    this.lampBulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff5d6,
      emissive: 0xffbf52,
      emissiveIntensity: 0.35,
      roughness: 0.2,
    });
    this.lampPoolMat = new THREE.MeshBasicMaterial({
      map: this.textures.particleGlow,
      color: 0xffcf78,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const lampGeo = createHeritageLampPostGeometry(this.isLowMemoryMobile);
    const hoodGeo = createHeritageLampHoodGeometry(this.isLowMemoryMobile);
    const bulbGeo = new THREE.SphereGeometry(0.24, this.isLowMemoryMobile ? 7 : 10, this.isLowMemoryMobile ? 6 : 8);
    const poolGeo = new THREE.PlaneGeometry(7.5, 7.5);
    poolGeo.rotateX(-Math.PI / 2);

    const lamps = new THREE.InstancedMesh(lampGeo, poleMat, LAMP_POLES.length);
    const hoods = new THREE.InstancedMesh(hoodGeo, poleMat, LAMP_POLES.length);
    const bulbs = new THREE.InstancedMesh(bulbGeo, this.lampBulbMat, LAMP_POLES.length);
    const pools = new THREE.InstancedMesh(poolGeo, this.lampPoolMat, LAMP_POLES.length);
    _quat.identity();
    _scale.set(1, 1, 1);

    for (let i = 0; i < LAMP_POLES.length; i++) {
      const p = LAMP_POLES[i];
      const py = groundHeightAt(p.x, p.z);
      _vecA.set(p.x, py, p.z);
      _mat4.compose(_vecA, _quat, _scale);
      lamps.setMatrixAt(i, _mat4);

      _vecA.set(p.x, py + 5.56, p.z);
      _mat4.compose(_vecA, _quat, _scale);
      hoods.setMatrixAt(i, _mat4);

      _vecA.set(p.x, py + 5.38, p.z);
      _mat4.compose(_vecA, _quat, _scale);
      bulbs.setMatrixAt(i, _mat4);

      _vecA.set(p.x, py + 0.12, p.z);
      _mat4.compose(_vecA, _quat, _scale);
      pools.setMatrixAt(i, _mat4);
    }
    for (const m of [lamps, hoods, bulbs, pools]) {
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    }
    this.scene.add(lamps, hoods, bulbs, pools);

    // Emissive Traffic Signal Stanchions (HDR bloom lenses!)
    const sigRedMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xff2222, emissiveIntensity: 3.6 });
    const sigAmberMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xffaa00, emissiveIntensity: 2.8 });
    const sigGreenMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22ff66, emissiveIntensity: 3.6 });
    const signalCorners: [number, number][] = [
      [8.4, 2.2],
      [-8.4, 21.8],
      [76.8, 2.2],
      [59.2, 21.8],
      [-79.2, 2.2],
    ];
    for (let i = 0; i < signalCorners.length; i++) {
      const [sx, sz] = signalCorners[i];
      const sg = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 4.6, 8), poleMat);
      post.position.y = 2.3;
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.25, 0.36), poleMat);
      box.position.y = 4.6;
      const rLens = new THREE.Mesh(new THREE.CircleGeometry(0.12, 10), i % 2 === 0 ? sigGreenMat : sigRedMat);
      rLens.position.set(0, 4.96, 0.19);
      const aLens = new THREE.Mesh(new THREE.CircleGeometry(0.12, 10), sigAmberMat);
      aLens.position.set(0, 4.6, 0.19);
      const gLens = new THREE.Mesh(new THREE.CircleGeometry(0.12, 10), i % 2 === 0 ? sigRedMat : sigGreenMat);
      gLens.position.set(0, 4.24, 0.19);
      sg.add(post, box, rLens, aLens, gLens);
      sg.position.set(sx, 0, sz);
      this.scene.add(sg);
    }

    // PMPML City Bus Shelters along safe roadside sidewalks (clear of driving lanes & colliders!)
    const shelterRoofMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.48, metalness: 0.25 });
    const shelterGlassMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.42,
      roughness: 0.12,
      metalness: 0.5,
    });
    const benchWoodMat = new THREE.MeshStandardMaterial({ color: 0x8d5b34, roughness: 0.8 });
    const shelterSpots: { x: number; z: number; rotY: number }[] = [
      { x: 38, z: 22.5, rotY: 0 },
      { x: 96, z: 2.0, rotY: Math.PI },
      { x: -78.2, z: -36, rotY: Math.PI / 2 },
      { x: 58.2, z: -92, rotY: -Math.PI / 2 },
      { x: 145.8, z: -32, rotY: Math.PI / 2 },
      { x: -138.2, z: -98, rotY: Math.PI / 2 },
    ];
    const shelterRoofGeo = createCurvedShelterRoofGeometry(5.2, 2.35);
    for (const bs of shelterSpots) {
      const bg = new THREE.Group();
      const slab = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.14, 1.9), poleMat);
      slab.position.y = 0.07;
      for (const px of [-2.1, 2.1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.45, 6), poleMat);
        leg.position.set(px, 1.25, -0.75);
        bg.add(leg);
      }
      const backGlass = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.55, 0.08), shelterGlassMat);
      backGlass.position.set(0, 1.35, -0.78);
      const roof = new THREE.Mesh(shelterRoofGeo, shelterRoofMat);
      roof.position.set(0, 2.48, -0.05);
      roof.castShadow = true;
      const bench = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 0.48), benchWoodMat);
      bench.position.set(0, 0.52, -0.4);
      bg.add(slab, backGlass, roof, bench);
      bg.position.set(bs.x, 0, bs.z);
      bg.rotation.y = bs.rotY;
      this.scene.add(bg);
    }

    // Authentic Pune Roadside Chai Tapris (wooden counter + tarpaulin canopy + brass kettle!)
    const tapriCounterMat = new THREE.MeshStandardMaterial({ color: 0x7c4a26, roughness: 0.85 });
    const tapriBlueMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.82 });
    const tapriOrangeMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.82 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a036, roughness: 0.3, metalness: 0.82 });
    const tapriSpots: { x: number; z: number; rotY: number; orange?: boolean }[] = [
      { x: 16.5, z: 22.8, rotY: 0, orange: true },
      { x: -16.5, z: 22.8, rotY: 0 },
      { x: 78.2, z: -20, rotY: -Math.PI / 2, orange: true },
      { x: -78.2, z: 36, rotY: Math.PI / 2 },
      { x: 126.2, z: -84, rotY: -Math.PI / 2, orange: true },
    ];
    const kettleGeo = createChaiKettleGeometry();
    for (const tp of tapriSpots) {
      const tg = new THREE.Group();
      const counter = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 0.9), tapriCounterMat);
      counter.position.y = 0.5;
      counter.castShadow = true;
      for (const px of [-1.0, 1.0]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.3, 5), tapriCounterMat);
        p.position.set(px, 1.15, -0.35);
        tg.add(p);
      }
      const tarp = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 1.65), tp.orange ? tapriOrangeMat : tapriBlueMat);
      tarp.position.set(0, 2.28, 0.05);
      tarp.rotation.x = 0.22;
      const kettle = new THREE.Mesh(kettleGeo, brassMat);
      kettle.position.set(-0.55, 1.0, 0.0);
      const stool = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.42, 0.36), tapriCounterMat);
      stool.position.set(0.2, 0.21, 0.85);
      tg.add(counter, tarp, kettle, stool);
      tg.position.set(tp.x, 0, tp.z);
      tg.rotation.y = tp.rotY;
      this.scene.add(tg);
    }

    // Instanced lathe-turned sandstone planter urns + carved shrubs at major Pune chowks
    const planterBoxMat = new THREE.MeshStandardMaterial({ color: 0xd0c2ae, roughness: 0.86 });
    const planterLeafMat = new THREE.MeshStandardMaterial({ color: 0x3b7a3d, roughness: 0.85 });
    const planterCoords: [number, number][] = [
      [-12, 23], [12, 23], [-12, 1], [12, 1],
      [57, 23], [79, 23], [57, 1], [79, 1],
      [125, 23], [147, 23], [-77, 23], [-99, 23],
      [-77, 1], [-99, 1], [125, -45], [147, -45],
    ];
    const urnGeo = createPlanterUrnGeometry(this.isLowMemoryMobile);
    const shrubTopGeo = createOrganicCanopyGeometry(0.56, true);
    const pUrns = new THREE.InstancedMesh(urnGeo, planterBoxMat, planterCoords.length);
    const pLeaves = new THREE.InstancedMesh(shrubTopGeo, planterLeafMat, planterCoords.length * 2);
    const leafTints = [0x3d7b38, 0x4f8e3d, 0x2f682f];
    for (let i = 0; i < planterCoords.length; i++) {
      const [px, pz] = planterCoords[i];
      const py = groundHeightAt(px, pz);
      _vecA.set(px, py, pz);
      _quat.identity();
      _scale.set(1.18, 1.12, 1.18);
      _mat4.compose(_vecA, _quat, _scale);
      pUrns.setMatrixAt(i, _mat4);

      _vecA.set(px, py + 0.86, pz);
      _scale.set(0.95, 1.05, 0.95);
      _quat.setFromEuler(_euler.set(0, i * 0.9, 0));
      _mat4.compose(_vecA, _quat, _scale);
      pLeaves.setMatrixAt(i * 2, _mat4);
      pLeaves.setColorAt(i * 2, _color.setHex(leafTints[i % leafTints.length]));

      _vecA.set(px + 0.14, py + 1.18, pz - 0.1);
      _scale.set(0.68, 0.72, 0.68);
      _quat.setFromEuler(_euler.set(0, i * 1.4, 0));
      _mat4.compose(_vecA, _quat, _scale);
      pLeaves.setMatrixAt(i * 2 + 1, _mat4);
      pLeaves.setColorAt(i * 2 + 1, _color.setHex(leafTints[(i + 1) % leafTints.length]));
    }
    pUrns.instanceMatrix.needsUpdate = true;
    pUrns.computeBoundingSphere();
    pLeaves.instanceMatrix.needsUpdate = true;
    if (pLeaves.instanceColor) pLeaves.instanceColor.needsUpdate = true;
    pLeaves.computeBoundingSphere();
    this.scene.add(pUrns, pLeaves);

    // Carved Deccan Basalt Heritage Bollards framing Shaniwar Wada plaza (clear of central entrance!)
    const bollardCoords: [number, number][] = [];
    for (let bx = -13.5; bx <= -6.8; bx += 2.2) bollardCoords.push([bx, -0.3]);
    for (let bx = 6.8; bx <= 13.5; bx += 2.2) bollardCoords.push([bx, -0.3]);
    const bollardGeo = createBasaltBollardGeometry(this.isLowMemoryMobile);
    const bollardMat = new THREE.MeshStandardMaterial({ color: 0x5c554f, roughness: 0.88, metalness: 0.08 });
    const bollards = new THREE.InstancedMesh(bollardGeo, bollardMat, bollardCoords.length);
    _quat.identity();
    _scale.set(1, 1, 1);
    for (let i = 0; i < bollardCoords.length; i++) {
      const [bx, bz] = bollardCoords[i];
      _vecA.set(bx, groundHeightAt(bx, bz), bz);
      _mat4.compose(_vecA, _quat, _scale);
      bollards.setMatrixAt(i, _mat4);
    }
    bollards.instanceMatrix.needsUpdate = true;
    bollards.computeBoundingSphere();
    this.scene.add(bollards);

    // Animated ambient soaring birds circling high over Pune valley
    const birdMat = new THREE.MeshStandardMaterial({ color: 0x26211e, roughness: 0.7 });
    const wingGeo = new THREE.BoxGeometry(0.65, 0.05, 0.22);
    for (let i = 0; i < 14; i++) {
      const bg = new THREE.Group();
      const wingL = new THREE.Mesh(wingGeo, birdMat);
      wingL.position.x = -0.32;
      const wingR = new THREE.Mesh(wingGeo, birdMat);
      wingR.position.x = 0.32;
      bg.add(wingL, wingR);
      this.scene.add(bg);
      this.birds.push({
        group: bg,
        wingL,
        wingR,
        cx: (i % 3 === 0 ? -52 : i % 3 === 1 ? 0 : 100) + ((i * 19) % 40) - 20,
        cz: ((i * 37) % 160) - 80,
        r: 22 + (i % 5) * 9,
        y: 26 + (i % 4) * 5.5,
        speed: 0.22 + (i % 4) * 0.05,
        phase: i * 1.37,
      });
    }

    // Warm sunlit airborne dust & pollen motes drifting smoothly through the city (desktop/flagship)
    if (!this.isLowMemoryMobile) {
      const dustCount = 220;
      const dustPositions = new Float32Array(dustCount * 3);
      this.dustBasePos = new Float32Array(dustCount * 3);
      for (let i = 0; i < dustCount; i++) {
        const x = (Math.random() - 0.5) * 440;
        const y = 1.6 + Math.random() * 14;
        const z = (Math.random() - 0.5) * 440;
        dustPositions[i * 3] = x;
        dustPositions[i * 3 + 1] = y;
        dustPositions[i * 3 + 2] = z;
        this.dustBasePos[i * 3] = x;
        this.dustBasePos[i * 3 + 1] = y;
        this.dustBasePos[i * 3 + 2] = z;
      }
      const dustGeo = new THREE.BufferGeometry();
      dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
      const dustMat = new THREE.PointsMaterial({
        size: 0.55,
        map: this.textures.particleGlow,
        color: 0xffe8b8,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      this.dustPoints = new THREE.Points(dustGeo, dustMat);
      this.scene.add(this.dustPoints);
    }
  }

  private buildRainTreeGroves(): void {
    const allTrees: { x: number; z: number; scale: number }[] = [...CITY_TREES];

    // Dense Sahyadri outer mountain groves framing the expanded 700m city valley
    const outerCount = this.isLowMemoryMobile ? 60 : 160;
    for (let i = 0; i < outerCount; i++) {
      const a = (i / outerCount) * Math.PI * 2 + (i % 4) * 0.03;
      const r = WORLD_RADIUS + 12 + (i % 5) * 18;
      allTrees.push({
        x: Math.cos(a) * r,
        z: Math.sin(a) * r,
        scale: 1.75 + (i % 5) * 0.35,
      });
    }

    // Procedural flared root-buttress rain-tree trunks + curved spreading boughs + sculpted canopies
    const trunkGeo = createFlaredTreeTrunkGeometry(this.isLowMemoryMobile);
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.barkMap,
      roughness: 0.94,
    });
    if (!this.isLowMemoryMobile) {
      trunkMat.normalMap = this.textures.barkNormal;
      trunkMat.normalScale = new THREE.Vector2(1.8, 1.8);
    }
    const branchGeo = createTreeBranchGeometry(this.isLowMemoryMobile);
    const canopyGeo = createOrganicCanopyGeometry(2.75, this.isLowMemoryMobile);
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, allTrees.length);
    const branches = new THREE.InstancedMesh(branchGeo, trunkMat, allTrees.length * 3);
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, allTrees.length);
    const canopiesTop = new THREE.InstancedMesh(canopyGeo, canopyMat, allTrees.length);

    const greens = [0x3d6e32, 0x4b7f36, 0x35612e, 0x5a863a, 0x467a31];
    const barkTints = [0xffffff, 0xe8ded2, 0xf2e9dc];
    for (let i = 0; i < allTrees.length; i++) {
      const { x: tx, z: tz, scale: sc } = allTrees[i];
      const ty = groundHeightAt(tx, tz);
      const yaw = i * 1.1;

      // Bottom-pivoted flared trunk seated cleanly on groundHeightAt
      _scale.set(sc, sc, sc);
      _quat.setFromEuler(_euler.set(0, yaw, 0));
      _vecA.set(tx, ty - 0.08 * sc, tz);
      _mat4.compose(_vecA, _quat, _scale);
      trunks.setMatrixAt(i, _mat4);
      trunks.setColorAt(i, _color.setHex(barkTints[i % barkTints.length]));

      // 3 sweeping curved umbrella boughs radiating from crown collar
      for (let b = 0; b < 3; b++) {
        const bAngle = yaw + b * ((Math.PI * 2) / 3) + (i % 3) * 0.22;
        _quat.setFromEuler(_euler.set(0, bAngle, 0));
        _vecA.set(tx, ty + 3.05 * sc, tz);
        _scale.set(sc * 0.92, sc * 0.88, sc * 0.92);
        _mat4.compose(_vecA, _quat, _scale);
        branches.setMatrixAt(i * 3 + b, _mat4);
      }

      // Main spreading sculpted rain-tree canopy
      _quat.setFromEuler(_euler.set(0, yaw + 0.4, 0));
      _scale.set(sc * 1.32, sc * 0.82, sc * 1.24);
      _vecA.set(tx, ty + 4.45 * sc, tz);
      _mat4.compose(_vecA, _quat, _scale);
      canopies.setMatrixAt(i, _mat4);
      canopies.setColorAt(i, _color.setHex(greens[i % greens.length]));

      // Asymmetric upper foliage crown catching morning sunlight
      _quat.setFromEuler(_euler.set(0, yaw + 2.1, 0));
      _scale.set(sc * 0.88, sc * 0.68, sc * 0.86);
      _vecA.set(tx + 0.62 * sc, ty + 5.25 * sc, tz - 0.42 * sc);
      _mat4.compose(_vecA, _quat, _scale);
      canopiesTop.setMatrixAt(i, _mat4);
      canopiesTop.setColorAt(i, _color.setHex(greens[(i + 2) % greens.length]));
    }
    trunks.instanceMatrix.needsUpdate = true;
    branches.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    canopiesTop.instanceMatrix.needsUpdate = true;
    if (trunks.instanceColor) trunks.instanceColor.needsUpdate = true;
    if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
    if (canopiesTop.instanceColor) canopiesTop.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    branches.computeBoundingSphere();
    canopies.computeBoundingSphere();
    canopiesTop.computeBoundingSphere();
    this.scene.add(trunks, branches, canopies, canopiesTop);

    // Sahyadri Deccan basalt rock outcrops ringing the outer valley foothills
    const rockCount = this.isLowMemoryMobile ? 36 : 72;
    const rockGeo = createBasaltRockGeometry();
    const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94, metalness: 0.04 });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    const rockColors = [0x6f665d, 0x5d554d, 0x7c7268, 0x675f57];
    for (let i = 0; i < rockCount; i++) {
      const a = (i / rockCount) * Math.PI * 2 + (i % 3) * 0.05;
      const r = WORLD_RADIUS + 8 + (i % 4) * 10;
      const rx = Math.cos(a) * r;
      const rz = Math.sin(a) * r;
      const ry = groundHeightAt(rx, rz);
      const rs = 1.6 + (i % 5) * 0.85;
      _vecA.set(rx, ry - 0.15, rz);
      _quat.setFromEuler(_euler.set((i % 3) * 0.08, i * 1.37, (i % 2) * 0.06));
      _scale.set(rs * 1.25, rs * 0.85, rs * 1.05);
      _mat4.compose(_vecA, _quat, _scale);
      rocks.setMatrixAt(i, _mat4);
      rocks.setColorAt(i, _color.setHex(rockColors[i % rockColors.length]));
    }
    rocks.instanceMatrix.needsUpdate = true;
    if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
    rocks.computeBoundingSphere();
    this.scene.add(rocks);

    if (this.isLowMemoryMobile) {
      // Solid low-poly bushes on PowerVR/budget mobile (avoids alphaTest discard killing TBDR HSR!)
      const bushGeo = new THREE.DodecahedronGeometry(0.68, 0);
      const bushMat = new THREE.MeshStandardMaterial({ color: 0x457933, roughness: 0.88 });
      const bushes = new THREE.InstancedMesh(bushGeo, bushMat, CITY_TREES.length);
      for (let i = 0; i < CITY_TREES.length; i++) {
        const t = CITY_TREES[i];
        const ty = groundHeightAt(t.x, t.z);
        _scale.set(1.15, 0.72, 1.15);
        _vecA.set(t.x + 0.9, ty + 0.42, t.z + 0.5);
        _quat.setFromEuler(_euler.set(0, i * 0.7, 0));
        _mat4.compose(_vecA, _quat, _scale);
        bushes.setMatrixAt(i, _mat4);
      }
      bushes.instanceMatrix.needsUpdate = true;
      bushes.computeBoundingSphere();
      this.scene.add(bushes);
    } else {
      // Alpha-mapped serrated leaf cutout shrubs around city tree trunks (alphaTest!)
      const shrubCardGeo = new THREE.PlaneGeometry(2.2, 1.5);
      const shrubMat = new THREE.MeshStandardMaterial({
        color: 0x4c8236,
        alphaMap: this.textures.foliageAlpha,
        alphaTest: 0.45,
        side: THREE.DoubleSide,
        roughness: 0.82,
      });
      const shrubCount = CITY_TREES.length * 2;
      const shrubs = new THREE.InstancedMesh(shrubCardGeo, shrubMat, shrubCount);
      for (let i = 0; i < CITY_TREES.length; i++) {
        const t = CITY_TREES[i];
        const ty = groundHeightAt(t.x, t.z);
        _scale.set(1, 1, 1);
        _vecA.set(t.x + 0.9, ty + 0.65, t.z + 0.5);
        _quat.setFromEuler(_euler.set(0, i * 0.7, 0));
        _mat4.compose(_vecA, _quat, _scale);
        shrubs.setMatrixAt(i * 2, _mat4);
        _quat.setFromEuler(_euler.set(0, i * 0.7 + Math.PI * 0.5, 0));
        _mat4.compose(_vecA, _quat, _scale);
        shrubs.setMatrixAt(i * 2 + 1, _mat4);
      }
      shrubs.instanceMatrix.needsUpdate = true;
      shrubs.computeBoundingSphere();
      this.scene.add(shrubs);
    }
  }

  private buildPickupsAndBeacons(): void {
    for (const lm of LANDMARKS) {
      const b = createBeacon(lm.accent, lm.radius);
      const y = groundHeightAt(lm.x, lm.z);
      b.group.position.set(lm.x, y, lm.z);
      this.scene.add(b.group);
      this.landmarkBeacons.set(lm.id, { id: lm.id, ...b });
    }

    for (const spot of CHAI_SPOTS) {
      const mesh = createChaiPickup();
      const baseY = groundHeightAt(spot.x, spot.z) + 0.85;
      mesh.position.set(spot.x, baseY, spot.z);
      this.scene.add(mesh);
      this.chais.push({ id: spot.id, mesh, x: spot.x, z: spot.z, baseY, respawnTimer: 0 });
    }

    this.pickupBeacon = createBeacon('#22c55e', 4.6);
    this.scene.add(this.pickupBeacon.group);

    this.destBeacon = createBeacon('#f59e0b', 6.0);
    this.destBeacon.group.visible = false;
    this.scene.add(this.destBeacon.group);
  }

  private createVehicleRig(kind: VehicleKind, includeDriver = true): PlayerVehicleRig {
    switch (kind) {
      case 'scooter':
        return createScooter(this.textures, { includeDriver });
      case 'taxi':
        return createPuneTaxi(this.textures, { includeDriver });
      case 'motorcycle':
        return createRoyalEnfieldMotorcycle(this.textures, { includeDriver });
      case 'sportscar':
        return createSportsCar(this.textures, { includeDriver });
      case 'luxury_sedan':
        return createLuxurySedan(this.textures, { includeDriver });
      case 'luxury_suv':
        return createLuxurySuv(this.textures, { includeDriver });
      case 'tractor':
        return createTractor(this.textures, { includeDriver });
      case 'tempo':
        return createPickupTempo(this.textures, { includeDriver });
      case 'bus':
        return createDrivablePmpmlBus(this.textures, { includeDriver });
      case 'airport_cart':
        return createAirportCart(this.textures, { includeDriver });
      case 'auto':
      default:
        return createAutoRickshaw(this.textures, { includeDriver });
    }
  }

  private buildPlayerAndTraffic(): void {
    this.drivableVehicles.clear();
    for (const spawn of PARKED_VEHICLES) {
      const rig = this.createVehicleRig(spawn.kind, true);
      enforceVehiclePbrStandards(rig.group, !this.isLowMemoryMobile);
      const state = createInitialVehicle(spawn.x, spawn.z, spawn.heading);
      rig.group.position.set(state.x, state.y, state.z);
      rig.group.rotation.y = state.heading;
      if (rig.driverRig) {
        rig.driverRig.group.visible = spawn.kind === this.activeVehicleKind;
      }
      this.scene.add(rig.group);
      this.drivableVehicles.set(spawn.kind, {
        kind: spawn.kind,
        label: spawn.label,
        rig,
        state,
      });
    }

    const activeEntry = this.drivableVehicles.get(this.activeVehicleKind)!;
    this.vehicle = activeEntry.state;
    this.playerRig = activeEntry.rig;

    this.walkerRig = createPlayerCharacter({
      height: 1.72,
      seated: false,
      includeShadow: true,
      textures: this.textures,
    });
    this.walkerRig.group.visible = false;
    this.walkerRig.group.position.set(this.walker.x, this.walker.y, this.walker.z);
    this.scene.add(this.walkerRig.group);

    TRAFFIC_LANES.forEach((lane, laneIndex) => {
      const count = lane.kind === 'bus' ? 1 : 2;
      for (let i = 0; i < count; i++) {
        const model =
          lane.kind === 'bus'
            ? createPmpmlBus(this.textures)
            : lane.kind === 'scooter'
            ? createScooter(this.textures, { bodyColor: 0x0f766e, includeDriver: true })
            : lane.kind === 'taxi'
            ? createPuneTaxi(this.textures, { includeDriver: true })
            : createAutoRickshaw(this.textures, { bodyColor: 0xe6a800 });
        const grp = model.group;
        enforceVehiclePbrStandards(grp, !this.isLowMemoryMobile);
        this.scene.add(grp);
        this.traffic.push({
          group: grp,
          wheels: model.wheels,
          laneIndex,
          distance: i * 68 + laneIndex * 29,
          speed: lane.speed,
          kind: lane.kind,
          x: 0,
          z: 0,
          hornYieldTimer: 0,
        });
      }
    });
  }

  private buildParticlePool(): void {
    const cap = 120;
    const geo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(geo, mat, cap);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;

    for (let i = 0; i < cap; i++) {
      this.particles.push({
        active: false,
        life: 0,
        maxLife: 1,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 0,
        gravity: 9.8,
        color: 0xffffff,
      });
      _scale.set(0, 0, 0);
      _vecA.set(0, -50, 0);
      _quat.identity();
      _mat4.compose(_vecA, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _color.setHex(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.particleMesh);

    // GPU-driven vertex-shader particles for radial footstep water-drop rings & rear tire spray!
    this.gpuParticles = new GpuParticleSystem(this.isLowMemoryMobile ? 220 : 768);
    this.gpuParticles.setPixelRatio(this.renderer.getPixelRatio());
    this.scene.add(this.gpuParticles.points);
  }

  private spawnBurst(x: number, y: number, z: number, count: number, colorHex: number, speed = 5): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particles.length;
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.4 + Math.random() * 0.7);
      p.active = true;
      p.life = 0;
      p.maxLife = 0.45 + Math.random() * 0.5;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = Math.cos(a) * s;
      p.vy = 2.0 + Math.random() * (speed * 0.9);
      p.vz = Math.sin(a) * s;
      p.size = 0.7 + Math.random() * 0.75;
      p.gravity = 9.5;
      p.color = colorHex;
    }
  }

  private spawnTrail(x: number, y: number, z: number, colorHex: number, size = 0.85, vy = 1.1): void {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % this.particles.length;
    p.active = true;
    p.life = 0;
    p.maxLife = 0.36;
    p.x = x + (Math.random() - 0.5) * 0.4;
    p.y = y;
    p.z = z + (Math.random() - 0.5) * 0.4;
    p.vx = (Math.random() - 0.5) * 1.2;
    p.vy = vy;
    p.vz = (Math.random() - 0.5) * 1.2;
    p.size = size;
    p.gravity = -1.2;
    p.color = colorHex;
  }

  private updateParticles(dt: number): void {
    let anyChanged = false;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyChanged = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _scale.set(0, 0, 0);
        _vecA.set(0, -50, 0);
        _quat.identity();
        _mat4.compose(_vecA, _quat, _scale);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const t = 1 - p.life / p.maxLife;
      const s = p.size * t;
      _scale.set(s, s, s);
      _vecA.set(p.x, p.y, p.z);
      _quat.setFromEuler(_euler.set(p.life * 4, p.life * 3, 0));
      _mat4.compose(_vecA, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _color.setHex(p.color));
    }
    if (anyChanged) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private readInput(): VehicleInput {
    const up = this.keys.has('KeyW') || this.keys.has('ArrowUp');
    const down = this.keys.has('KeyS') || this.keys.has('ArrowDown');
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight');
    const driftKey = this.keys.has('Space');
    const boostKey = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

    const throttle = this.touchInput.throttle ?? (up && !down ? 1 : down && !up ? -1 : 0);
    const steer = this.touchInput.steer ?? (left && !right ? 1 : right && !left ? -1 : 0);
    const drift = this.touchInput.drift ?? driftKey;
    const brake = this.touchInput.brake ?? false;
    const boost = this.touchInput.boost ?? boostKey;
    const joyX = this.touchInput.joyX ?? (right && !left ? 1 : left && !right ? -1 : 0);
    const joyY = this.touchInput.joyY ?? (up && !down ? 1 : down && !up ? -1 : 0);
    const jump = this.pendingJump || (this.playerMode === 'walking' && driftKey);
    this.pendingJump = false;
    const crouch = this.touchInput.crouch ?? this.crouchToggle;
    return { throttle, steer, drift, brake, boost, joyX, joyY, jump, crouch };
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }

    if (this.run.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        this.startGame(true);
      }
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.run.phase === 'playing' || this.run.phase === 'paused') {
        this.togglePause();
      }
      return;
    }

    if (!e.repeat) {
      if (code === 'KeyM') this.toggleMute();
      else if (code === 'KeyT') this.toggleTimeOfDay();
      else if (code === 'KeyC') this.toggleCameraMode();
      else if (code === 'KeyF' && this.run.phase === 'playing') this.toggleWalkMode();
      else if (code === 'KeyV' && this.run.phase === 'playing') this.switchVehicle();
      else if (code === 'KeyL' && this.run.phase === 'playing') this.toggleHeadlights();
      else if (code === 'KeyZ' && this.run.phase === 'playing') this.toggleMinimapZoom();
      else if (code === 'KeyH' && this.run.phase === 'playing') this.honk();
      else if (code === 'KeyE' && this.run.phase === 'playing') this.triggerInteract();
      else if ((code === 'ControlLeft' || code === 'KeyQ') && this.run.phase === 'playing' && this.playerMode === 'walking') {
        this.toggleCrouch();
      } else if (code === 'KeyR' && (this.run.phase === 'playing' || this.run.phase === 'paused')) {
        this.restartGame();
      }
    }

    this.audio.unlock();
    this.keys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.touchInput = {};
    this.activePointers.clear();
    this.lastPinchDist = 0;
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      this.renderer.domElement.setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic events
    }
    if (this.activePointers.size === 2) {
      const pts = Array.from(this.activePointers.values());
      this.lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const prev = this.activePointers.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    prev.x = e.clientX;
    prev.y = e.clientY;

    if (this.run.phase !== 'playing') return;

    if (this.activePointers.size === 1) {
      const dYaw = -dx * 0.0075;
      this.orbitPitch = Math.max(0.04, Math.min(1.05, this.orbitPitch + dy * 0.0055));
      if (this.playerMode === 'walking') {
        this.walkOrbitYaw = normalizeAngle(this.walkOrbitYaw + dYaw);
      } else {
        this.orbitYawOffset = normalizeAngle(this.orbitYawOffset + dYaw);
        this.orbitIdleTimer = 4.5;
      }
    } else if (this.activePointers.size === 2) {
      const pts = Array.from(this.activePointers.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (this.lastPinchDist > 10 && dist > 10) {
        const ratio = dist / this.lastPinchDist;
        this.orbitDistScale = Math.max(0.55, Math.min(1.9, this.orbitDistScale / ratio));
      }
      this.lastPinchDist = dist;
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    this.activePointers.delete(e.pointerId);
    if (this.activePointers.size < 2) {
      this.lastPinchDist = 0;
    }
  };

  private handleWheel = (e: WheelEvent): void => {
    if (this.run.phase !== 'playing') return;
    e.preventDefault();
    this.orbitDistScale = Math.max(0.55, Math.min(1.9, this.orbitDistScale + e.deltaY * 0.0008));
  };

  private renderScene(): void {
    if (this.postPipeline && !this.isSoftwareGl) {
      const p = TIME_PRESETS[this.timeOfDay];
      const sunDir = _vecB.set(this.currentSunPos[0], this.currentSunPos[1], this.currentSunPos[2]).normalize();
      const heroX = this.playerMode === 'walking' ? this.walker.x : this.vehicle.x;
      const heroY = (this.playerMode === 'walking' ? this.walker.y : this.vehicle.y) + 1.0;
      const heroZ = this.playerMode === 'walking' ? this.walker.z : this.vehicle.z;
      const speedRatio =
        this.playerMode === 'walking'
          ? Math.min(1, Math.abs(this.walker.speed) / 10)
          : Math.min(1, Math.abs(this.vehicle.speed) / 28);
      this.postPipeline.renderFrame({
        sunWorldDir: sunDir,
        sunColor: _color.set(p.sunColor),
        volumetricStrength: this.timeOfDay === 'morning' ? 0.56 : this.timeOfDay === 'golden' ? 0.42 : 0.14,
        bloomStrength: p.lampsOn ? 0.42 : 0.28,
        exposure: p.exposure,
        heroWorldPos: _vecA.set(heroX, heroY, heroZ),
        heroRadiusUv: this.playerMode === 'walking' ? 0.13 : 0.19,
        motionStrength: 0.26 + speedRatio * 0.52,
        hiddenDuringMirror: [...this.roadMeshes, this.brakeGlowDecal],
        enablePlanarMirror: true,
        onMirrorUpdated: (mirrorMatrix) => {
          this.roadReflectionUniforms.uMirrorMatrix.value.copy(mirrorMatrix);
        },
      });
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const maxDpr = this.isSoftwareGl ? 1 : this.isLowTierGpu ? 0.85 : this.isLowMemoryMobile ? 1.0 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h);
    this.gpuParticles?.setPixelRatio(dpr);
    this.postPipeline?.resize(w, h);
    this.renderScene();
  };

  private stepSimulation(dt: number): void {
    this.elapsedClock += dt;
    if (this.bumpCooldown > 0) this.bumpCooldown -= dt;

    if (this.skyMat) {
      this.skyMat.uniforms.uTime.value = this.elapsedClock;
    }
    for (let i = 0; i < this.flags.length; i++) {
      this.flags[i].rotation.y = Math.sin(this.elapsedClock * 3.1 + i) * 0.24;
    }
    if (this.riverMat) {
      this.riverMat.roughness = 0.12 + Math.sin(this.elapsedClock * 1.8) * 0.03;
      this.textures.waterNormal.offset.x = (this.elapsedClock * 0.018) % 1;
      this.textures.waterNormal.offset.y = (this.elapsedClock * 0.042) % 1;
    }
    for (let i = 0; i < this.birds.length; i++) {
      const b = this.birds[i];
      const ang = this.elapsedClock * b.speed + b.phase;
      b.group.position.set(b.cx + Math.cos(ang) * b.r, b.y + Math.sin(this.elapsedClock * 1.3 + b.phase) * 1.2, b.cz + Math.sin(ang) * b.r);
      b.group.rotation.y = -ang;
      const flap = Math.sin(this.elapsedClock * 7.2 + b.phase * 2.0) * 0.42;
      b.wingL.rotation.z = flap;
      b.wingR.rotation.z = -flap;
    }
    if (this.dustPoints && this.dustBasePos) {
      const posAttr = this.dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] = this.dustBasePos[i] + Math.sin(this.elapsedClock * 0.4 + i) * 2.2;
        arr[i + 1] = this.dustBasePos[i + 1] + Math.cos(this.elapsedClock * 0.65 + i) * 0.8;
      }
      posAttr.needsUpdate = true;
    }

    // AI traffic along loops with solid player separation (zero clipping into buses/autos)
    for (const agent of this.traffic) {
      const lane = TRAFFIC_LANES[agent.laneIndex];
      const slowFactor = agent.hornYieldTimer > 0 ? 0.25 : 1;
      if (agent.hornYieldTimer > 0) agent.hornYieldTimer -= dt;
      agent.distance += agent.speed * slowFactor * dt;
      const sample = sampleTrafficLoop(lane.points, agent.distance);
      agent.x = sample.x;
      agent.z = sample.z;
      const y = groundHeightAt(sample.x, sample.z);
      agent.group.position.set(sample.x, y, sample.z);
      agent.group.rotation.y = sample.heading;
      for (const w of agent.wheels) {
        w.rotation.x -= agent.speed * slowFactor * dt * 2.2;
      }

      if (this.run.phase === 'playing') {
        const minDist =
          agent.kind === 'bus' ? 3.8 : agent.kind === 'taxi' ? 2.6 : agent.kind === 'scooter' ? 1.85 : 2.3;
        const dx = this.vehicle.x - agent.x;
        const dz = this.vehicle.z - agent.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.001 && dist < minDist) {
          const nx = dx / dist;
          const nz = dz / dist;
          const push = minDist - dist;
          this.vehicle.x += nx * push;
          this.vehicle.z += nz * push;
          const vn = this.vehicle.vx * nx + this.vehicle.vz * nz;
          if (vn < 0) {
            this.vehicle.vx -= vn * nx;
            this.vehicle.vz -= vn * nz;
          }
          if (this.bumpCooldown <= 0) {
            this.bumpCooldown = 0.25;
            const impact = Math.abs(vn) + 3;
            this.trauma = Math.min(1, this.trauma + 0.35);
            this.audio.playBump(impact);
            this.spawnBurst(this.vehicle.x - nx, this.vehicle.y + 0.9, this.vehicle.z - nz, 8, 0xfde047, 5);
          }
        }
      }
    }

    for (const c of this.chais) {
      if (c.respawnTimer > 0) {
        c.respawnTimer -= dt;
        if (c.respawnTimer <= 0) c.mesh.visible = true;
      } else {
        c.mesh.rotation.y = this.elapsedClock * 1.9 + c.x * 0.1;
        c.mesh.position.y = c.baseY + Math.sin(this.elapsedClock * 2.8 + c.z) * 0.18;
      }
    }

    for (const b of this.landmarkBeacons.values()) {
      const discovered = this.run.stamps.has(b.id);
      b.group.visible = !discovered;
      if (!discovered) {
        b.ring.scale.setScalar(1 + Math.sin(this.elapsedClock * 2.6) * 0.07);
        b.column.rotation.y = this.elapsedClock * 0.8;
      }
    }

    const pickup = PICKUP_SPOTS[this.run.currentPickupIndex];
    if (!this.run.activeMission && this.run.phase === 'playing') {
      this.pickupBeacon.group.visible = true;
      this.pickupBeacon.group.position.set(pickup.x, groundHeightAt(pickup.x, pickup.z), pickup.z);
      this.pickupBeacon.ring.scale.setScalar(1 + Math.sin(this.elapsedClock * 3.5) * 0.09);
      this.destBeacon.group.visible = false;
    } else if (this.run.activeMission && this.run.phase === 'playing') {
      this.pickupBeacon.group.visible = false;
      this.destBeacon.group.visible = true;
      this.destBeacon.group.position.set(
        this.run.activeMission.destX,
        groundHeightAt(this.run.activeMission.destX, this.run.activeMission.destZ),
        this.run.activeMission.destZ
      );
      this.destBeacon.ring.scale.setScalar(1 + Math.sin(this.elapsedClock * 4.2) * 0.12);
    } else {
      this.pickupBeacon.group.visible = false;
      this.destBeacon.group.visible = false;
    }

    if (this.run.phase === 'playing') {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer -= dt;
      } else {
        const input = this.readInput();
        const isWalking = this.playerMode === 'walking';

        if (isWalking) {
          stepWalker(this.walker, input, dt, undefined, this.walkOrbitYaw);
          // Solid separation against all parked drivable vehicles
          for (const entry of this.drivableVehicles.values()) {
            const minD = VEHICLE_SPECS[entry.kind].radius + 0.52;
            const dx = this.walker.x - entry.state.x;
            const dz = this.walker.z - entry.state.z;
            const d = Math.hypot(dx, dz);
            if (d > 0.001 && d < minD) {
              this.walker.x += (dx / d) * (minD - d);
              this.walker.z += (dz / d) * (minD - d);
              if (this.walker.grounded) {
                this.walker.y = groundHeightAt(this.walker.x, this.walker.z);
              }
            }
          }

          // Realistic human gait biomechanics: smooth speed blend, swing knee tuck, heel-strike/toe-off ankle pitch, pelvic vault & counter-rotation
          this.walkerRig.torsoMesh.scale.y = 1 + Math.sin(this.elapsedClock * 2.0) * 0.013;
          const absWalkSpeed = Math.abs(this.walker.speed);
          const targetWalk = this.walker.grounded && absWalkSpeed > 0.25 ? Math.min(1, absWalkSpeed / 3.8) : 0;
          const targetCrouch = this.walker.crouching ? 1 : 0;
          const blendLerp = 1 - Math.exp(-11 * dt);
          this.walkBlend += (targetWalk - this.walkBlend) * blendLerp;
          this.crouchBlend += (targetCrouch - this.crouchBlend) * blendLerp;

          const wf = this.walkBlend;
          const cf = this.crouchBlend;
          const sprintFactor = Math.max(0, Math.min(1, (absWalkSpeed - 4.6) / 3.8)) * wf * (1 - cf);
          const crouchDrop = cf * -0.14;
          const relax = 1 - Math.exp(-12 * dt);

          if (!this.walker.grounded) {
            this.walkerRig.hipsGroup.rotation.x += (0 - this.walkerRig.hipsGroup.rotation.x) * relax;
            this.walkerRig.hipsGroup.rotation.y += (0 - this.walkerRig.hipsGroup.rotation.y) * relax;
            this.walkerRig.hipsGroup.rotation.z += (0 - this.walkerRig.hipsGroup.rotation.z) * relax;
            this.walkerRig.spineGroup.rotation.x += (0.16 - this.walkerRig.spineGroup.rotation.x) * relax;
            this.walkerRig.spineGroup.rotation.y += (0 - this.walkerRig.spineGroup.rotation.y) * relax;
            this.walkerRig.spineGroup.rotation.z += (0 - this.walkerRig.spineGroup.rotation.z) * relax;
            this.walkerRig.headGroup.rotation.x += (-0.12 - this.walkerRig.headGroup.rotation.x) * relax;
            this.walkerRig.leftLeg.rotation.x += (-0.58 - this.walkerRig.leftLeg.rotation.x) * relax;
            this.walkerRig.rightLeg.rotation.x += (0.28 - this.walkerRig.rightLeg.rotation.x) * relax;
            this.walkerRig.leftShin.rotation.x += (0.96 - this.walkerRig.leftShin.rotation.x) * relax;
            this.walkerRig.rightShin.rotation.x += (0.36 - this.walkerRig.rightShin.rotation.x) * relax;
            this.walkerRig.leftFoot.rotation.x += (0.22 - this.walkerRig.leftFoot.rotation.x) * relax;
            this.walkerRig.rightFoot.rotation.x += (0.28 - this.walkerRig.rightFoot.rotation.x) * relax;
            this.walkerRig.leftArm.rotation.x += (-0.92 - this.walkerRig.leftArm.rotation.x) * relax;
            this.walkerRig.rightArm.rotation.x += (-0.58 - this.walkerRig.rightArm.rotation.x) * relax;
            this.walkerRig.leftArm.rotation.z += (-0.18 - this.walkerRig.leftArm.rotation.z) * relax;
            this.walkerRig.rightArm.rotation.z += (0.18 - this.walkerRig.rightArm.rotation.z) * relax;
            this.walkerRig.leftForearm.rotation.x += (-0.45 - this.walkerRig.leftForearm.rotation.x) * relax;
            this.walkerRig.rightForearm.rotation.x += (-0.52 - this.walkerRig.rightForearm.rotation.x) * relax;
            this.walkerRig.bodyGroup.position.y += (0.04 - this.walkerRig.bodyGroup.position.y) * relax;
          } else {
            const pL = this.walker.stridePhase;
            const pR = pL + Math.PI;
            const dirSign = this.walker.speed < -0.1 ? -1 : 1;

            const hipAmp = (0.48 + sprintFactor * 0.28) * (1 - cf * 0.34);
            const kneeSwingAmp = 0.72 + sprintFactor * 0.34;
            const armAmp = 0.44 + sprintFactor * 0.42;

            // Idle relaxed contrapposto baseline
            const idleLeftHip = cf ? -0.68 : -0.05;
            const idleRightHip = cf ? -0.62 : 0.04;
            const idleLeftKnee = cf ? 1.24 : 0.08;
            const idleRightKnee = cf ? 1.18 : 0.03;
            const idleSpineX = cf ? 0.36 : 0.02 + Math.sin(this.elapsedClock * 2.0) * 0.01;
            const idleSpineY = cf ? 0 : 0.045;
            const idleSpineZ = cf ? 0 : -0.018;
            const idleHipY = cf ? 0 : -0.045;
            const idleHipZ = cf ? 0 : 0.022;
            const idleHeadX = cf ? -0.26 : -0.015;
            const idleHeadY = cf ? 0 : Math.sin(this.elapsedClock * 0.65) * 0.05;
            const idleArmL = -0.05 + Math.sin(this.elapsedClock * 1.5) * 0.022;
            const idleArmR = -0.05 - Math.sin(this.elapsedClock * 1.5) * 0.022;
            const idleForearm = cf ? -0.44 : -0.25;

            // Active walk / sprint gait components (a=0 swing clearance, pi/2 heel strike, pi mid-stance, 3pi/2 toe-off)
            const walkLeftHip = -hipAmp * Math.sin(pL) * dirSign - 0.04 - cf * 0.66;
            const walkRightHip = -hipAmp * Math.sin(pR) * dirSign - 0.04 - cf * 0.66;

            const walkLeftKnee =
              0.08 +
              cf * 1.18 +
              Math.max(0, Math.cos(pL * dirSign + 0.32)) * kneeSwingAmp +
              Math.max(0, -Math.cos(pL)) * 0.12;
            const walkRightKnee =
              0.08 +
              cf * 1.18 +
              Math.max(0, Math.cos(pR * dirSign + 0.32)) * kneeSwingAmp +
              Math.max(0, -Math.cos(pR)) * 0.12;

            // Ankle pitch: heel-strike dorsiflexion (toes up < 0), toe-off push (down > 0), swing clearance
            const walkLeftFoot =
              -Math.sin(pL) * dirSign * (0.28 + sprintFactor * 0.12) -
              Math.max(0, Math.cos(pL * dirSign + 0.3)) * 0.12;
            const walkRightFoot =
              -Math.sin(pR) * dirSign * (0.28 + sprintFactor * 0.12) -
              Math.max(0, Math.cos(pR * dirSign + 0.3)) * 0.12;

            // Opposite arm-leg counter-swing with natural elbow follow-through lag
            const walkLeftArm = armAmp * Math.sin(pL) * dirSign - 0.04;
            const walkRightArm = armAmp * Math.sin(pR) * dirSign - 0.04;
            const walkLeftForearm =
              -0.24 - cf * 0.22 - Math.max(0, -Math.sin(pL * dirSign - 0.35)) * (0.34 + sprintFactor * 0.44);
            const walkRightForearm =
              -0.24 - cf * 0.22 - Math.max(0, -Math.sin(pR * dirSign - 0.35)) * (0.34 + sprintFactor * 0.44);

            // Pelvis twists toward swinging leg while upper torso counter-rotates & leans smoothly into stride
            const walkHipY = Math.sin(pL) * (0.075 + sprintFactor * 0.04);
            const walkHipZ = Math.cos(pL) * 0.036;
            const walkSpineX = cf * 0.34 + 0.065 + sprintFactor * 0.14;
            const walkSpineY = -Math.sin(pL) * (0.11 + sprintFactor * 0.055);
            const walkSpineZ = -Math.cos(pL) * 0.024;
            const walkHeadX = -(walkSpineX * 0.72);
            const walkHeadY = Math.sin(pL) * 0.032;

            // Vertical COM vaults up over mid-stance (cos(2*phase) = +1) & drops softly at heel strike
            const walkBodyY = crouchDrop + (Math.cos(2 * pL) - 0.18) * (0.022 + sprintFactor * 0.02);

            this.walkerRig.hipsGroup.rotation.x = cf * 0.04 * wf;
            this.walkerRig.hipsGroup.rotation.y = idleHipY + (walkHipY - idleHipY) * wf;
            this.walkerRig.hipsGroup.rotation.z = idleHipZ + (walkHipZ - idleHipZ) * wf;
            this.walkerRig.spineGroup.rotation.x = idleSpineX + (walkSpineX - idleSpineX) * wf;
            this.walkerRig.spineGroup.rotation.y = idleSpineY + (walkSpineY - idleSpineY) * wf;
            this.walkerRig.spineGroup.rotation.z = idleSpineZ + (walkSpineZ - idleSpineZ) * wf;
            this.walkerRig.headGroup.rotation.x = idleHeadX + (walkHeadX - idleHeadX) * wf;
            this.walkerRig.headGroup.rotation.y = idleHeadY + (walkHeadY - idleHeadY) * wf;

            this.walkerRig.leftLeg.rotation.x = idleLeftHip + (walkLeftHip - idleLeftHip) * wf;
            this.walkerRig.rightLeg.rotation.x = idleRightHip + (walkRightHip - idleRightHip) * wf;
            this.walkerRig.leftShin.rotation.x = idleLeftKnee + (walkLeftKnee - idleLeftKnee) * wf;
            this.walkerRig.rightShin.rotation.x = idleRightKnee + (walkRightKnee - idleRightKnee) * wf;
            this.walkerRig.leftFoot.rotation.x = walkLeftFoot * wf;
            this.walkerRig.rightFoot.rotation.x = walkRightFoot * wf;

            this.walkerRig.leftArm.rotation.x = idleArmL + (walkLeftArm - idleArmL) * wf;
            this.walkerRig.rightArm.rotation.x = idleArmR + (walkRightArm - idleArmR) * wf;
            this.walkerRig.leftArm.rotation.z = -0.135 + sprintFactor * 0.045;
            this.walkerRig.rightArm.rotation.z = 0.135 - sprintFactor * 0.045;
            this.walkerRig.leftForearm.rotation.x = idleForearm + (walkLeftForearm - idleForearm) * wf;
            this.walkerRig.rightForearm.rotation.x = idleForearm + (walkRightForearm - idleForearm) * wf;
            this.walkerRig.bodyGroup.position.y = crouchDrop + (walkBodyY - crouchDrop) * wf;
          }
          const visualWalkerY = Math.max(this.walker.y, getVisualRoadSurfaceY(this.walker.x, this.walker.z));
          this.walkerRig.group.position.set(this.walker.x, visualWalkerY, this.walker.z);
          this.walkerRig.group.rotation.y = this.walker.heading;

          // Emit GPU radial ring of water drops on every foot strike!
          if (this.walker.grounded && absWalkSpeed > 0.65 && this.gpuParticles) {
            const halfIndex = Math.floor((this.walker.stridePhase + Math.PI * 0.5) / Math.PI);
            if (halfIndex !== this.lastFootHalfIndex) {
              this.lastFootHalfIndex = halfIndex;
              const isLeft = Math.abs(halfIndex % 2) === 0;
              const sideX = Math.cos(this.walker.heading) * (isLeft ? -0.17 : 0.17);
              const sideZ = -Math.sin(this.walker.heading) * (isLeft ? -0.17 : 0.17);
              const sprint = absWalkSpeed > 4.6;
              this.gpuParticles.emitFootstepRing(
                this.walker.x + sideX,
                visualWalkerY + 0.02,
                this.walker.z + sideZ,
                this.elapsedClock,
                sprint
              );
            }
          }
        } else {
          const stepRes = stepVehicle(this.vehicle, input, dt, undefined, this.activeVehicleKind);

          // Solid vehicle-to-vehicle separation against other parked drivable vehicles
          const activeR = VEHICLE_SPECS[this.activeVehicleKind].radius;
          for (const entry of this.drivableVehicles.values()) {
            if (entry.kind === this.activeVehicleKind) continue;
            const minD = activeR + VEHICLE_SPECS[entry.kind].radius;
            const dx = this.vehicle.x - entry.state.x;
            const dz = this.vehicle.z - entry.state.z;
            const d = Math.hypot(dx, dz);
            if (d > 0.001 && d < minD) {
              const nx = dx / d;
              const nz = dz / d;
              this.vehicle.x += nx * (minD - d);
              this.vehicle.z += nz * (minD - d);
              const vn = this.vehicle.vx * nx + this.vehicle.vz * nz;
              if (vn < 0) {
                this.vehicle.vx -= vn * nx;
                this.vehicle.vz -= vn * nz;
              }
            }
          }

          if (stepRes.impactSpeed > 4.2 && this.bumpCooldown <= 0) {
            this.bumpCooldown = 0.22;
            this.trauma = Math.min(1, this.trauma + Math.min(0.55, stepRes.impactSpeed * 0.025));
            if (stepRes.impactSpeed > 13) this.hitstopTimer = 0.035;
            this.audio.playBump(stepRes.impactSpeed);
            const sparkColor = stepRes.hitMaterial === 'metal' ? 0xfde047 : 0xe8c391;
            this.spawnBurst(this.vehicle.x, this.vehicle.y + 0.9, this.vehicle.z, 9, sparkColor, 4.2);
          }

          if (this.vehicle.drifting && Math.random() < 0.7) {
            const bx = this.vehicle.x + Math.sin(this.vehicle.heading) * 1.1;
            const bz = this.vehicle.z + Math.cos(this.vehicle.heading) * 1.1;
            this.spawnTrail(bx, this.vehicle.y + 0.2, bz, 0xe6ddd0, 0.9, 1.3);
          }
          if (this.vehicle.boosting && Math.random() < 0.85) {
            const bx = this.vehicle.x + Math.sin(this.vehicle.heading) * 1.5;
            const bz = this.vehicle.z + Math.cos(this.vehicle.heading) * 1.5;
            this.spawnTrail(bx, this.vehicle.y + 0.45, bz, 0xff9f1c, 0.7, 0.6);
          }
        }

        const actorX = isWalking ? this.walker.x : this.vehicle.x;
        const actorZ = isWalking ? this.walker.z : this.vehicle.z;

        for (const c of this.chais) {
          if (c.respawnTimer > 0) continue;
          if (Math.hypot(actorX - c.x, actorZ - c.z) < 2.8) {
            c.respawnTimer = 18;
            c.mesh.visible = false;
            this.vehicle.boostFuel = Math.min(100, this.vehicle.boostFuel + 42);
            this.run.score += 35;
            if (this.run.score > this.run.bestScore) {
              this.run.bestScore = this.run.score;
              saveBestScore(this.run.bestScore);
            }
            this.audio.playChaiPickup();
            triggerHaptic('light');
            this.spawnBurst(c.x, c.baseY, c.z, 12, 0xf5b800, 5.5);
            pushToast(this.run, 'Cutting Chai!', '+42% Boost · +₹35', 'chai', 1.8);
          }
        }

        for (const lm of LANDMARKS) {
          if (this.run.stamps.has(lm.id)) continue;
          if (Math.hypot(actorX - lm.x, actorZ - lm.z) < lm.radius) {
            if (claimLandmarkStamp(this.run, lm)) {
              saveBestScore(this.run.bestScore);
              this.audio.playLandmarkFanfare();
              triggerHaptic('medium');
              this.trauma = Math.min(1, this.trauma + 0.28);
              this.spawnBurst(lm.x, groundHeightAt(lm.x, lm.z) + 1.5, lm.z, 26, 0xf97316, 9);
              this.spawnBurst(lm.x, groundHeightAt(lm.x, lm.z) + 1.5, lm.z, 16, 0xfde047, 7);
              if ((this.run.phase as GamePhase) === 'victory') {
                document.body.dataset.state = 'gameover';
              }
              this.pushSnapshot(true);
            }
          }
        }

        if (!this.run.activeMission) {
          if (Math.hypot(actorX - pickup.x, actorZ - pickup.z) < 4.8) {
            startExpressMission(this.run, this.run.currentPickupIndex, Math.floor(this.elapsedClock));
            this.audio.playChaiPickup();
            this.spawnBurst(pickup.x, groundHeightAt(pickup.x, pickup.z) + 1.2, pickup.z, 14, 0x22c55e, 6);
            this.pushSnapshot(true);
          }
        } else {
          if (
            Math.hypot(
              actorX - this.run.activeMission.destX,
              actorZ - this.run.activeMission.destZ
            ) < 6.8
          ) {
            completeActiveMission(this.run);
            saveBestScore(this.run.bestScore);
            this.audio.playRideComplete();
            triggerHaptic('medium');
            this.spawnBurst(actorX, groundHeightAt(actorX, actorZ) + 1.4, actorZ, 22, 0xf5b800, 8);
            this.pushSnapshot(true);
          }
        }

        tickRunTimers(this.run, dt);
        this.audio.updateContinuous(
          isWalking ? 0 : Math.min(1, Math.abs(this.vehicle.speed) / 27),
          !isWalking && this.vehicle.drifting,
          !isWalking && this.vehicle.boosting,
          !isWalking
        );
      }
    } else {
      this.audio.updateContinuous(0, false, false, false);
    }

    const braking =
      Boolean(this.touchInput.brake) ||
      (this.touchInput.throttle ?? 0) < 0 ||
      this.keys.has('KeyS') ||
      this.keys.has('ArrowDown') ||
      this.vehicle.drifting;
    for (const entry of this.drivableVehicles.values()) {
      const s = entry.state;
      const r = entry.rig;
      const isActive = entry.kind === this.activeVehicleKind;
      r.group.position.set(s.x, s.y, s.z);
      r.group.rotation.y = s.heading;
      r.bodyTilt.rotation.x = s.pitch;
      r.bodyTilt.rotation.z = s.roll;
      r.frontFork.rotation.y = s.steerAngle;
      if (r.driverRig) {
        r.driverRig.spineGroup.rotation.y = -s.steerAngle * 0.18;
        r.driverRig.spineGroup.rotation.z = s.roll * 0.32;
        r.driverRig.headGroup.rotation.y = s.steerAngle * 0.45;
        r.driverRig.bodyGroup.rotation.z = s.roll * 0.42;
        r.driverRig.torsoMesh.scale.y = 1 + Math.sin(this.elapsedClock * 2.0) * 0.014;
      }
      for (const w of r.wheels) {
        w.rotation.x = -s.wheelSpin;
      }
      r.boostGlowMat.opacity =
        isActive && this.playerMode === 'driving' && s.boosting
          ? 0.72 + Math.sin(this.elapsedClock * 35) * 0.2
          : 0;
      r.tailLightMat.emissiveIntensity =
        isActive && this.playerMode === 'driving' && braking ? 4.2 : 0.55;
    }

    // Brake light red glow lighting the asphalt road behind the active vehicle!
    const activeBrake = this.playerMode === 'driving' && braking;
    const fxB = -Math.sin(this.vehicle.heading);
    const fzB = -Math.cos(this.vehicle.heading);
    const rearOff =
      this.activeVehicleKind === 'bus' ? 4.1 :
      this.activeVehicleKind === 'luxury_sedan' || this.activeVehicleKind === 'luxury_suv' ? 2.7 :
      this.activeVehicleKind === 'sportscar' || this.activeVehicleKind === 'tempo' ? 2.4 :
      this.activeVehicleKind === 'tractor' ? 1.55 : 1.75;
    const brx = this.vehicle.x - fxB * rearOff;
    const brz = this.vehicle.z - fzB * rearOff;
    if (this.brakeRoadLight) {
      this.brakeRoadLight.position.set(brx, this.vehicle.y + 0.72, brz);
      this.brakeRoadLight.intensity = activeBrake ? 9.5 : 0;
    }
    this.brakeGlowDecal.position.set(brx - fxB * 1.4, Math.max(this.vehicle.y, getVisualRoadSurfaceY(brx, brz)) + 0.04, brz - fzB * 1.4);
    this.brakeGlowDecal.rotation.y = this.vehicle.heading;
    this.brakeGlowMat.opacity = activeBrake ? 0.52 : 0;

    // Emit GPU rear tire spray mist plumes while driving over damp asphalt!
    if (this.playerMode === 'driving' && this.gpuParticles && Math.abs(this.vehicle.speed) > 3.2) {
      this.tireSprayAccum += dt;
      const sprayInterval = this.isLowMemoryMobile ? 0.075 : 0.04;
      if (this.tireSprayAccum >= sprayInterval) {
        this.tireSprayAccum = 0;
        const rx = Math.cos(this.vehicle.heading);
        const rz = -Math.sin(this.vehicle.heading);
        const wheelHalf =
          this.activeVehicleKind === 'bus' ? 1.05 :
          this.activeVehicleKind === 'tractor' ? 0.92 :
          this.activeVehicleKind === 'luxury_sedan' || this.activeVehicleKind === 'luxury_suv' ? 0.88 :
          this.activeVehicleKind === 'scooter' || this.activeVehicleKind === 'motorcycle' ? 0.14 : 0.72;
        const roadY = Math.max(this.vehicle.y, getVisualRoadSurfaceY(brx, brz));
        for (const side of [-1, 1]) {
          this.gpuParticles.emitTireSpray(
            brx + rx * side * wheelHalf,
            roadY + 0.08,
            brz + rz * side * wheelHalf,
            fxB,
            fzB,
            Math.abs(this.vehicle.speed),
            this.elapsedClock,
            this.vehicle.drifting
          );
        }
      }
    }
    this.gpuParticles?.update(this.elapsedClock);

    // Update active vehicle headlight beam transform
    this.updateHeadlightVisuals();
    if (this.headlightsOn && this.playerMode === 'driving') {
      const fx = -Math.sin(this.vehicle.heading);
      const fz = -Math.cos(this.vehicle.heading);
      const noseOffset =
        this.activeVehicleKind === 'bus'
          ? 3.85
          : this.activeVehicleKind === 'luxury_sedan' || this.activeVehicleKind === 'luxury_suv'
          ? 2.45
          : this.activeVehicleKind === 'sportscar' || this.activeVehicleKind === 'tempo'
          ? 2.15
          : this.activeVehicleKind === 'tractor'
          ? 1.38
          : 1.55;
      const lampY =
        this.vehicle.y +
        (this.activeVehicleKind === 'bus' || this.activeVehicleKind === 'tractor' ? 1.15 : 0.75);
      const sx = this.vehicle.x + fx * noseOffset;
      const sz = this.vehicle.z + fz * noseOffset;
      this.headlightSpot.position.set(sx, lampY, sz);
      this.headlightTarget.position.set(sx + fx * 22, this.vehicle.y + 0.1, sz + fz * 22);
      this.headlightTarget.updateMatrixWorld();
      this.headlightBeamGroup.position.set(sx, lampY, sz);
      this.headlightBeamGroup.rotation.set(0, this.vehicle.heading, 0);
    }

    this.updateParticles(dt);
    this.updateCamera(dt);
  }

  private updateCamera(dt: number): void {
    if (this.run.phase === 'title') {
      this.titleAngle += dt * 0.14;
      const orbitR = 38;
      const cx = Math.sin(this.titleAngle) * orbitR;
      const cz = -4 + Math.cos(this.titleAngle) * (orbitR * 0.85);
      _vecA.set(cx, 17 + Math.sin(this.titleAngle * 2) * 2.2, cz);
      _vecB.set(0, 3.6, -12);
      const tAlpha = 1 - Math.exp(-2.2 * dt);
      this.camPos.lerp(_vecA, tAlpha);
      this.camLook.lerp(_vecB, tAlpha);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      return;
    }

    if (this.sunLight && !this.isLowTierGpu) {
      const targetX = this.playerMode === 'walking' ? this.walker.x : this.vehicle.x;
      const targetZ = this.playerMode === 'walking' ? this.walker.z : this.vehicle.z;
      const qx = Math.round(targetX / 1.5) * 1.5;
      const qz = Math.round(targetZ / 1.5) * 1.5;
      this.sunLight.target.position.set(qx, 0, qz);
      this.sunLight.position.set(
        qx + this.currentSunPos[0],
        this.currentSunPos[1],
        qz + this.currentSunPos[2]
      );
      this.sunLight.target.updateMatrixWorld();
    }

    // Smooth pitch & pinch zoom across both walking and driving for silky Android touch feel
    const ctrlAlpha = 1 - Math.exp(-11 * dt);
    this.smoothOrbitPitch += (this.orbitPitch - this.smoothOrbitPitch) * ctrlAlpha;
    this.smoothOrbitDistScale += (this.orbitDistScale - this.smoothOrbitDistScale) * ctrlAlpha;

    if (this.playerMode === 'walking') {
      const ceiling = getInteriorCeilingHeight(this.walker.x, this.walker.z);
      if (this.snapCamera) {
        this.smoothWalkYaw = this.walkOrbitYaw;
      } else {
        const yawDelta = normalizeAngle(this.walkOrbitYaw - this.smoothWalkYaw);
        this.smoothWalkYaw = normalizeAngle(this.smoothWalkYaw + yawDelta * (1 - Math.exp(-14 * dt)));
      }
      const yaw = this.smoothWalkYaw;
      const rawDist = this.cameraMode === 'high' ? 8.0 : this.cameraMode === 'hood' ? 3.1 : 4.8;
      const targetDist =
        ceiling !== null ? Math.min(rawDist * this.smoothOrbitDistScale, 3.2) : rawDist * this.smoothOrbitDistScale;
      this.smoothCamDist += (targetDist - this.smoothCamDist) * (this.snapCamera ? 1 : ctrlAlpha);
      const dist = this.smoothCamDist;
      const rawPitch = this.cameraMode === 'high' ? Math.max(this.smoothOrbitPitch, 0.52) : this.smoothOrbitPitch;
      const pitch = ceiling !== null ? Math.min(rawPitch, 0.22) : rawPitch;
      const cosP = Math.cos(pitch);
      const cx = this.walker.x + Math.sin(yaw) * cosP * dist;
      const cz = this.walker.z + Math.cos(yaw) * cosP * dist;
      let cy = Math.max(
        groundHeightAt(cx, cz) + 0.55,
        this.walker.y + 1.15 + Math.sin(pitch) * dist
      );
      if (ceiling !== null) {
        cy = Math.min(cy, this.walker.y + ceiling - 0.48);
      }
      _vecA.set(cx, cy, cz);
      _vecB.set(this.walker.x, this.walker.y + 1.08, this.walker.z);

      if (this.snapCamera) {
        this.camPos.copy(_vecA);
        this.camLook.copy(_vecB);
        this.snapCamera = false;
      } else {
        this.camPos.lerp(_vecA, 1 - Math.exp(-9.5 * dt));
        this.camLook.lerp(_vecB, 1 - Math.exp(-13.5 * dt));
      }
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      return;
    }

    if (this.orbitIdleTimer > 0) {
      this.orbitIdleTimer -= dt;
    } else if (Math.abs(this.vehicle.speed) > 3.5 && Math.abs(this.orbitYawOffset) > 0.001) {
      this.orbitYawOffset *= Math.exp(-2.2 * dt);
    }

    const interiorCeiling = getInteriorCeilingHeight(this.vehicle.x, this.vehicle.z);
    const useHood = this.cameraMode === 'hood' && Math.abs(this.orbitYawOffset) < 0.08;
    if (useHood) {
      this.smoothCamYaw = this.vehicle.heading;
      const fx = -Math.sin(this.vehicle.heading);
      const fz = -Math.cos(this.vehicle.heading);
      _vecA.set(this.vehicle.x + fx * 0.35, this.vehicle.y + 1.85, this.vehicle.z + fz * 0.35);
      _vecB.set(this.vehicle.x + fx * 18, this.vehicle.y + 1.5, this.vehicle.z + fz * 18);
    } else {
      // Shortest-angle sweeping chase yaw so turns & drifts glide smoothly without snapping!
      const isDragging = this.activePointers.size > 0;
      const targetYaw = normalizeAngle(this.vehicle.heading + this.orbitYawOffset);
      if (this.snapCamera) {
        this.smoothCamYaw = targetYaw;
      } else {
        const yawRate = isDragging ? 14 : Math.abs(this.vehicle.speed) > 1.5 ? 6.2 : 4.2;
        const yawDelta = normalizeAngle(targetYaw - this.smoothCamYaw);
        this.smoothCamYaw = normalizeAngle(this.smoothCamYaw + yawDelta * (1 - Math.exp(-yawRate * dt)));
      }
      const yaw = this.smoothCamYaw;
      const vehicleDistPad =
        this.activeVehicleKind === 'bus' ? 4.4 : this.activeVehicleKind === 'tempo' ? 1.4 : 0;
      const baseDist =
        (this.cameraMode === 'high'
          ? 19.5
          : 9.4 + Math.min(2.6, Math.abs(this.vehicle.speed) * 0.08)) + vehicleDistPad;
      const targetDist =
        interiorCeiling !== null
          ? Math.min(baseDist * this.smoothOrbitDistScale, 5.2)
          : baseDist * this.smoothOrbitDistScale;
      this.smoothCamDist += (targetDist - this.smoothCamDist) * (this.snapCamera ? 1 : 1 - Math.exp(-6.5 * dt));
      const dist = this.smoothCamDist;
      const rawPitch = this.cameraMode === 'high' ? Math.max(this.smoothOrbitPitch, 0.62) : this.smoothOrbitPitch;
      const pitch = interiorCeiling !== null ? Math.min(rawPitch, 0.2) : rawPitch;
      const cosP = Math.cos(pitch);
      const cx = this.vehicle.x + Math.sin(yaw) * cosP * dist;
      const cz = this.vehicle.z + Math.cos(yaw) * cosP * dist;
      let cy = Math.max(
        groundHeightAt(cx, cz) + 0.6,
        this.vehicle.y + 1.35 + Math.sin(pitch) * dist
      );
      if (interiorCeiling !== null) {
        cy = Math.min(cy, this.vehicle.y + interiorCeiling - 0.5);
      }
      _vecA.set(cx, cy, cz);
      const lookAhead = Math.abs(this.orbitYawOffset) < 0.25 ? 3.8 + Math.min(2.0, Math.abs(this.vehicle.speed) * 0.06) : 0.4;
      const fx = -Math.sin(yaw);
      const fz = -Math.cos(yaw);
      _vecB.set(this.vehicle.x + fx * lookAhead, this.vehicle.y + 1.35, this.vehicle.z + fz * lookAhead);
    }

    if (this.snapCamera) {
      this.camPos.copy(_vecA);
      this.camLook.copy(_vecB);
      this.snapCamera = false;
    } else {
      // Look target tracks slightly crisper than camera position for cinema-smooth chase framing
      const posAlpha = useHood ? 1 - Math.exp(-18 * dt) : 1 - Math.exp(-7.4 * dt);
      const lookAlpha = useHood ? 1 - Math.exp(-20 * dt) : 1 - Math.exp(-11.2 * dt);
      this.camPos.lerp(_vecA, posAlpha);
      this.camLook.lerp(_vecB, lookAlpha);
    }

    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    const shake = this.trauma * this.trauma;
    const sx = shake > 0.001 ? (Math.random() - 0.5) * shake * 0.8 : 0;
    const sy = shake > 0.001 ? (Math.random() - 0.5) * shake * 0.6 : 0;

    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    this.camera.lookAt(this.camLook);

    const speedFovAdd = Math.min(4.5, Math.abs(this.vehicle.speed) * 0.14);
    const targetFov = this.vehicle.boosting ? 66 : 56 + speedFovAdd;
    if (Math.abs(this.camera.fov - targetFov) > 0.04) {
      this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-5.5 * dt));
      this.camera.updateProjectionMatrix();
    }
  }

  private renderMinimap(): void {
    const canvas = this.minimapCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;

    const isFull = this.minimapZoom === 'full';
    const worldSpan = isFull ? 730 : 176;
    const scale = w / worldSpan;
    const activeX = this.playerMode === 'walking' ? this.walker.x : this.vehicle.x;
    const activeZ = this.playerMode === 'walking' ? this.walker.z : this.vehicle.z;
    const activeHeading = this.playerMode === 'walking' ? this.walker.heading : this.vehicle.heading;
    const centerX = isFull ? 0 : activeX;
    const centerZ = isFull ? 0 : activeZ;
    const toX = (wx: number) => w * 0.5 + (wx - centerX) * scale;
    const toY = (wz: number) => h * 0.5 + (wz - centerZ) * scale;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(28, 22, 17, 0.9)';
    ctx.fillRect(0, 0, w, h);

    // Terrain playable valley disc
    ctx.fillStyle = 'rgba(79, 108, 60, 0.5)';
    ctx.beginPath();
    ctx.arc(toX(0), toY(0), WORLD_RADIUS * scale, 0, Math.PI * 2);
    ctx.fill();

    // Mutha River
    ctx.fillStyle = '#26859b';
    ctx.fillRect(
      toX(RIVER_CENTER_X - RIVER_HALF_WIDTH),
      0,
      Math.max(3, RIVER_HALF_WIDTH * 2 * scale),
      h
    );

    // Roads
    ctx.strokeStyle = 'rgba(225, 215, 200, 0.72)';
    ctx.lineCap = 'round';
    for (const r of ROADS) {
      ctx.lineWidth = Math.max(1.6, r.width * scale * 0.7);
      ctx.beginPath();
      ctx.moveTo(toX(r.x1), toY(r.z1));
      ctx.lineTo(toX(r.x2), toY(r.z2));
      ctx.stroke();
    }

    // 15 Landmarks
    for (const lm of LANDMARKS) {
      const claimed = this.run.stamps.has(lm.id);
      const lx = toX(lm.x);
      const ly = toY(lm.z);
      if (lx < -10 || lx > w + 10 || ly < -10 || ly > h + 10) continue;
      ctx.fillStyle = claimed ? '#78716c' : lm.accent;
      ctx.beginPath();
      ctx.arc(lx, ly, claimed ? 2.6 : 3.8, 0, Math.PI * 2);
      ctx.fill();
      if (!claimed) {
        ctx.strokeStyle = '#fff8eb';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // Active pickup / destination ring
    if (this.run.activeMission) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(toX(this.run.activeMission.destX), toY(this.run.activeMission.destZ), 6, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      const pickup = PICKUP_SPOTS[this.run.currentPickupIndex];
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(toX(pickup.x), toY(pickup.z), 3.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Traffic dots
    ctx.fillStyle = 'rgba(239, 68, 68, 0.78)';
    for (const agent of this.traffic) {
      ctx.fillRect(toX(agent.x) - 1.3, toY(agent.z) - 1.3, 2.6, 2.6);
    }

    // Player chevron
    const px = toX(activeX);
    const py = toY(activeZ);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-activeHeading);
    ctx.fillStyle = '#f4b400';
    ctx.strokeStyle = '#141210';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -6.2);
    ctx.lineTo(4.2, 4.2);
    ctx.lineTo(0, 2.0);
    ctx.lineTo(-4.2, 4.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private pushSnapshot(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastHudPush < 100) return;
    this.lastHudPush = now;

    const pxPos = this.playerMode === 'walking' ? this.walker.x : this.vehicle.x;
    const pzPos = this.playerMode === 'walking' ? this.walker.z : this.vehicle.z;
    const pHeading = this.playerMode === 'walking' ? this.walker.heading : this.vehicle.heading;
    const pSpeed = this.playerMode === 'walking' ? this.walker.speed : this.vehicle.speed;

    let nearestLandmark: GameSnapshot['nearestLandmark'] = null;
    if (this.run.activeMission) {
      const dx = this.run.activeMission.destX - pxPos;
      const dz = this.run.activeMission.destZ - pzPos;
      const dist = Math.hypot(dx, dz);
      const targetHeading = Math.atan2(-dx, -dz);
      nearestLandmark = {
        name: this.run.activeMission.destLandmarkName,
        distance: Math.round(dist),
        angleDelta: normalizeAngle(targetHeading - pHeading),
      };
    } else {
      let bestDist = Infinity;
      for (const lm of LANDMARKS) {
        if (this.run.stamps.has(lm.id)) continue;
        const dx = lm.x - pxPos;
        const dz = lm.z - pzPos;
        const d = Math.hypot(dx, dz);
        if (d < bestDist) {
          bestDist = d;
          const targetHeading = Math.atan2(-dx, -dz);
          nearestLandmark = {
            name: lm.name,
            distance: Math.round(d),
            angleDelta: normalizeAngle(targetHeading - pHeading),
          };
        }
      }
    }

    const pickup = PICKUP_SPOTS[this.run.currentPickupIndex];
    this.onSnapshot({
      phase: this.run.phase,
      score: Math.round(this.run.score),
      bestScore: Math.round(this.run.bestScore),
      stamps: Array.from(this.run.stamps),
      totalStamps: LANDMARKS.length,
      combo: this.run.combo,
      speedKmh: Math.round(Math.abs(pSpeed) * 3.1),
      boostFuel: Math.round(this.vehicle.boostFuel),
      drifting: this.playerMode === 'driving' && this.vehicle.drifting,
      boosting: this.playerMode === 'driving' && this.vehicle.boosting,
      ridesCompleted: this.run.ridesCompleted,
      elapsedTime: this.run.elapsedTime,
      clearTime: this.run.clearTime,
      timeOfDay: this.timeOfDay,
      cameraMode: this.cameraMode,
      muted: this.audio.isMuted(),
      activeMission: this.run.activeMission ? { ...this.run.activeMission } : null,
      nearestLandmark,
      availablePickup: !this.run.activeMission ? { x: pickup.x, z: pickup.z, label: pickup.label } : null,
      toast: this.run.toast ? { ...this.run.toast } : null,
      freeRoamAfterVictory: this.run.freeRoamAfterVictory,
      minimapZoom: this.minimapZoom,
      playerMode: this.playerMode,
      vehicleKind: this.activeVehicleKind,
      crouching: this.playerMode === 'walking' && this.walker.crouching,
      headlightsOn: this.headlightsOn,
      playerX: pxPos,
      playerZ: pzPos,
      playerHeading: pHeading,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextFrame(first = false): void {
    if (this.disposed) return;
    if (this.isSoftwareGl && !first) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = window.requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    if (document.hidden) {
      this.scheduleNextFrame(false);
      return;
    }
    const clampedDt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.smoothDt += (clampedDt - this.smoothDt) * 0.22;
    const dt = this.smoothDt;

    this.stepSimulation(dt);
    this.renderScene();

    const minimapInterval = this.isLowMemoryMobile ? 145 : 90;
    if (now - this.lastMinimapPush >= minimapInterval) {
      this.lastMinimapPush = now;
      this.renderMinimap();
    }
    this.pushSnapshot(false);
    this.scheduleNextFrame(false);
  };

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleBlur);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('pointercancel', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('wheel', this.handleWheel);
    this.audio.dispose();
    this.textures.dispose();
    this.envTex?.dispose();
    this.gpuParticles?.dispose();
    this.postPipeline?.dispose();
    this.dustPoints?.geometry.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

export type { GamePhase };
