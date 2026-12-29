import type { GameSnapshot } from '../game/state';
import { PWAInstallButton } from './PWAInstallButton';

interface StatusModalProps {
  snap: GameSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
  onContinueExploring: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function StatusModal({
  snap,
  onResume,
  onRestart,
  onTitle,
  onContinueExploring,
}: StatusModalProps) {
  const isVictory = snap.phase === 'victory';

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-4"
      style={{ backgroundColor: 'rgba(18, 13, 10, 0.62)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="status-modal-title"
    >
      <div
        className="w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-xl p-5 sm:p-7 text-[#fff7e6]"
        style={{
          backgroundColor: '#231b15',
          border: '1px solid rgba(244, 180, 0, 0.35)',
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.5)',
        }}
      >
        <h2 id="status-modal-title" className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#fff7e6]">
          {isVictory ? 'Pune Explored!' : 'Paused'}
        </h2>
        <p className="text-xs sm:text-sm text-[#e6d5b8] mt-1">
          {isVictory
            ? 'You stamped all fifteen landmarks across Old Pune, forts, wadas, mandirs, and lakes.'
            : 'Take a quick chai break before rolling back onto Laxmi Road.'}
        </p>

        {/* Mastery / Progress Stats */}
        <div className="grid grid-cols-3 gap-3 my-4 sm:my-6 py-3 sm:py-4 border-y border-white/10">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#e9c888]">
              Stamps
            </div>
            <div className="font-mono-hud text-lg sm:text-xl font-bold mt-0.5">
              {snap.stamps.length}/{snap.totalStamps}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#e9c888]">
              Total Fare
            </div>
            <div className="font-mono-hud text-lg sm:text-xl font-bold mt-0.5">
              ₹{snap.score}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#e9c888]">
              {isVictory ? 'Clear Time' : 'Rides'}
            </div>
            <div className="font-mono-hud text-lg sm:text-xl font-bold mt-0.5">
              {isVictory ? formatTime(snap.clearTime ?? snap.elapsedTime) : snap.ridesCompleted}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          {isVictory ? (
            <>
              <button
                type="button"
                onClick={onContinueExploring}
                className="flex-1 px-4 py-2.5 rounded-lg bg-[#f4b400] hover:bg-[#ffc726] text-[#1a1410] font-display font-bold text-sm cursor-pointer transition-colors"
              >
                Keep Exploring
              </button>
              <button
                type="button"
                data-start="true"
                onClick={onRestart}
                className="flex-1 px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-[#fff7e6] font-display font-bold text-sm cursor-pointer transition-colors"
              >
                Play Again
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onResume}
                className="flex-1 px-4 py-2.5 rounded-lg bg-[#f4b400] hover:bg-[#ffc726] text-[#1a1410] font-display font-bold text-sm cursor-pointer transition-colors"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-[#fff7e6] font-display font-bold text-sm cursor-pointer transition-colors"
              >
                Restart
              </button>
              <button
                type="button"
                onClick={onTitle}
                className="px-4 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-[#e6d5b8] font-medium text-sm cursor-pointer transition-colors"
              >
                Title
              </button>
            </>
          )}
        </div>
        <div className="mt-3 flex justify-center empty:hidden">
          <PWAInstallButton />
        </div>
      </div>
    </div>
  );
}
