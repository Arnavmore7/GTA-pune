import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { VehicleInput } from '../game/physics';
import type { VehicleKind } from '../game/worldData';

interface TouchControlsProps {
  playerMode: 'driving' | 'walking';
  vehicleKind: VehicleKind;
  crouching: boolean;
  headlightsOn: boolean;
  onInput: (patch: Partial<VehicleInput>) => void;
  onToggleCrouch: () => void;
  onJump: () => void;
  onInteract: () => void;
  onHorn: () => void;
  onToggleHeadlights: () => void;
  onToggleWalkMode: () => void;
  onSwitchVehicle: () => void;
  onCycleCamera: () => void;
  onOrbitCamera: (dYaw: number, dPitch?: number) => void;
  onToggleGpsMap: () => void;
}

interface AnalogStickProps {
  size: number;
  knobSize: number;
  label: string;
  onMove: (nx: number, ny: number) => void;
  onRelease: () => void;
}

function useShortLandscape(): boolean {
  const [short, setShort] = useState(
    () => typeof window !== 'undefined' && window.innerHeight <= 540
  );
  useEffect(() => {
    const onResize = () => setShort(window.innerHeight <= 540);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return short;
}

function AnalogStick({ size, knobSize, label, onMove, onRelease }: AnalogStickProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const onMoveRef = useRef(onMove);
  const onReleaseRef = useRef(onRelease);
  onMoveRef.current = onMove;
  onReleaseRef.current = onRelease;

  const [knob, setKnob] = useState({ x: 0, y: 0, active: false });
  const maxRadius = (size - knobSize) * 0.5;

  // IMPORTANT: empty deps [] so HUD 100ms re-renders never trigger cleanup mid-drag and freeze walking!
  useEffect(() => {
    return () => {
      onReleaseRef.current();
    };
  }, []);

  const updateFromClient = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius && dist > 0) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnob({ x: dx, y: dy, active: true });
    onMoveRef.current(dx / maxRadius, -dy / maxRadius);
  };

  const resetStick = () => {
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0, active: false });
    onReleaseRef.current();
  };

  return (
    <div className="flex flex-col items-center gap-1 select-none">
      <div
        ref={padRef}
        role="slider"
        aria-label={label}
        aria-valuetext={`${Math.round(knob.x * 100)}, ${Math.round(knob.y * 100)}`}
        data-testid="virtual-joystick"
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          pointerIdRef.current = e.pointerId;
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore synthetic event capture failures
          }
          updateFromClient(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.preventDefault();
          e.stopPropagation();
          updateFromClient(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          resetStick();
        }}
        onPointerCancel={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          resetStick();
        }}
        className="relative rounded-full touch-none cursor-grab active:cursor-grabbing flex items-center justify-center"
        style={{
          width: size,
          height: size,
          backgroundColor: 'rgba(26, 22, 18, 0.56)',
          border: `1.5px solid ${knob.active ? '#f4b400' : 'rgba(255, 255, 255, 0.32)'}`,
          boxShadow: '0 6px 18px rgba(0,0,0,0.35)',
        }}
      >
        <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full pointer-events-none">
          <polygon points="50,6 45,14 55,14" fill="rgba(255,255,255,0.68)" />
          <polygon points="50,94 45,86 55,86" fill="rgba(255,255,255,0.68)" />
          <polygon points="6,50 14,45 14,55" fill="rgba(255,255,255,0.68)" />
          <polygon points="94,50 86,45 86,55" fill="rgba(255,255,255,0.68)" />
        </svg>

        <div
          data-testid="virtual-joystick-knob"
          className={`rounded-full pointer-events-none ${knob.active ? '' : 'transition-transform duration-100'}`}
          style={{
            width: knobSize,
            height: knobSize,
            background: 'radial-gradient(circle at 38% 32%, #ffd748 0%, #f4b400 72%, #d99700 100%)',
            boxShadow: '0 4px 12px rgba(0,0,0,0.48), inset 0 1px 2px rgba(255,255,255,0.55)',
            transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
          }}
        />
      </div>
      <span className="text-[10px] font-bold uppercase tracking-wider text-[#fff7e6] hud-text-shadow">
        {label}
      </span>
    </div>
  );
}

function CircleButton({
  size,
  label,
  gold = false,
  active = false,
  ariaLabel,
  testId,
  onClick,
  pointerHandlers,
  children,
}: {
  size: number;
  label?: string;
  gold?: boolean;
  active?: boolean;
  ariaLabel: string;
  testId?: string;
  onClick?: () => void;
  pointerHandlers?: Record<string, (e: React.PointerEvent) => void>;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-0.5 select-none">
      <button
        type="button"
        tabIndex={-1}
        aria-label={ariaLabel}
        data-testid={testId}
        onClick={(e) => {
          e.currentTarget.blur();
          onClick?.();
        }}
        {...pointerHandlers}
        className="rounded-full touch-none flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
        style={{
          width: size,
          height: size,
          backgroundColor: gold
            ? '#f4b400'
            : active
            ? 'rgba(42, 34, 24, 0.88)'
            : 'rgba(26, 22, 18, 0.72)',
          border: gold
            ? '2px solid rgba(255, 240, 190, 0.85)'
            : `1.5px solid ${active ? '#f4b400' : 'rgba(255, 255, 255, 0.42)'}`,
          boxShadow: gold
            ? '0 6px 18px rgba(244, 180, 0, 0.35)'
            : active
            ? '0 0 14px rgba(244, 180, 0, 0.45)'
            : '0 4px 14px rgba(0, 0, 0, 0.35)',
        }}
      >
        {children}
      </button>
      {label && (
        <span className="text-[9px] leading-tight text-center font-bold uppercase tracking-wide text-[#fff7e6] hud-text-shadow max-w-[74px]">
          {label}
        </span>
      )}
    </div>
  );
}

// --- Custom Crisp Vector Icons matching Reference Mockup ---

function CrouchIcon({ active }: { active: boolean }) {
  const col = active ? '#f4b400' : '#f4ecd8';
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5" fill={col} aria-hidden="true">
      <circle cx="13" cy="5.5" r="2.2" />
      <path d="M12.5 8.5c-1.8 0-3.2 1.1-3.8 2.8l-1.3 3.4c-.3.8.2 1.7 1 1.9.7.2 1.4-.1 1.7-.8l.9-2.2 2.2 1.5-1.4 3.7c-.3.8.1 1.6.9 1.9.8.3 1.6-.1 1.9-.9l1.9-5c.3-.8-.1-1.7-.8-2.1l-1.9-1.1.4-1.3c.2-.9-.5-1.8-1.7-1.8z" />
    </svg>
  );
}

function JumpIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="#f4b400" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 16V4" />
      <path d="M7.5 8.5L12 4l4.5 4.5" />
      <path d="M5 17v2a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-2" />
    </svg>
  );
}

function MapGpsIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="#f4b400" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
      <line x1="9" y1="3" x2="9" y2="18" />
      <line x1="15" y1="6" x2="15" y2="21" />
    </svg>
  );
}

function CameraRotateIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="#f4ecd8" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3a9 9 0 0 1 7.8 4.5" />
      <polyline points="20 4 20 8 16 8" />
      <path d="M12 21a9 9 0 0 1-7.8-4.5" />
      <polyline points="4 20 4 16 8 16" />
      <path d="M6.5 12s2-3.2 5.5-3.2S17.5 12 17.5 12s-2 3.2-5.5 3.2S6.5 12 6.5 12z" stroke="#f4b400" />
      <circle cx="12" cy="12" r="1.4" fill="#f4b400" stroke="none" />
    </svg>
  );
}

function VehicleMountIcon({ kind }: { kind: VehicleKind }) {
  if (kind === 'auto') {
    return (
      <svg viewBox="0 0 24 24" className="w-6 h-6" fill="#f4b400" aria-hidden="true">
        <path d="M6 6h9c1.5 0 2.8 1 3.3 2.5L20 14v3h-1.5a2 2 0 0 1-4 0H9.5a2 2 0 0 1-4 0H4v-5l2-6zm1.5 2l-1 3.5h5V8h-4zm5.5 0v3.5h4.2L16 8h-3z" />
      </svg>
    );
  }
  if (kind === 'bus' || kind === 'tempo') {
    return (
      <svg viewBox="0 0 24 24" className="w-6 h-6" fill="#f4b400" aria-hidden="true">
        <path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2v1.5a1 1 0 0 1-2 0V18H8v1.5a1 1 0 0 1-2 0V18a2 2 0 0 1-2-2V6zm2 1v5h12V7H6zm1.5 7.5a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4zm9 0a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z" />
      </svg>
    );
  }
  if (kind === 'tractor') {
    return (
      <svg viewBox="0 0 24 24" className="w-6 h-6" fill="#f4b400" aria-hidden="true">
        <circle cx="7.5" cy="15.5" r="4" />
        <circle cx="17.5" cy="17" r="2.5" />
        <path d="M5 10h6l1.5-4h2.5v4H19v4h-2.2a3.5 3.5 0 0 0-3.3 2H11a4.5 4.5 0 0 0-6-4V10zm11-4h1.5v3.5H16V6z" />
      </svg>
    );
  }
  if (
    kind === 'taxi' ||
    kind === 'sportscar' ||
    kind === 'luxury_sedan' ||
    kind === 'luxury_suv' ||
    kind === 'airport_cart'
  ) {
    return (
      <svg viewBox="0 0 24 24" className="w-6 h-6" fill="#f4b400" aria-hidden="true">
        <path d="M5 11l2-5h10l2 5v6h-1.5a2 2 0 0 1-4 0h-3a2 2 0 0 1-4 0H5v-6zm2.5-3.5L6.5 11h11l-1-3.5h-9z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="w-6 h-6" fill="#f4b400" aria-hidden="true">
      <circle cx="6.5" cy="17.5" r="2.5" />
      <circle cx="17.5" cy="17.5" r="2.5" />
      <path d="M15 6h3v2h-1.7l1.8 6.5h-2.1l-.7-2.5H10l-1.2 2.5H6.5l1.6-3.5c.4-.8 1.2-1.3 2.1-1.3h4.2L13.7 8H11V6h4z" />
    </svg>
  );
}

function InteractHandIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-6 h-6" fill="#f4b400" aria-hidden="true">
      <path d="M18 11V6.5a1.5 1.5 0 0 0-3 0V11h-1V4.5a1.5 1.5 0 0 0-3 0V11h-1V5.5a1.5 1.5 0 0 0-3 0V12H6V8.5a1.5 1.5 0 0 0-3 0v6.2c0 3.7 2.8 6.8 6.5 7.2 3.8.4 7.5-2.1 8.4-5.8L18 11z" />
    </svg>
  );
}

function HornBugleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-6 h-6" fill="#f4b400" aria-hidden="true">
      <path d="M3 10.5v3h3.5l8 4.2c1.1.6 2.5-.2 2.5-1.5V7.8c0-1.3-1.4-2.1-2.5-1.5l-8 4.2H3zm15.5-2.5v8c1.4-.6 2.5-2.1 2.5-4s-1.1-3.4-2.5-4z" />
    </svg>
  );
}

function RunSprintIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-8 h-8" fill="#1a1410" aria-hidden="true">
      <circle cx="15.5" cy="4.5" r="2.1" />
      <path d="M14.2 7.5l-3.6.7-2.6 2.6 1.4 1.3 1.9-1.9 1.6-.3-1.7 4.2-3.7 1.9-2.5-.7-.5 1.9 3.3.9c.4.1.8 0 1.2-.2l2.9-1.5 1.5 3.1 1.9-.9-1.9-4.1 1.1-2.7 1.8 1.4c.3.2.7.3 1.1.2l2.7-.8-.5-1.9-2 .6-2.4-2c-.5-.5-1.3-.7-2-.5z" />
      <path d="M3 8h4M2 11.5h3.5M3.5 15H6" stroke="#1a1410" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

// --- Driving Mode Icons matching Attached Vehicle HUD Image ---

function ReverseArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="#e9c888" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 5v14" />
      <path d="M7 14l5 5 5-5" />
    </svg>
  );
}

function ExitDoorIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="#f4ecd8" strokeWidth="2.0" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M13 4H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h6" />
      <path d="M10 12h10" />
      <path d="M17 8l4 4-4 4" />
    </svg>
  );
}

function HandbrakeWheelIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="#f4ecd8" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="7.5" stroke="#e9c888" />
      <circle cx="12" cy="12" r="2.2" />
      <path d="M5 10.5h5M14 10.5h5M12 14.2v5" />
      <path d="M4.2 7.5A10 10 0 0 0 4.2 16.5" stroke="#f4b400" strokeWidth="1.6" />
      <path d="M19.8 7.5A10 10 0 0 1 19.8 16.5" stroke="#f4b400" strokeWidth="1.6" />
    </svg>
  );
}

function HeadlightBeamIcon({ active }: { active: boolean }) {
  const stroke = active ? '#f4b400' : '#e9c888';
  return (
    <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke={stroke} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M13 7c3.6 0 6 2 6 5s-2.4 5-6 5c-.9 0-1.5-.6-1.5-1.4V8.4c0-.8.6-1.4 1.5-1.4z" fill={active ? 'rgba(244,180,0,0.22)' : 'none'} />
      <path d="M4 9h4.5M3 12h5.5M4 15h4.5" />
    </svg>
  );
}

function BrakePedalIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-6 h-6" aria-hidden="true">
      <path d="M6 15.2l11.5-3.4c.8-.2 1.2-1.1.9-1.9-.5-1.2-1.8-2.2-3.4-2.1L12.5 9l-2.6-2.4-4 3.8C5 11.4 4.8 13.7 6 15.2z" fill="#fff7e6" />
      <rect x="4" y="17.5" width="16" height="2" rx="1" fill="#e9c888" />
    </svg>
  );
}

function AccelPedalIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-8 h-8" aria-hidden="true">
      <path d="M4.5 16.5l10.2-6.2c.9-.5 1.9-.1 2.1.9.3 1.4-.4 3.1-2 4.1l-8 4.4c-1.2.6-2.5-.2-2.6-1.5l.3-1.7z" fill="#1a1410" />
      <path d="M18.5 15V7" stroke="#1a1410" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M15.8 9.8L18.5 7l2.7 2.8" fill="none" stroke="#1a1410" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function TouchControls({
  playerMode,
  vehicleKind,
  crouching,
  headlightsOn,
  onInput,
  onToggleCrouch,
  onJump,
  onInteract,
  onHorn,
  onToggleHeadlights,
  onToggleWalkMode,
  onCycleCamera,
  onOrbitCamera,
  onToggleGpsMap,
}: TouchControlsProps) {
  const isShort = useShortLandscape();
  const camDragRef = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const heldPointersRef = useRef<Map<string, number>>(new Map());

  const bindHold = (key: string, downPatch: Partial<VehicleInput>, upPatch: Partial<VehicleInput>) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      heldPointersRef.current.set(key, e.pointerId);
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        // ignore synthetic events
      }
      onInput(downPatch);
    },
    onPointerUp: (e: React.PointerEvent) => {
      if (heldPointersRef.current.get(key) !== e.pointerId) return;
      heldPointersRef.current.delete(key);
      e.stopPropagation();
      onInput(upPatch);
    },
    onPointerCancel: (e: React.PointerEvent) => {
      if (heldPointersRef.current.get(key) !== e.pointerId) return;
      heldPointersRef.current.delete(key);
      e.stopPropagation();
      onInput(upPatch);
    },
  });

  // Camera / Rotate drag+tap handler (tap cycles angle, drag smoothly rotates 360°)
  const camHandlers = {
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      camDragRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        // ignore synthetic events
      }
    },
    onPointerMove: (e: React.PointerEvent) => {
      const st = camDragRef.current;
      if (!st || st.id !== e.pointerId) return;
      const dx = e.clientX - st.x;
      const dy = e.clientY - st.y;
      if (Math.hypot(dx, dy) > 4) st.moved = true;
      st.x = e.clientX;
      st.y = e.clientY;
      onOrbitCamera(-dx * 0.012, dy * 0.008);
    },
    onPointerUp: (e: React.PointerEvent) => {
      const st = camDragRef.current;
      if (!st || st.id !== e.pointerId) return;
      e.stopPropagation();
      const didDrag = st.moved;
      camDragRef.current = null;
      if (!didDrag) onCycleCamera();
    },
    onPointerCancel: () => {
      camDragRef.current = null;
    },
  };

  const stickSize = isShort ? 88 : 112;
  const knobSize = isShort ? 36 : 46;
  const leftAnchor = isShort ? 'bottom-[82px] left-2.5' : 'bottom-[116px] left-5';

  // Exact scale sizes for crisp alignment on both mobile landscape (844x390) and desktop (1440x900)
  const smBtn = isShort ? 44 : 52;
  const mdBtn = isShort ? 48 : 56;
  const steerBtn = isShort ? 58 : 68;
  const lgBtn = isShort ? 62 : 76;

  if (playerMode === 'walking') {
    return (
      <>
        {/* Bottom-Left Walk Cluster: Crouch + Jump beside Move Analog Stick */}
        <div className={`fixed ${leftAnchor} z-10 pointer-events-none flex items-center gap-2.5`}>
          <div className="flex flex-col gap-2 pointer-events-auto pb-4">
            <CircleButton
              size={isShort ? 38 : 44}
              ariaLabel={crouching ? 'Stand up' : 'Crouch'}
              testId="crouch-btn"
              active={crouching}
              onClick={onToggleCrouch}
            >
              <CrouchIcon active={crouching} />
            </CircleButton>
            <CircleButton
              size={isShort ? 38 : 44}
              ariaLabel="Jump"
              testId="jump-btn"
              onClick={onJump}
            >
              <JumpIcon />
            </CircleButton>
          </div>

          <div className="pointer-events-auto">
            <AnalogStick
              size={stickSize}
              knobSize={knobSize}
              label="Move"
              onMove={(nx, ny) => onInput({ joyX: nx, joyY: ny })}
              onRelease={() => onInput({ joyX: undefined, joyY: undefined })}
            />
          </div>
        </div>

        {/* Bottom-Right Walk Action Cluster */}
        <div
          data-testid="walk-action-cluster"
          className={`fixed z-10 pointer-events-none ${
            isShort ? 'bottom-2 right-2.5 w-[236px] h-[212px]' : 'bottom-4 right-5 w-[268px] h-[252px]'
          }`}
        >
          <div className="absolute pointer-events-auto" style={{ top: 0, right: 0 }}>
            <CircleButton
              size={smBtn}
              label="Map / GPS"
              ariaLabel="Open full Pune GPS map"
              testId="gps-map-btn"
              onClick={onToggleGpsMap}
            >
              <MapGpsIcon />
            </CircleButton>
          </div>

          <div
            className="absolute pointer-events-auto"
            style={{ top: isShort ? 18 : 26, right: isShort ? 66 : 78 }}
          >
            <CircleButton
              size={mdBtn}
              label="Camera / Rotate"
              ariaLabel="Cycle camera angle or drag to rotate 360 view"
              testId="camera-rotate-btn"
              pointerHandlers={camHandlers}
            >
              <CameraRotateIcon />
            </CircleButton>
          </div>

          <div className="absolute pointer-events-auto" style={{ top: isShort ? 70 : 84, right: 0 }}>
            <CircleButton
              size={mdBtn}
              label="Drive / Mount"
              ariaLabel="Mount nearest vehicle"
              testId="drive-mount-btn"
              onClick={onToggleWalkMode}
            >
              <VehicleMountIcon kind={vehicleKind} />
            </CircleButton>
          </div>

          <div
            className="absolute pointer-events-auto"
            style={{ top: isShort ? 74 : 90, right: isShort ? 136 : 160 }}
          >
            <CircleButton
              size={mdBtn}
              label="Interact / Pick Up"
              ariaLabel="Interact with nearby chai, ride pickup, temple, or monument"
              testId="interact-btn"
              onClick={onInteract}
            >
              <InteractHandIcon />
            </CircleButton>
          </div>

          <div
            className="absolute pointer-events-auto"
            style={{ bottom: 2, right: isShort ? 140 : 166 }}
          >
            <CircleButton
              size={smBtn}
              label="Horn"
              ariaLabel="Honk horn"
              testId="horn-circle-btn"
              onClick={onHorn}
            >
              <HornBugleIcon />
            </CircleButton>
          </div>

          <div
            className="absolute pointer-events-auto"
            style={{ bottom: 0, right: isShort ? 62 : 74 }}
          >
            <CircleButton
              size={lgBtn}
              gold
              label="Run / Sprint"
              ariaLabel="Hold to run and sprint"
              testId="run-sprint-btn"
              pointerHandlers={bindHold('walk-sprint', { boost: true }, { boost: undefined })}
            >
              <RunSprintIcon />
            </CircleButton>
          </div>
        </div>
      </>
    );
  }

  // --- DRIVING MODE CONTROLS (Exact Layout from Target Mockup Image) ---
  return (
    <>
      {/* Bottom-Left Steering & Reverse Cluster directly above Speedometer */}
      <div
        data-testid="touch-steer-controls"
        className={`fixed z-10 pointer-events-none flex flex-col items-center gap-2 ${
          isShort ? 'bottom-[82px] left-10' : 'bottom-[116px] left-14'
        }`}
      >
        <div className="pointer-events-auto">
          <CircleButton
            size={isShort ? 42 : 48}
            label="Reverse"
            ariaLabel="Reverse vehicle"
            testId="drive-reverse-btn"
            pointerHandlers={bindHold('drive-reverse', { throttle: -1 }, { throttle: undefined })}
          >
            <ReverseArrowIcon />
          </CircleButton>
        </div>

        <div className="flex items-center gap-3 pointer-events-auto">
          <CircleButton
            size={steerBtn}
            ariaLabel="Steer left"
            testId="steer-left-btn"
            pointerHandlers={bindHold('steer-left', { steer: 1 }, { steer: undefined })}
          >
            <ChevronLeft className="w-8 h-8 text-[#fff7e6]" strokeWidth={2.5} />
          </CircleButton>
          <CircleButton
            size={steerBtn}
            ariaLabel="Steer right"
            testId="steer-right-btn"
            pointerHandlers={bindHold('steer-right', { steer: -1 }, { steer: undefined })}
          >
            <ChevronRight className="w-8 h-8 text-[#fff7e6]" strokeWidth={2.5} />
          </CircleButton>
        </div>
      </div>

      {/* Bottom-Right Vehicle Cluster: EXIT, HORN, HANDBRAKE, HEADLIGHT, BRAKE, ACCEL */}
      <div
        data-testid="touch-drive-controls"
        className={`fixed z-10 pointer-events-none ${
          isShort ? 'bottom-2 right-2.5 w-[236px] h-[206px]' : 'bottom-4 right-5 w-[272px] h-[238px]'
        }`}
      >
        {/* EXIT (top-right directly under minimap) */}
        <div className="absolute pointer-events-auto" style={{ top: 0, right: 0 }}>
          <CircleButton
            size={smBtn}
            label="Exit"
            ariaLabel="Exit vehicle and walk"
            testId="drive-mount-btn"
            onClick={onToggleWalkMode}
          >
            <ExitDoorIcon />
          </CircleButton>
        </div>

        {/* HORN (upper middle-right) */}
        <div
          className="absolute pointer-events-auto"
          style={{ top: isShort ? 34 : 40, right: isShort ? 68 : 82 }}
        >
          <CircleButton
            size={mdBtn}
            label="Horn"
            ariaLabel="Honk horn"
            testId="drive-horn-btn"
            onClick={onHorn}
          >
            <HornBugleIcon />
          </CircleButton>
        </div>

        {/* HANDBRAKE (inner-left middle) */}
        <div
          className="absolute pointer-events-auto"
          style={{ top: isShort ? 66 : 78, right: isShort ? 138 : 168 }}
        >
          <CircleButton
            size={mdBtn}
            label="Handbrake"
            ariaLabel="Hold handbrake to drift"
            testId="drive-handbrake-btn"
            pointerHandlers={bindHold('drive-handbrake', { drift: true }, { drift: undefined })}
          >
            <HandbrakeWheelIcon />
          </CircleButton>
        </div>

        {/* HEADLIGHT (bottom-left toggle) */}
        <div
          className="absolute pointer-events-auto"
          style={{ bottom: 0, right: isShort ? 148 : 178 }}
        >
          <CircleButton
            size={smBtn}
            active={headlightsOn}
            label="Headlight"
            ariaLabel={headlightsOn ? 'Turn headlights off' : 'Turn headlights on'}
            testId="drive-headlight-btn"
            onClick={onToggleHeadlights}
          >
            <HeadlightBeamIcon active={headlightsOn} />
          </CircleButton>
        </div>

        {/* BRAKE (bottom-center pedal) */}
        <div
          className="absolute pointer-events-auto"
          style={{ bottom: 2, right: isShort ? 78 : 94 }}
        >
          <CircleButton
            size={isShort ? 54 : 62}
            label="Brake"
            ariaLabel="Brake vehicle"
            testId="drive-brake-btn"
            pointerHandlers={bindHold('drive-brake', { brake: true }, { brake: undefined })}
          >
            <BrakePedalIcon />
          </CircleButton>
        </div>

        {/* ACCEL (hero gold pedal at bottom-right corner) */}
        <div
          className="absolute pointer-events-auto"
          style={{ bottom: 2, right: 0 }}
        >
          <CircleButton
            size={lgBtn}
            gold
            label="Accel"
            ariaLabel="Accelerate vehicle"
            testId="drive-gas-btn"
            pointerHandlers={bindHold('drive-accel', { throttle: 1 }, { throttle: undefined })}
          >
            <AccelPedalIcon />
          </CircleButton>
        </div>
      </div>
    </>
  );
}

