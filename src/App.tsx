import { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCw } from 'lucide-react';
import { PuneGameEngine } from './game/engine';
import type { GameSnapshot } from './game/state';
import { GameHud } from './components/GameHud';
import { StatusModal } from './components/StatusModal';
import { TitleScreen } from './components/TitleScreen';
import { TouchControls } from './components/TouchControls';
import { OfflineIndicator } from './components/OfflineIndicator';
import { initNativeMobile, isNativeMobileApp, registerNativeBackButton } from './game/nativeMobile';
import { LANDMARKS, SPAWN_POINT } from './game/worldData';

const INITIAL_SNAPSHOT: GameSnapshot = {
  phase: 'title',
  score: 0,
  bestScore: 0,
  stamps: [],
  totalStamps: LANDMARKS.length,
  combo: 1,
  speedKmh: 0,
  boostFuel: 100,
  drifting: false,
  boosting: false,
  ridesCompleted: 0,
  elapsedTime: 0,
  clearTime: null,
  timeOfDay: 'golden',
  cameraMode: 'chase',
  muted: false,
  activeMission: null,
  nearestLandmark: null,
  availablePickup: null,
  toast: null,
  freeRoamAfterVictory: false,
  minimapZoom: 'local',
  playerMode: 'driving',
  vehicleKind: 'auto',
  crouching: false,
  headlightsOn: false,
  playerX: SPAWN_POINT.x,
  playerZ: SPAWN_POINT.z,
  playerHeading: SPAWN_POINT.heading,
};

async function tryLockLandscape(): Promise<void> {
  try {
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (orientation: 'landscape' | 'landscape-primary') => Promise<void>;
    };
    if (orientation?.lock) {
      await orientation.lock('landscape');
    }
  } catch {
    // browsers ignore orientation lock outside fullscreen / PWA context
  }
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<PuneGameEngine | null>(null);
  const [snap, setSnap] = useState<GameSnapshot>(INITIAL_SNAPSHOT);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPortraitTouch, setIsPortraitTouch] = useState(false);
  const [gpsOpen, setGpsOpen] = useState(false);
  const phaseRef = useRef(snap.phase);
  const gpsOpenRef = useRef(gpsOpen);
  phaseRef.current = snap.phase;
  gpsOpenRef.current = gpsOpen;

  useEffect(() => {
    void initNativeMobile();
    const unbindBack = registerNativeBackButton(() => {
      if (gpsOpenRef.current) {
        setGpsOpen(false);
        return true;
      }
      if (phaseRef.current === 'playing' || phaseRef.current === 'paused') {
        engineRef.current?.togglePause();
        return true;
      }
      if (phaseRef.current === 'victory') {
        engineRef.current?.returnToTitle();
        return true;
      }
      return false;
    });
    return unbindBack;
  }, []);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new PuneGameEngine(el, (nextSnap) => {
      setSnap(nextSnap);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const checkLayout = () => {
      const hasTouch =
        window.matchMedia?.('(pointer: coarse)').matches || (navigator.maxTouchPoints ?? 0) > 0;
      setIsPortraitTouch(!isNativeMobileApp() && hasTouch && window.innerWidth < window.innerHeight);
      setIsFullscreen(Boolean(document.fullscreenElement) || isNativeMobileApp());
    };
    checkLayout();
    window.addEventListener('resize', checkLayout);
    document.addEventListener('fullscreenchange', checkLayout);
    return () => {
      window.removeEventListener('resize', checkLayout);
      document.removeEventListener('fullscreenchange', checkLayout);
    };
  }, []);

  const handleBindMinimap = useCallback((canvas: HTMLCanvasElement | null) => {
    engineRef.current?.setMinimapCanvas(canvas);
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.();
        await tryLockLandscape();
      } else {
        await document.exitFullscreen?.();
      }
    } catch {
      // ignore fullscreen denial in restricted frames
    }
  }, []);

  const handleStartGame = useCallback(() => {
    const hasTouch =
      window.matchMedia?.('(pointer: coarse)').matches || (navigator.maxTouchPoints ?? 0) > 0;
    if (hasTouch && !document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().then(() => tryLockLandscape()).catch(() => tryLockLandscape());
    } else {
      void tryLockLandscape();
    }
    engineRef.current?.startGame();
  }, []);

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#1f1a16]">
      {/* Isolated WebGL viewport mount */}
      <div
        ref={mountRef}
        data-testid="game-viewport"
        className="w-full h-full"
      />

      {/* Non-blocking portrait phone rotation hint */}
      {isPortraitTouch && (
        <div
          className="fixed top-2 left-1/2 -translate-x-1/2 z-40 px-3.5 py-1.5 rounded-lg flex items-center gap-2 text-xs text-[#fff7e6] shadow-lg"
          style={{
            backgroundColor: 'rgba(26, 20, 16, 0.9)',
            border: '1px solid rgba(244, 180, 0, 0.45)',
          }}
        >
          <RotateCw className="w-3.5 h-3.5 text-[#f4b400] shrink-0" />
          <span className="whitespace-nowrap">Rotate horizontal for wide Pune view</span>
          <button
            type="button"
            onClick={handleToggleFullscreen}
            className="px-2 py-0.5 rounded bg-[#f4b400] text-[#1a1410] font-bold cursor-pointer"
          >
            Landscape
          </button>
        </div>
      )}

      {snap.phase === 'title' && (
        <TitleScreen
          bestScore={snap.bestScore}
          onStart={handleStartGame}
        />
      )}

      {snap.phase === 'playing' && (
        <>
          <GameHud
            snap={snap}
            isFullscreen={isFullscreen}
            gpsOpen={gpsOpen}
            onBindMinimap={handleBindMinimap}
            onTogglePause={() => engineRef.current?.togglePause()}
            onToggleMute={() => engineRef.current?.toggleMute()}
            onToggleTime={() => engineRef.current?.toggleTimeOfDay()}
            onToggleCamera={() => engineRef.current?.toggleCameraMode()}
            onRestart={() => engineRef.current?.restartGame()}
            onHorn={() => engineRef.current?.honk()}
            onToggleMinimapZoom={() => engineRef.current?.toggleMinimapZoom()}
            onToggleWalkMode={() => engineRef.current?.toggleWalkMode()}
            onSwitchVehicle={() => engineRef.current?.switchVehicle()}
            onToggleFullscreen={handleToggleFullscreen}
            onToggleGpsMap={() => setGpsOpen((v) => !v)}
            onCloseGps={() => setGpsOpen(false)}
          />
          <TouchControls
            playerMode={snap.playerMode}
            vehicleKind={snap.vehicleKind}
            crouching={snap.crouching}
            headlightsOn={snap.headlightsOn}
            onInput={(patch) => engineRef.current?.setTouchInput(patch)}
            onToggleCrouch={() => engineRef.current?.toggleCrouch()}
            onJump={() => engineRef.current?.triggerJump()}
            onInteract={() => engineRef.current?.triggerInteract()}
            onHorn={() => engineRef.current?.honk()}
            onToggleHeadlights={() => engineRef.current?.toggleHeadlights()}
            onToggleWalkMode={() => engineRef.current?.toggleWalkMode()}
            onSwitchVehicle={() => engineRef.current?.switchVehicle()}
            onCycleCamera={() => engineRef.current?.toggleCameraMode()}
            onOrbitCamera={(dy, dp) => engineRef.current?.orbitCameraBy(dy, dp)}
            onToggleGpsMap={() => setGpsOpen((v) => !v)}
          />
        </>
      )}

      {(snap.phase === 'paused' || snap.phase === 'victory') && (
        <StatusModal
          snap={snap}
          onResume={() => engineRef.current?.togglePause()}
          onRestart={() => engineRef.current?.restartGame()}
          onTitle={() => engineRef.current?.returnToTitle()}
          onContinueExploring={() => engineRef.current?.continueExploring()}
        />
      )}

      <OfflineIndicator />
    </main>
  );
}
