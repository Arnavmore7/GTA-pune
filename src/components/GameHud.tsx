import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  MapPin,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  RotateCcw,
  Sun,
  Sunrise,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { GameSnapshot } from '../game/state';
import { LANDMARKS, RIVER_CENTER_X, RIVER_HALF_WIDTH, ROADS, WORLD_RADIUS } from '../game/worldData';

interface GameHudProps {
  snap: GameSnapshot;
  isFullscreen: boolean;
  gpsOpen: boolean;
  onBindMinimap: (canvas: HTMLCanvasElement | null) => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onToggleTime: () => void;
  onToggleCamera: () => void;
  onRestart: () => void;
  onHorn: () => void;
  onToggleMinimapZoom: () => void;
  onToggleWalkMode: () => void;
  onSwitchVehicle: () => void;
  onToggleFullscreen: () => void;
  onToggleGpsMap: () => void;
  onCloseGps: () => void;
}

const VEHICLE_SHORT_LABELS: Record<GameSnapshot['vehicleKind'], string> = {
  auto: '[V] Auto',
  scooter: '[V] Scooter',
  taxi: '[V] Cab',
  motorcycle: '[V] Bullet',
  sportscar: '[V] Sports',
  luxury_sedan: '[V] Sedan',
  luxury_suv: '[V] SUV',
  tractor: '[V] Tractor',
  tempo: '[V] Tempo',
  bus: '[V] Bus',
  airport_cart: '[V] Cart',
};

export function GameHud({
  snap,
  isFullscreen,
  gpsOpen,
  onBindMinimap,
  onTogglePause,
  onToggleMute,
  onToggleTime,
  onToggleCamera,
  onRestart,
  onHorn,
  onToggleMinimapZoom,
  onToggleWalkMode,
  onSwitchVehicle,
  onToggleFullscreen,
  onToggleGpsMap,
  onCloseGps,
}: GameHudProps) {
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const [isShortLandscape, setIsShortLandscape] = useState(
    () => typeof window !== 'undefined' && window.innerHeight <= 540
  );

  useEffect(() => {
    const onResize = () => setIsShortLandscape(window.innerHeight <= 540);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    onBindMinimap(minimapRef.current);
    return () => onBindMinimap(null);
  }, [onBindMinimap]);

  const timeIcon =
    snap.timeOfDay === 'morning' ? (
      <Sunrise className="w-4 h-4" />
    ) : snap.timeOfDay === 'golden' ? (
      <Sun className="w-4 h-4" />
    ) : (
      <Moon className="w-4 h-4" />
    );

  const timeLabel =
    snap.timeOfDay === 'morning' ? 'Morning' : snap.timeOfDay === 'golden' ? 'Golden Hour' : 'Twilight';

  const missionPct = snap.activeMission
    ? Math.max(0, Math.min(100, (snap.activeMission.timeRemaining / snap.activeMission.timeLimit) * 100))
    : 0;

  return (
    <div
      className={`fixed inset-0 ${gpsOpen ? 'z-30' : 'z-10'} pointer-events-none flex flex-col justify-between ${
        isShortLandscape ? 'p-2.5' : 'p-3 sm:p-5'
      }`}
    >
      {/* Top Row: Left Stats + Center Compass + Right Utility Buttons */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-Left Score & Heritage Stamps */}
        <div
          className={`rounded-lg flex items-center text-[#fff7e6] ${
            isShortLandscape ? 'px-2.5 py-1.5 gap-3' : 'px-3.5 py-2.5 gap-4'
          }`}
          style={{
            backgroundColor: 'rgba(26, 20, 16, 0.78)',
            boxShadow: '0 4px 14px rgba(0,0,0,0.28)',
          }}
        >
          <div>
            <div className="text-[9px] sm:text-[10px] font-semibold tracking-wider text-[#e9c888] uppercase leading-none mb-0.5 sm:mb-1">
              Stamps
            </div>
            <div className="flex items-baseline gap-1.5">
              <span
                className={`font-mono-hud font-bold leading-none ${
                  isShortLandscape ? 'text-base' : 'text-xl'
                }`}
                data-testid="stamp-count"
              >
                {snap.stamps.length}/{snap.totalStamps}
              </span>
            </div>
          </div>

          <div className="w-px h-6 sm:h-7 bg-white/15" aria-hidden="true" />

          <div>
            <div className="text-[9px] sm:text-[10px] font-semibold tracking-wider text-[#e9c888] uppercase leading-none mb-0.5 sm:mb-1">
              Fare
            </div>
            <div className="flex items-baseline gap-1.5">
              <span
                className={`font-mono-hud font-bold leading-none ${
                  isShortLandscape ? 'text-base' : 'text-xl'
                }`}
                data-testid="score-value"
              >
                ₹{snap.score}
              </span>
              {snap.combo > 1 && (
                <span className="font-mono-hud text-xs font-bold text-[#f4b400]">
                  x{snap.combo}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Center Top: Subtle directional objective indicator */}
        {snap.nearestLandmark && (
          <div
            className={`hidden min-[520px]:flex flex-col items-center rounded-lg text-[#fff7e6] ${
              isShortLandscape ? 'px-3 py-1 min-w-[165px]' : 'px-4 py-1.5 min-w-[200px]'
            }`}
            style={{ backgroundColor: 'rgba(26, 20, 16, 0.76)' }}
          >
            <div className="flex items-center gap-2 text-xs font-medium">
              <svg
                viewBox="0 0 24 24"
                className="w-4 h-4 shrink-0"
                style={{ transform: `rotate(${(-snap.nearestLandmark.angleDelta * 180) / Math.PI}deg)` }}
                aria-hidden="true"
              >
                <path d="M12 2L19 20L12 16L5 20L12 2Z" fill={snap.activeMission ? '#f4b400' : '#fb923c'} />
              </svg>
              <span className="font-display font-bold truncate max-w-[130px] sm:max-w-[160px]">
                {snap.nearestLandmark.name}
              </span>
              <span className="font-mono-hud text-[#e9c888]">
                {snap.nearestLandmark.distance}m
              </span>
            </div>

            {snap.activeMission && (
              <div className="w-full mt-1 flex items-center gap-2">
                <div className="flex-1 h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-transform duration-100 origin-left"
                    style={{
                      width: `${missionPct}%`,
                      backgroundColor: snap.activeMission.timeRemaining < 8 ? '#ef4444' : '#f4b400',
                    }}
                  />
                </div>
                <span className="font-mono-hud text-[11px] font-bold text-[#fff7e6]">
                  {Math.ceil(snap.activeMission.timeRemaining)}s
                </span>
              </div>
            )}
          </div>
        )}

        {/* Top-Right Compact Utility Icon Buttons */}
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleTime();
            }}
            title={`Time of day: ${timeLabel} [T]`}
            aria-label={`Switch time of day, currently ${timeLabel}`}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center text-[#fff7e6] hover:text-[#f4b400] cursor-pointer transition-colors"
            style={{ backgroundColor: 'rgba(26, 20, 16, 0.78)' }}
          >
            {timeIcon}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleCamera();
            }}
            title={`Camera: ${snap.cameraMode} [C]`}
            aria-label={`Switch camera angle, currently ${snap.cameraMode}`}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center text-[#fff7e6] hover:text-[#f4b400] cursor-pointer transition-colors"
            style={{ backgroundColor: 'rgba(26, 20, 16, 0.78)' }}
          >
            <Camera className="w-4 h-4" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            title="Toggle sound [M]"
            aria-label={snap.muted ? 'Unmute audio' : 'Mute audio'}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center text-[#fff7e6] hover:text-[#f4b400] cursor-pointer transition-colors"
            style={{ backgroundColor: 'rgba(26, 20, 16, 0.78)' }}
          >
            {snap.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleFullscreen();
            }}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen horizontal view'}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen landscape'}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center text-[#fff7e6] hover:text-[#f4b400] cursor-pointer transition-colors"
            style={{ backgroundColor: 'rgba(26, 20, 16, 0.78)' }}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            title="Restart [R]"
            aria-label="Restart ride"
            className="hidden sm:flex w-9 h-9 rounded-lg items-center justify-center text-[#fff7e6] hover:text-[#f4b400] cursor-pointer transition-colors"
            style={{ backgroundColor: 'rgba(26, 20, 16, 0.78)' }}
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePause();
            }}
            title="Pause [Esc]"
            aria-label="Pause game"
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center text-[#fff7e6] hover:text-[#f4b400] cursor-pointer transition-colors"
            style={{ backgroundColor: 'rgba(26, 20, 16, 0.78)' }}
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Top-Right Minimap positioned directly beneath utility icons (leaving bottom-right open for action controls) */}
      <div
        className={`hidden min-[480px]:flex flex-col pointer-events-auto fixed z-10 rounded-lg overflow-hidden p-1 ${
          isShortLandscape ? 'top-12 right-2.5' : 'top-16 right-5'
        }`}
        style={{
          backgroundColor: 'rgba(26, 20, 16, 0.84)',
          boxShadow: '0 4px 14px rgba(0,0,0,0.34)',
        }}
      >
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMinimapZoom();
          }}
          aria-label={`Toggle minimap zoom, currently ${snap.minimapZoom === 'full' ? 'full city' : 'local street'}`}
          title="Toggle Local / Full Map [Z]"
          className="cursor-pointer text-left hover:opacity-95"
        >
          <canvas
            ref={minimapRef}
            width={142}
            height={142}
            className={
              isShortLandscape ? 'block rounded w-[88px] h-[88px]' : 'block rounded w-[118px] h-[118px]'
            }
            aria-label="Pune city minimap"
          />
        </button>
        <div className="flex items-center justify-between px-1 pt-0.5 text-[9px] sm:text-[10px] text-[#e9c888] font-medium">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMinimapZoom();
            }}
            className="hover:text-[#f4b400] cursor-pointer"
          >
            {snap.minimapZoom === 'full' ? 'Full [Z]' : 'Local [Z]'}
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleGpsMap();
            }}
            data-testid="minimap-gps-btn"
            className="font-bold text-[#f4b400] hover:underline cursor-pointer"
          >
            GPS
          </button>
        </div>
      </div>

      {/* Transient Discovery / Delivery Banner Toast */}
      {snap.toast && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-20 pointer-events-none px-3 max-w-[92vw] ${
            isShortLandscape ? 'top-12' : 'top-20'
          }`}
        >
          <div
            key={snap.toast.id}
            className={`rounded-lg text-center text-[#fff7e6] ${
              isShortLandscape ? 'px-4 py-1.5' : 'px-5 py-2.5'
            }`}
            style={{
              backgroundColor: 'rgba(28, 22, 17, 0.88)',
              boxShadow: '0 8px 24px rgba(0,0,0,0.36)',
              borderBottom:
                snap.toast.kind === 'landmark'
                  ? '3px solid #f4b400'
                  : snap.toast.kind === 'ride'
                  ? '3px solid #22c55e'
                  : '3px solid #e07a24',
            }}
          >
            <div className="font-display font-bold text-sm sm:text-base leading-tight">
              {snap.toast.title}
            </div>
            <div className="text-[11px] sm:text-xs text-[#f3dfb8] mt-0.5">{snap.toast.subtitle}</div>
          </div>
        </div>
      )}

      {/* Bottom-Left Speedometer & Vehicle/Horn Strip */}
      <div className="flex items-end justify-start">
        <div
          className={`rounded-lg text-[#fff7e6] ${
            isShortLandscape ? 'px-2.5 py-1.5 min-w-[228px]' : 'px-3.5 py-2.5 min-w-[252px]'
          }`}
          style={{
            backgroundColor: 'rgba(26, 20, 16, 0.82)',
            boxShadow: '0 4px 14px rgba(0,0,0,0.28)',
          }}
        >
          <div className="flex items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-1 shrink-0">
              <span
                className={`font-mono-hud font-bold leading-none ${
                  isShortLandscape ? 'text-xl' : 'text-2xl sm:text-3xl'
                }`}
                data-testid="speed-value"
              >
                {snap.speedKmh}
              </span>
              <span className="text-[10px] font-semibold text-[#e9c888] uppercase">km/h</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleWalkMode();
                }}
                aria-label={snap.playerMode === 'walking' ? 'Enter nearest vehicle' : 'Step out and walk'}
                className="pointer-events-auto text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#556b2f] text-[#fff7e6] hover:bg-[#657f37] cursor-pointer"
              >
                {snap.playerMode === 'walking' ? '[F] Drive' : '[F] Walk'}
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSwitchVehicle();
                }}
                data-testid="switch-vehicle-btn"
                aria-label="Switch vehicle between all 11 Pune vehicles"
                className="pointer-events-auto text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#0f766e] text-[#fff7e6] hover:bg-[#118c82] cursor-pointer"
              >
                {VEHICLE_SHORT_LABELS[snap.vehicleKind]}
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onHorn();
                }}
                aria-label="Honk horn"
                className="pointer-events-auto text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#f4b400] text-[#1a1410] hover:bg-[#ffc726] cursor-pointer"
              >
                [H] Horn
              </button>
            </div>
          </div>

          <div className={isShortLandscape ? 'mt-1.5' : 'mt-2'}>
            <div className="flex items-center justify-between text-[10px] font-semibold text-[#e9c888] uppercase mb-1">
              <span>
                {snap.playerMode === 'walking'
                  ? snap.crouching
                    ? 'Crouching · Drag 360°'
                    : 'Joystick Walk · Drag 360°'
                  : snap.boosting
                  ? 'Chai Boost · Active'
                  : snap.drifting
                  ? 'Handbrake Drift'
                  : 'Chai Boost · Fuel'}
              </span>
              <span className="font-mono-hud">{snap.boostFuel}%</span>
            </div>
            <div className="w-full h-1.5 sm:h-2 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-75"
                style={{
                  width: `${snap.boostFuel}%`,
                  backgroundColor: snap.boosting ? '#ff9f1c' : '#f4b400',
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Pune City GPS Overlay opened via MAP / GPS action button */}
      {gpsOpen && (
        <div
          className="fixed inset-0 z-40 pointer-events-auto flex items-center justify-center p-3 sm:p-6"
          style={{ backgroundColor: 'rgba(16, 12, 9, 0.72)' }}
          role="dialog"
          aria-modal="true"
          aria-label="Pune GPS Map"
          data-testid="gps-map-modal"
          onClick={onCloseGps}
        >
          <div
            className="w-full max-w-2xl max-h-[90dvh] rounded-xl p-4 text-[#fff7e6] flex flex-col gap-3 overflow-hidden"
            style={{
              backgroundColor: '#221a14',
              border: '1px solid rgba(244, 180, 0, 0.4)',
              boxShadow: '0 22px 50px rgba(0,0,0,0.6)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#f4b400]" />
                <h3 className="font-display font-bold text-base sm:text-lg">Pune City GPS Map</h3>
                <span className="text-xs font-mono-hud text-[#e9c888]">
                  {snap.stamps.length}/{snap.totalStamps} Visited
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleMinimapZoom}
                  className="px-2.5 py-1 rounded text-xs font-bold bg-white/10 hover:bg-white/15 cursor-pointer"
                >
                  Zoom: {snap.minimapZoom === 'full' ? 'Full' : 'Local'}
                </button>
                <button
                  type="button"
                  onClick={onCloseGps}
                  aria-label="Close GPS Map"
                  className="w-8 h-8 rounded-lg flex items-center justify-center bg-white/10 hover:bg-white/20 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[1.25fr_1fr] gap-3 overflow-y-auto">
              {/* Interactive SVG Pune Vector Map */}
              <svg
                viewBox="-365 -365 730 730"
                className="w-full h-56 sm:h-72 rounded-lg bg-[#192117] border border-white/10"
              >
                <circle cx="0" cy="0" r={WORLD_RADIUS} fill="rgba(79,108,60,0.32)" />
                <rect
                  x={RIVER_CENTER_X - RIVER_HALF_WIDTH}
                  y="-365"
                  width={RIVER_HALF_WIDTH * 2}
                  height="730"
                  fill="#26859b"
                />
                {ROADS.map((r) => (
                  <line
                    key={r.id}
                    x1={r.x1}
                    y1={r.z1}
                    x2={r.x2}
                    y2={r.z2}
                    stroke="rgba(225,215,200,0.65)"
                    strokeWidth={r.width * 0.45}
                    strokeLinecap="round"
                  />
                ))}
                {LANDMARKS.map((lm) => {
                  const done = snap.stamps.includes(lm.id);
                  return (
                    <g key={lm.id}>
                      <circle
                        cx={lm.x}
                        cy={lm.z}
                        r={done ? 5 : 6.8}
                        fill={done ? '#78716c' : lm.accent}
                        stroke="#fff8eb"
                        strokeWidth={done ? 0.8 : 1.8}
                      />
                    </g>
                  );
                })}
                {snap.activeMission && (
                  <circle
                    cx={snap.activeMission.destX}
                    cy={snap.activeMission.destZ}
                    r="11"
                    fill="none"
                    stroke="#fde047"
                    strokeWidth="2.8"
                  />
                )}
                {/* Player live arrow */}
                <g
                  transform={`translate(${snap.playerX}, ${snap.playerZ}) rotate(${
                    (-snap.playerHeading * 180) / Math.PI
                  })`}
                >
                  <polygon points="0,-13 9,9 0,4 -9,9" fill="#f4b400" stroke="#141210" strokeWidth="2" />
                </g>
              </svg>

              {/* Scrollable 15-landmark index */}
              <div className="flex flex-col gap-1.5 max-h-56 sm:max-h-72 overflow-y-auto pr-1 text-xs">
                {LANDMARKS.map((lm) => {
                  const done = snap.stamps.includes(lm.id);
                  const dist = Math.round(Math.hypot(lm.x - snap.playerX, lm.z - snap.playerZ));
                  return (
                    <div
                      key={lm.id}
                      className="flex items-center justify-between px-2.5 py-1.5 rounded bg-white/5"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold truncate text-[#fff7e6]">{lm.name}</div>
                        <div className="text-[10px] text-[#e9c888] truncate">{lm.subtitle}</div>
                      </div>
                      <span
                        className={`font-mono-hud text-[11px] ml-2 shrink-0 ${
                          done ? 'text-emerald-400' : 'text-[#f4b400]'
                        }`}
                      >
                        {done ? 'Visited' : `${dist}m`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
