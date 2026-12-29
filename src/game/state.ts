import { LANDMARKS, PICKUP_SPOTS, type LandmarkDef, type VehicleKind } from './worldData';

export type GamePhase = 'title' | 'playing' | 'paused' | 'victory';
export type TimeOfDay = 'morning' | 'golden' | 'twilight';
export type CameraMode = 'chase' | 'high' | 'hood';

export interface ActiveMission {
  pickupId: string;
  pickupLabel: string;
  destLandmarkId: string;
  destLandmarkName: string;
  destX: number;
  destZ: number;
  timeRemaining: number;
  timeLimit: number;
  baseFare: number;
}

export interface ToastMessage {
  id: number;
  title: string;
  subtitle: string;
  kind: 'landmark' | 'ride' | 'chai';
}

export interface GameSnapshot {
  phase: GamePhase;
  score: number;
  bestScore: number;
  stamps: string[];
  totalStamps: number;
  combo: number;
  speedKmh: number;
  boostFuel: number;
  drifting: boolean;
  boosting: boolean;
  ridesCompleted: number;
  elapsedTime: number;
  clearTime: number | null;
  timeOfDay: TimeOfDay;
  cameraMode: CameraMode;
  muted: boolean;
  activeMission: ActiveMission | null;
  nearestLandmark: { name: string; distance: number; angleDelta: number } | null;
  availablePickup: { x: number; z: number; label: string } | null;
  toast: ToastMessage | null;
  freeRoamAfterVictory: boolean;
  minimapZoom: 'local' | 'full';
  playerMode: 'driving' | 'walking';
  vehicleKind: VehicleKind;
  crouching: boolean;
  headlightsOn: boolean;
  playerX: number;
  playerZ: number;
  playerHeading: number;
}

export interface RunState {
  phase: GamePhase;
  score: number;
  bestScore: number;
  stamps: Set<string>;
  combo: number;
  comboTimer: number;
  ridesCompleted: number;
  elapsedTime: number;
  clearTime: number | null;
  freeRoamAfterVictory: boolean;
  activeMission: ActiveMission | null;
  currentPickupIndex: number;
  nextToastId: number;
  toast: ToastMessage | null;
  toastTimer: number;
}

export function createRunState(bestScore = 0): RunState {
  return {
    phase: 'title',
    score: 0,
    bestScore,
    stamps: new Set(),
    combo: 1,
    comboTimer: 0,
    ridesCompleted: 0,
    elapsedTime: 0,
    clearTime: null,
    freeRoamAfterVictory: false,
    activeMission: null,
    currentPickupIndex: 0,
    nextToastId: 1,
    toast: null,
    toastTimer: 0,
  };
}

export function pushToast(
  state: RunState,
  title: string,
  subtitle: string,
  kind: ToastMessage['kind'],
  duration = 3.6
): void {
  state.toast = { id: state.nextToastId++, title, subtitle, kind };
  state.toastTimer = duration;
}

/** Claim a landmark Heritage Stamp if undiscovered. Returns true when newly claimed. */
export function claimLandmarkStamp(state: RunState, landmark: LandmarkDef): boolean {
  if (state.stamps.has(landmark.id)) return false;
  state.stamps.add(landmark.id);
  const reward = 250;
  state.score += reward;
  if (state.score > state.bestScore) state.bestScore = state.score;
  pushToast(state, landmark.name, `${landmark.fact}  +₹${reward}`, 'landmark', 4.5);

  if (state.stamps.size >= LANDMARKS.length && !state.freeRoamAfterVictory && state.clearTime === null) {
    state.clearTime = state.elapsedTime;
    state.phase = 'victory';
  }
  return true;
}

/** Spawn an express ride mission from a pickup spot to a distant landmark */
export function startExpressMission(
  state: RunState,
  pickupIndex: number,
  seedOffset = 0
): ActiveMission {
  const pickup = PICKUP_SPOTS[pickupIndex % PICKUP_SPOTS.length];
  // Choose a landmark at least 60m away across the expanded city
  const candidates = LANDMARKS.filter(
    (l) => Math.hypot(l.x - pickup.x, l.z - pickup.z) >= 60
  );
  const pool = candidates.length > 0 ? candidates : LANDMARKS;
  const dest = pool[(pickupIndex + seedOffset + state.ridesCompleted) % pool.length];
  const dist = Math.hypot(dest.x - pickup.x, dest.z - pickup.z);
  const timeLimit = Math.round(Math.max(28, dist * 0.56 + 15));
  const baseFare = Math.round(Math.max(150, dist * 2.5));

  const mission: ActiveMission = {
    pickupId: pickup.id,
    pickupLabel: pickup.label,
    destLandmarkId: dest.id,
    destLandmarkName: dest.name,
    destX: dest.x,
    destZ: dest.z,
    timeRemaining: timeLimit,
    timeLimit,
    baseFare,
  };
  state.activeMission = mission;
  pushToast(state, `Ride to ${dest.name}`, `${timeLimit}s limit · Base fare ₹${baseFare}`, 'ride', 3.4);
  return mission;
}

/** Complete an active ride mission and compute combo + speed bonus fare */
export function completeActiveMission(state: RunState): number {
  const m = state.activeMission;
  if (!m) return 0;

  const speedBonus = Math.round(m.timeRemaining * 4);
  const earned = Math.round((m.baseFare + speedBonus) * state.combo);
  state.score += earned;
  if (state.score > state.bestScore) state.bestScore = state.score;

  state.ridesCompleted += 1;
  state.combo = Math.min(4, state.combo + 1);
  state.comboTimer = 28;
  state.currentPickupIndex = (state.currentPickupIndex + 1 + (state.ridesCompleted % 2)) % PICKUP_SPOTS.length;
  state.activeMission = null;

  pushToast(
    state,
    `Delivered to ${m.destLandmarkName}`,
    `+₹${earned} (${state.combo > 1 ? `Next x${state.combo}` : 'Meter complete'})`,
    'ride',
    3.6
  );
  return earned;
}

/** Tick mission timer, combo decay, and toast expiry */
export function tickRunTimers(state: RunState, dt: number): { missionExpired: boolean } {
  let missionExpired = false;
  if (state.phase === 'playing') {
    state.elapsedTime += dt;

    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.combo = 1;
        state.comboTimer = 0;
      }
    }

    if (state.activeMission) {
      state.activeMission.timeRemaining -= dt;
      if (state.activeMission.timeRemaining <= 0) {
        state.activeMission = null;
        state.combo = 1;
        state.comboTimer = 0;
        state.currentPickupIndex = (state.currentPickupIndex + 1) % PICKUP_SPOTS.length;
        missionExpired = true;
        pushToast(state, 'Ride Expired', 'Another passenger is waiting nearby.', 'ride', 2.8);
      }
    }
  }

  if (state.toastTimer > 0) {
    state.toastTimer -= dt;
    if (state.toastTimer <= 0) {
      state.toast = null;
      state.toastTimer = 0;
    }
  }

  return { missionExpired };
}

export function cycleTimeOfDay(current: TimeOfDay): TimeOfDay {
  if (current === 'morning') return 'golden';
  if (current === 'golden') return 'twilight';
  return 'morning';
}

export function cycleCameraMode(current: CameraMode): CameraMode {
  if (current === 'chase') return 'high';
  if (current === 'high') return 'hood';
  return 'chase';
}
