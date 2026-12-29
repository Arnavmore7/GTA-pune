import { PWAInstallButton } from './PWAInstallButton';

interface TitleScreenProps {
  bestScore: number;
  onStart: () => void;
}

export function TitleScreen({ bestScore, onStart }: TitleScreenProps) {
  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-3 sm:p-6 lg:p-10">
      {/* Upper-left calm negative space lockup */}
      <div className="max-w-md pointer-events-auto max-h-[92dvh] overflow-y-auto">
        <div
          className="rounded-xl p-3 sm:p-4 lg:p-5"
          style={{
            background: 'linear-gradient(135deg, rgba(24, 18, 13, 0.88) 0%, rgba(24, 18, 13, 0.58) 100%)',
          }}
        >
          {/* Bespoke inline SVG title lockup inspired by Shaniwar Wada arch & MH-12 auto-rickshaw plate */}
          <svg
            viewBox="0 0 380 120"
            className="w-44 sm:w-56 lg:w-[300px] h-auto mb-1.5 sm:mb-2.5"
            role="img"
            aria-label="Pune Drift"
          >
            <path
              d="M6 18 L18 18 L18 24 L26 24 L26 18 L38 18 L38 24 L46 24 L46 18 L58 18 L58 46 Q32 28 6 46 Z"
              fill="#f4b400"
              stroke="#1a1410"
              strokeWidth="2.5"
            />
            <rect x="20" y="34" width="24" height="12" rx="12" fill="#1a1410" />
            <circle cx="32" cy="40" r="3.5" fill="#e07a24" />
            <rect x="68" y="21" width="60" height="22" rx="4" fill="#f4b400" stroke="#1a1410" strokeWidth="2" />
            <text
              x="98"
              y="36"
              textAnchor="middle"
              fill="#1a1410"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="700"
              fontSize="12"
              letterSpacing="1"
            >
              MH-12
            </text>
            <text
              x="4"
              y="92"
              fill="#fff7e6"
              stroke="#1a1410"
              strokeWidth="6"
              paintOrder="stroke fill"
              fontFamily="Bricolage Grotesque, system-ui, sans-serif"
              fontWeight="800"
              fontSize="54"
              letterSpacing="-1.5"
            >
              Pune Drift
            </text>
            <line x1="6" y1="106" x2="220" y2="106" stroke="#f4b400" strokeWidth="3.5" strokeLinecap="round" />
            <line x1="230" y1="106" x2="262" y2="106" stroke="#e07a24" strokeWidth="3.5" strokeLinecap="round" />
          </svg>

          <p className="text-xs sm:text-sm lg:text-base text-[#f3e5cc] font-medium mb-2.5 sm:mb-4 max-w-sm leading-snug">
            Explore iconic Pune landmarks — enter Shaniwar Wada, Dagdusheth Mandir & Sinhagad Fort, visit the Airport, Zoo & Stadium, sip cutting chai, and rush express rides.
          </p>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3.5">
            <button
              type="button"
              data-start="true"
              onClick={onStart}
              className="px-5 py-2 sm:px-6 sm:py-2.5 lg:px-7 lg:py-3 rounded-lg bg-[#f4b400] hover:bg-[#ffc726] active:scale-[0.98] text-[#1a1410] font-display font-bold text-sm sm:text-base tracking-tight cursor-pointer transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fff7e6]"
              style={{ boxShadow: '0 6px 20px rgba(0, 0, 0, 0.35)' }}
            >
              Start Driving
            </button>
            <PWAInstallButton />
            {bestScore > 0 && (
              <span className="text-xs sm:text-sm font-mono-hud text-[#f3d9a4] hud-text-shadow">
                Best Fare ₹{bestScore}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Bottom safe-margin single flat control hint (desktop/tall viewports only) */}
      <div className="hidden [@media(min-width:1024px)_and_(min-height:540px)]:flex justify-center">
        <p
          className="text-xs sm:text-sm text-[#fff6e5] font-medium tracking-wide hud-text-shadow px-4 py-1.5 rounded-md text-center"
          style={{ backgroundColor: 'rgba(26, 20, 16, 0.62)' }}
        >
          WASD / Arrows Drive · V Switch Vehicle · F Walk (Joystick) · Drag 360° View · Space Drift · Shift Boost · Esc Pause
        </p>
      </div>
    </div>
  );
}
