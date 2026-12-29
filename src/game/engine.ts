import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { VignetteShader } from 'three/addons/shaders/VignetteShader.js';
import { PuneAudio } from './audio';
import { isNativeMobileApp, triggerHaptic } from './nativeMobile';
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
  createVishrambaugWada,
  createWadaHouse,
  createZooPark,
  type PlayerCharacterRig,
  type PlayerVehicleRig,
} from './models';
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
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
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
    skyTop: '#5ca4e6',
    skyHorizon: '#dfeaf4',
    fog: '#d7e3ee',
    fogNear: 185,
    fogFar: 560,
    sunColor: '#fff4dc',
    sunInt: 2.35,
    sunPos: [140, 160, 90],
    hemiSky: '#b7dafc',
    hemiGround: '#7a7259',
    hemiInt: 1.05,
    exposure: 1.05,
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
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  private isSoftwareGl: boolean;
  private isLowMemoryMobile: boolean;
  private audio = new PuneAudio();

  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private skyMat!: THREE.ShaderMaterial;
  private lampBulbMat!: THREE.MeshStandardMaterial;
  private lampPoolMat!: THREE.MeshBasicMaterial;
  private riverMat!: THREE.MeshStandardMaterial;
  private headlightSpot!: THREE.SpotLight;
  private headlightTarget!: THREE.Object3D;
  private headlightBeamGroup!: THREE.Group;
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
  private currentSunPos: [number, number, number] = [-130, 110, 120];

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
  private run: RunState;
  private timeOfDay: TimeOfDay = 'golden';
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

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param) || '');
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const devMem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
    const hasCoarse =
      window.matchMedia?.('(pointer: coarse)').matches || (navigator.maxTouchPoints ?? 0) > 0;
    this.isLowMemoryMobile =
      isNativeMobileApp() ||
      (typeof devMem === 'number' && devMem <= 4) ||
      hasCoarse;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.03;
    const maxDpr = this.isSoftwareGl ? 1 : this.isLowMemoryMobile ? 1.25 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = this.isLowMemoryMobile
      ? THREE.PCFShadowMap
      : THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.tabIndex = 0;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(56, aspect, 0.25, this.isLowMemoryMobile ? 680 : 950);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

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
      this.composer = new EffectComposer(this.renderer);
      this.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.composer.setSize(w, h);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.22, 0.45, 0.88);
      this.composer.addPass(this.bloomPass);
      const vignettePass = new ShaderPass(VignetteShader);
      vignettePass.uniforms['offset'].value = 1.06;
      vignettePass.uniforms['darkness'].value = 0.42;
      this.composer.addPass(vignettePass);
      this.composer.addPass(new OutputPass());
      this.renderer.compile(this.scene, this.camera);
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
    const skyGeo = new THREE.SphereGeometry(720, 32, 22);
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
          vec3 col = mix(uHorizon, uTop, pow(h, 0.62));

          vec3 sunNorm = normalize(uSunDir);
          float sunAmt = max(dot(dir, sunNorm), 0.0);
          float sunGlow = pow(sunAmt, 10.0) * 0.34 + pow(sunAmt, 110.0) * 0.85;
          float sunDisc = smoothstep(0.9986, 0.99945, sunAmt);
          col += uSunColor * (sunGlow + sunDisc * 1.35);

          // Procedural volumetric-feel cumulus clouds projected across upper sky dome
          if (dir.y > 0.025) {
            vec2 uv = dir.xz / (dir.y + 0.16);
            uv += vec2(uTime * 0.012, uTime * 0.004);
            float n = fbm(uv * 1.55);
            float detail = fbm(uv * 3.8 - vec2(uTime * 0.016, 0.0));
            float density = smoothstep(0.47, 0.78, n * 0.76 + detail * 0.28);
            float horizonFade = smoothstep(0.025, 0.24, dir.y);
            vec3 cloudShade = mix(uTop * 0.78 + uHorizon * 0.22, uCloudTint, 0.55 + 0.45 * pow(sunAmt, 2.0));
            cloudShade += uSunColor * pow(sunAmt, 6.0) * 0.38;
            col = mix(col, cloudShade, density * horizonFade * 0.72);
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.scene.add(new THREE.Mesh(skyGeo, this.skyMat));

    this.hemiLight = new THREE.HemisphereLight(0xa8cbe8, 0x6e573e, 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffd494, 2.65);
    this.sunLight.position.set(-130, 110, 120);
    this.sunLight.castShadow = !this.isSoftwareGl;
    const shadowRes = this.isLowMemoryMobile ? 1024 : 2048;
    this.sunLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.sunLight.shadow.camera.near = 15;
    this.sunLight.shadow.camera.far = 360;
    const d = this.isLowMemoryMobile ? 52 : 66;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.022;
    this.sunLight.shadow.radius = 2.4;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x88b8e6, 0.62);
    this.rimLight.position.set(130, 75, -130);
    this.scene.add(this.rimLight);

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

    // Warm interior point lights inside enterable sanctuaries & wada courtyards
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

  private applyTimeOfDay(tod: TimeOfDay): void {
    const p = TIME_PRESETS[tod];
    this.currentSunPos = p.sunPos;
    this.skyMat.uniforms.uTop.value.set(p.skyTop);
    this.skyMat.uniforms.uHorizon.value.set(p.skyHorizon);
    this.skyMat.uniforms.uSunDir.value.set(p.sunPos[0], p.sunPos[1], p.sunPos[2]).normalize();
    this.skyMat.uniforms.uSunColor.value.set(p.sunColor);
    this.skyMat.uniforms.uCloudTint.value.set(
      tod === 'morning' ? '#ffffff' : tod === 'twilight' ? '#e69b86' : '#fff0d8'
    );
    this.scene.fog = new THREE.Fog(p.fog, p.fogNear, p.fogFar);
    this.scene.background = new THREE.Color(p.fog);
    this.sunLight.color.set(p.sunColor);
    this.sunLight.intensity = p.sunInt;
    this.sunLight.position.set(p.sunPos[0], p.sunPos[1], p.sunPos[2]);
    this.hemiLight.color.set(p.hemiSky);
    this.hemiLight.groundColor.set(p.hemiGround);
    this.hemiLight.intensity = p.hemiInt;
    this.renderer.toneMappingExposure = p.exposure;
    if (this.bloomPass) {
      this.bloomPass.strength = p.lampsOn ? 0.34 : 0.22;
    }
    if (this.lampBulbMat) {
      this.lampBulbMat.emissiveIntensity = p.lampsOn ? 2.8 : 0.35;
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
    const segs = 96;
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

    const terrain = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.textures.grassMap,
        normalMap: this.textures.grassNormal,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughness: 0.92,
        metalness: 0.02,
        envMapIntensity: 0.55,
      })
    );
    terrain.receiveShadow = true;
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
      normalMap: this.textures.waterNormal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.14,
      metalness: 0.44,
      envMapIntensity: 1.65,
    });
    const riverPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(RIVER_HALF_WIDTH * 2 + 1.8, 740),
      this.riverMat
    );
    riverPlane.rotation.x = -Math.PI / 2;
    riverPlane.position.set(RIVER_CENTER_X, -0.58, 0);
    riverPlane.receiveShadow = true;
    this.scene.add(riverPlane);

    // Continuous stone embankment walls — rendered from EXACT same RIVER_WALLS collider array!
    const bankMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.basaltMap,
      normalMap: this.textures.basaltNormal,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughness: 0.86,
    });
    for (const w of RIVER_WALLS) {
      const width = w.maxX - w.minX;
      const len = w.maxZ - w.minZ;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(width, w.height, len), bankMat);
      wall.position.set((w.minX + w.maxX) * 0.5, 0.15, (w.minZ + w.maxZ) * 0.5);
      wall.receiveShadow = true;
      wall.castShadow = true;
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
      normalMap: this.textures.basaltNormal,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughness: 0.84,
    });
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

      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.textures.asphaltMap.clone(),
        normalMap: this.textures.asphaltNormal.clone(),
        normalScale: new THREE.Vector2(0.7, 0.7),
        roughnessMap: this.textures.asphaltRoughness.clone(),
        roughness: 0.96,
        envMapIntensity: 1.05,
      });
      mat.map!.needsUpdate = true;
      mat.map!.repeat.set(1, repY);
      mat.normalMap!.needsUpdate = true;
      mat.normalMap!.repeat.set(1, repY);
      mat.roughnessMap!.needsUpdate = true;
      mat.roughnessMap!.repeat.set(1, repY);

      const road = new THREE.Mesh(new THREE.PlaneGeometry(r.width, len), mat);
      road.rotation.x = -Math.PI / 2;
      road.rotation.z = angle;
      road.position.set((r.x1 + r.x2) * 0.5, isHorizontal ? 0.08 : 0.06, (r.z1 + r.z2) * 0.5);
      road.receiveShadow = true;
      this.scene.add(road);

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

    // Overhead Highway Directional Gantries (high y=6.3m clearance so buses & vehicles pass smoothly beneath!)
    const gantrySteelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.38, metalness: 0.75 });
    const gantryBoardMat = new THREE.MeshStandardMaterial({
      color: 0x047857,
      roughness: 0.42,
      emissive: 0x065f46,
      emissiveIntensity: 0.28,
    });
    const gantryTrimMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xe2e8f0,
      emissiveIntensity: 0.35,
    });
    const gantries: { x: number; z: number; span: number; rotY: number }[] = [
      { x: 46, z: 12, span: 17.5, rotY: Math.PI / 2 },    // Laxmi Rd Eastbound
      { x: -124, z: -126, span: 16.5, rotY: Math.PI / 2 }, // Baner-KP Rd Westbound
      { x: 68, z: -30, span: 16.5, rotY: 0 },              // Station Rd
      { x: -88, z: 54, span: 16.5, rotY: 0 },              // FC Rd South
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
      const sign = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.55, 0.22), gantryBoardMat);
      sign.position.set(0, 6.45, 0);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.14, 0.26), gantryTrimMat);
      stripe.position.set(0, 6.9, 0);
      gg.add(truss, sign, stripe);
      gg.position.set(g.x, 0, g.z);
      gg.rotation.y = g.rotY;
      this.scene.add(gg);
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
      [-88, 12],
    ];
    for (const [cx, cz] of chowks) {
      for (let s = -2; s <= 2; s++) {
        const stripeN = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 2.2), zebraMat);
        stripeN.rotation.x = -Math.PI / 2;
        stripeN.position.set(cx + s * 1.35, 0.105, cz - 6.6);
        this.scene.add(stripeN);

        const stripeS = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 2.2), zebraMat);
        stripeS.rotation.x = -Math.PI / 2;
        stripeS.position.set(cx + s * 1.35, 0.105, cz + 6.6);
        this.scene.add(stripeS);
      }
    }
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

    const baseGeo = new THREE.CylinderGeometry(0.24, 0.32, 0.75, 10);
    const poleGeo = new THREE.CylinderGeometry(0.11, 0.16, 5.2, 8);
    const capGeo = new THREE.ConeGeometry(0.42, 0.36, 8);
    const bulbGeo = new THREE.SphereGeometry(0.28, 10, 8);
    const poolGeo = new THREE.PlaneGeometry(7.5, 7.5);
    poolGeo.rotateX(-Math.PI / 2);

    const bases = new THREE.InstancedMesh(baseGeo, poleMat, LAMP_POLES.length);
    const poles = new THREE.InstancedMesh(poleGeo, poleMat, LAMP_POLES.length);
    const caps = new THREE.InstancedMesh(capGeo, poleMat, LAMP_POLES.length);
    const bulbs = new THREE.InstancedMesh(bulbGeo, this.lampBulbMat, LAMP_POLES.length);
    const pools = new THREE.InstancedMesh(poolGeo, this.lampPoolMat, LAMP_POLES.length);
    _quat.identity();
    _scale.set(1, 1, 1);

    for (let i = 0; i < LAMP_POLES.length; i++) {
      const p = LAMP_POLES[i];
      const py = groundHeightAt(p.x, p.z);
      _vecA.set(p.x, py + 0.38, p.z);
      _mat4.compose(_vecA, _quat, _scale);
      bases.setMatrixAt(i, _mat4);

      _vecA.set(p.x, py + 2.8, p.z);
      _mat4.compose(_vecA, _quat, _scale);
      poles.setMatrixAt(i, _mat4);

      _vecA.set(p.x, py + 5.75, p.z);
      _mat4.compose(_vecA, _quat, _scale);
      caps.setMatrixAt(i, _mat4);

      _vecA.set(p.x, py + 5.45, p.z);
      _mat4.compose(_vecA, _quat, _scale);
      bulbs.setMatrixAt(i, _mat4);

      _vecA.set(p.x, py + 0.12, p.z);
      _mat4.compose(_vecA, _quat, _scale);
      pools.setMatrixAt(i, _mat4);
    }
    for (const m of [bases, poles, caps, bulbs, pools]) {
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    }
    this.scene.add(bases, poles, caps, bulbs, pools);

    // Chowk Traffic Signal Stanchions at major intersection corners
    const sigRedMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.5 });
    const sigAmberMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.9 });
    const sigGreenMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.5 });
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

    // Warm sunlit airborne dust & pollen motes drifting smoothly through the city
    const dustCount = this.isLowMemoryMobile ? 100 : 220;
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

  private buildRainTreeGroves(): void {
    const allTrees: { x: number; z: number; scale: number }[] = [...CITY_TREES];

    // Dense Sahyadri outer mountain groves framing the expanded 700m city valley
    for (let i = 0; i < 160; i++) {
      const a = (i / 160) * Math.PI * 2 + (i % 4) * 0.03;
      const r = WORLD_RADIUS + 12 + (i % 5) * 18;
      allTrees.push({
        x: Math.cos(a) * r,
        z: Math.sin(a) * r,
        scale: 1.75 + (i % 5) * 0.35,
      });
    }

    const trunkGeo = new THREE.CylinderGeometry(0.26, 0.45, 3.8, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c412d, roughness: 0.94 });
    const canopyGeo = new THREE.IcosahedronGeometry(2.7, 1);
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, allTrees.length);
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, allTrees.length);
    const canopiesTop = new THREE.InstancedMesh(canopyGeo, canopyMat, allTrees.length);

    const greens = [0x3d6e32, 0x4b7f36, 0x35612e, 0x5a863a];
    for (let i = 0; i < allTrees.length; i++) {
      const { x: tx, z: tz, scale: sc } = allTrees[i];
      const ty = groundHeightAt(tx, tz);

      _scale.set(sc, sc, sc);
      _quat.setFromEuler(_euler.set(0, i * 1.1, 0));
      _vecA.set(tx, ty + 1.9 * sc, tz);
      _mat4.compose(_vecA, _quat, _scale);
      trunks.setMatrixAt(i, _mat4);

      _scale.set(sc * 1.25, sc * 0.62, sc * 1.25);
      _vecA.set(tx, ty + 4.2 * sc, tz);
      _mat4.compose(_vecA, _quat, _scale);
      canopies.setMatrixAt(i, _mat4);
      canopies.setColorAt(i, _color.setHex(greens[i % greens.length]));

      _scale.set(sc * 0.82, sc * 0.48, sc * 0.82);
      _vecA.set(tx + 0.55 * sc, ty + 5.0 * sc, tz - 0.35 * sc);
      _mat4.compose(_vecA, _quat, _scale);
      canopiesTop.setMatrixAt(i, _mat4);
      canopiesTop.setColorAt(i, _color.setHex(greens[(i + 1) % greens.length]));
    }
    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    canopiesTop.instanceMatrix.needsUpdate = true;
    if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
    if (canopiesTop.instanceColor) canopiesTop.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    canopies.computeBoundingSphere();
    canopiesTop.computeBoundingSphere();
    this.scene.add(trunks, canopies, canopiesTop);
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
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const maxDpr = this.isSoftwareGl ? 1 : this.isLowMemoryMobile ? 1.25 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.composer.setSize(w, h);
    }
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

          // Village character subtle breathing + articulated walk / crouch / jump pose
          this.walkerRig.torsoMesh.scale.y = 1 + Math.sin(this.elapsedClock * 2.0) * 0.015;
          const moving = Math.abs(this.walker.speed) > 0.28;
          const crouchFactor = this.walker.crouching ? 1 : 0;
          const crouchDrop = crouchFactor * -0.26;

          if (!this.walker.grounded) {
            this.walkerRig.leftLeg.rotation.x = -0.45;
            this.walkerRig.rightLeg.rotation.x = 0.28;
            this.walkerRig.leftShin.rotation.x = 0.85;
            this.walkerRig.rightShin.rotation.x = 0.35;
            this.walkerRig.leftArm.rotation.x = -0.85;
            this.walkerRig.rightArm.rotation.x = -0.85;
            this.walkerRig.leftForearm.rotation.x = -0.45;
            this.walkerRig.rightForearm.rotation.x = -0.45;
            this.walkerRig.bodyGroup.position.y = 0.04;
          } else if (moving) {
            const amp = Math.min(1, Math.abs(this.walker.speed) / 4.2);
            const swing = Math.sin(this.walker.stridePhase) * amp * (this.walker.crouching ? 0.42 : 0.65);
            const crouchHipBend = crouchFactor * -0.52;
            const crouchKneeBend = crouchFactor * 0.92;
            this.walkerRig.leftLeg.rotation.x = swing + crouchHipBend;
            this.walkerRig.rightLeg.rotation.x = -swing + crouchHipBend;
            this.walkerRig.leftShin.rotation.x = Math.max(0, -Math.sin(this.walker.stridePhase) * 0.62 * amp) + 0.08 + crouchKneeBend;
            this.walkerRig.rightShin.rotation.x = Math.max(0, Math.sin(this.walker.stridePhase) * 0.62 * amp) + 0.08 + crouchKneeBend;
            this.walkerRig.leftArm.rotation.x = -swing * 0.8;
            this.walkerRig.rightArm.rotation.x = swing * 0.8;
            this.walkerRig.leftForearm.rotation.x = -0.25 - Math.max(0, swing) * 0.45;
            this.walkerRig.rightForearm.rotation.x = -0.25 - Math.max(0, -swing) * 0.45;
            this.walkerRig.bodyGroup.position.y =
              crouchDrop + Math.abs(Math.sin(this.walker.stridePhase)) * amp * (this.walker.crouching ? 0.02 : 0.04);
          } else {
            const relax = Math.exp(-10 * dt);
            const targetHip = crouchFactor * -0.55;
            const targetKnee = crouchFactor * 1.02;
            this.walkerRig.leftLeg.rotation.x += (targetHip - this.walkerRig.leftLeg.rotation.x) * (1 - relax);
            this.walkerRig.rightLeg.rotation.x += (targetHip - this.walkerRig.rightLeg.rotation.x) * (1 - relax);
            this.walkerRig.leftShin.rotation.x += (targetKnee - this.walkerRig.leftShin.rotation.x) * (1 - relax);
            this.walkerRig.rightShin.rotation.x += (targetKnee - this.walkerRig.rightShin.rotation.x) * (1 - relax);
            this.walkerRig.leftArm.rotation.x = Math.sin(this.elapsedClock * 1.5) * 0.03;
            this.walkerRig.rightArm.rotation.x = -Math.sin(this.elapsedClock * 1.5) * 0.03;
            this.walkerRig.leftForearm.rotation.x = crouchFactor ? -0.35 : -0.14;
            this.walkerRig.rightForearm.rotation.x = crouchFactor ? -0.35 : -0.14;
            this.walkerRig.bodyGroup.position.y += (crouchDrop - this.walkerRig.bodyGroup.position.y) * (1 - relax);
          }
          this.walkerRig.group.position.set(this.walker.x, this.walker.y, this.walker.z);
          this.walkerRig.group.rotation.y = this.walker.heading;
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
        r.driverRig.headGroup.rotation.y = s.steerAngle * 0.45;
        r.driverRig.bodyGroup.rotation.z = s.roll * 0.55;
        r.driverRig.torsoMesh.scale.y = 1 + Math.sin(this.elapsedClock * 2.0) * 0.015;
      }
      for (const w of r.wheels) {
        w.rotation.x = -s.wheelSpin;
      }
      r.boostGlowMat.opacity =
        isActive && this.playerMode === 'driving' && s.boosting
          ? 0.72 + Math.sin(this.elapsedClock * 35) * 0.2
          : 0;
      r.tailLightMat.emissiveIntensity =
        isActive && this.playerMode === 'driving' && braking ? 2.6 : 0.45;
    }

    // Update active vehicle headlight beam transform
    this.updateHeadlightVisuals();
    if (this.headlightsOn && this.playerMode === 'driving') {
      const fx = -Math.sin(this.vehicle.heading);
      const fz = -Math.cos(this.vehicle.heading);
      const noseOffset =
        this.activeVehicleKind === 'bus'
          ? 3.85
          : this.activeVehicleKind === 'sportscar' || this.activeVehicleKind === 'tempo'
          ? 2.15
          : 1.55;
      const lampY = this.vehicle.y + (this.activeVehicleKind === 'bus' ? 0.95 : 0.75);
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
    const damp = 1 - Math.exp(-8.5 * dt);

    if (this.run.phase === 'title') {
      this.titleAngle += dt * 0.14;
      const orbitR = 38;
      const cx = Math.sin(this.titleAngle) * orbitR;
      const cz = -4 + Math.cos(this.titleAngle) * (orbitR * 0.85);
      _vecA.set(cx, 17 + Math.sin(this.titleAngle * 2) * 2.2, cz);
      _vecB.set(0, 3.6, -12);
      this.camPos.lerp(_vecA, Math.min(1, dt * 1.4));
      this.camLook.lerp(_vecB, Math.min(1, dt * 1.6));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      return;
    }

    if (this.sunLight) {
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

    if (this.playerMode === 'walking') {
      const ceiling = getInteriorCeilingHeight(this.walker.x, this.walker.z);
      const yaw = this.walkOrbitYaw;
      const rawDist = this.cameraMode === 'high' ? 8.0 : this.cameraMode === 'hood' ? 3.1 : 4.8;
      const dist = ceiling !== null ? Math.min(rawDist * this.orbitDistScale, 3.2) : rawDist * this.orbitDistScale;
      const rawPitch = this.cameraMode === 'high' ? Math.max(this.orbitPitch, 0.52) : this.orbitPitch;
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
        const orbitAlpha = 1 - Math.exp(-14 * dt);
        this.camPos.lerp(_vecA, orbitAlpha);
        this.camLook.lerp(_vecB, orbitAlpha);
      }
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      return;
    }

    if (this.orbitIdleTimer > 0) {
      this.orbitIdleTimer -= dt;
    } else if (Math.abs(this.vehicle.speed) > 3.5 && Math.abs(this.orbitYawOffset) > 0.001) {
      this.orbitYawOffset *= Math.exp(-1.5 * dt);
    }

    const interiorCeiling = getInteriorCeilingHeight(this.vehicle.x, this.vehicle.z);
    const useHood = this.cameraMode === 'hood' && Math.abs(this.orbitYawOffset) < 0.08;
    if (useHood) {
      const fx = -Math.sin(this.vehicle.heading);
      const fz = -Math.cos(this.vehicle.heading);
      _vecA.set(this.vehicle.x + fx * 0.35, this.vehicle.y + 1.85, this.vehicle.z + fz * 0.35);
      _vecB.set(this.vehicle.x + fx * 18, this.vehicle.y + 1.5, this.vehicle.z + fz * 18);
    } else {
      const yaw = this.vehicle.heading + this.orbitYawOffset;
      const vehicleDistPad =
        this.activeVehicleKind === 'bus' ? 4.4 : this.activeVehicleKind === 'tempo' ? 1.4 : 0;
      const baseDist =
        (this.cameraMode === 'high'
          ? 19.5
          : 9.4 + Math.min(2.4, Math.abs(this.vehicle.speed) * 0.07)) + vehicleDistPad;
      const dist =
        interiorCeiling !== null ? Math.min(baseDist * this.orbitDistScale, 5.2) : baseDist * this.orbitDistScale;
      const rawPitch = this.cameraMode === 'high' ? Math.max(this.orbitPitch, 0.62) : this.orbitPitch;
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
      const lookAhead = Math.abs(this.orbitYawOffset) < 0.25 ? 3.5 : 0.4;
      const fx = -Math.sin(yaw);
      const fz = -Math.cos(yaw);
      _vecB.set(this.vehicle.x + fx * lookAhead, this.vehicle.y + 1.35, this.vehicle.z + fz * lookAhead);
    }

    if (this.snapCamera) {
      this.camPos.copy(_vecA);
      this.camLook.copy(_vecB);
      this.snapCamera = false;
    } else {
      const followAlpha = useHood ? 1 - Math.exp(-16 * dt) : damp;
      this.camPos.lerp(_vecA, followAlpha);
      this.camLook.lerp(_vecB, followAlpha);
    }

    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    const shake = this.trauma * this.trauma;
    const sx = shake > 0.001 ? (Math.random() - 0.5) * shake * 0.8 : 0;
    const sy = shake > 0.001 ? (Math.random() - 0.5) * shake * 0.6 : 0;

    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    this.camera.lookAt(this.camLook);

    const targetFov = this.vehicle.boosting ? 66 : 56;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 8);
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
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.stepSimulation(dt);
    this.renderScene();

    if (now - this.lastMinimapPush >= 90) {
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
    this.composer?.dispose();
    this.dustPoints?.geometry.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

export type { GamePhase };
