import { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, isMobile, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="flex items-center gap-2 rounded-lg bg-[#2a9d8f] hover:bg-[#31b2a3] active:scale-[0.98] px-4 py-2.5 text-xs sm:text-sm font-display font-bold text-[#fff7e6] shadow-md cursor-pointer transition-all"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Install Game App</span>
      </button>
    );
  }

  if (isIOS || isMobile) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className="flex items-center gap-2 rounded-lg bg-white/10 hover:bg-white/15 border border-[#f4b400]/40 px-3.5 py-2.5 text-xs sm:text-sm font-display font-semibold text-[#fff7e6] cursor-pointer transition-colors"
        >
          <Smartphone className="w-4 h-4 text-[#f4b400] shrink-0" />
          <span>Install on Phone</span>
        </button>

        {showGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 pointer-events-auto"
            role="dialog"
            aria-modal="true"
          >
            <div
              className="w-full max-w-sm rounded-xl p-5 text-[#fff7e6] shadow-2xl"
              style={{
                backgroundColor: '#231b15',
                border: '1px solid rgba(244, 180, 0, 0.45)',
              }}
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 className="font-display text-lg font-bold text-[#f4b400]">
                  {isIOS ? 'Install on iPhone / iPad' : 'Install on Android'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Close install guide"
                  className="p-1 rounded-md hover:bg-white/10 text-[#e6d5b8] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {isIOS ? (
                <p className="text-xs sm:text-sm text-[#e6d5b8] leading-relaxed">
                  1. Tap the <strong>Share</strong> icon in Safari.<br />
                  2. Scroll down and tap <strong>Add to Home Screen</strong>.<br />
                  3. Launch <strong>Pune Drift</strong> fullscreen from your home screen.
                </p>
              ) : (
                <p className="text-xs sm:text-sm text-[#e6d5b8] leading-relaxed">
                  1. Open this game link directly in <strong>Google Chrome</strong> (outside preview frames).<br />
                  2. Tap <strong>Install Game App</strong> or Chrome menu <strong>⋮ → Install app / Add to Home screen</strong>.<br />
                  3. Launches fullscreen in landscape with offline cache!
                </p>
              )}
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-4 w-full rounded-lg bg-[#f4b400] hover:bg-[#ffc726] py-2 text-sm font-display font-bold text-[#1a1410] cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
