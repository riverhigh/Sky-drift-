import { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`font-display flex items-center justify-center gap-1.5 rounded-lg bg-cyan-400/20 hover:bg-cyan-400/35 border border-cyan-400/60 text-cyan-100 font-bold tracking-wider cursor-pointer transition-colors ${
          compact ? 'px-2.5 py-1.5 text-[10px]' : 'px-4 py-2 text-xs'
        }`}
      >
        <Download className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
        <span>INSTALL APP</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`font-display flex items-center justify-center gap-1.5 rounded-lg bg-cyan-400/15 hover:bg-cyan-400/30 border border-cyan-400/45 text-cyan-200 font-bold tracking-wider cursor-pointer transition-colors ${
            compact ? 'px-2.5 py-1.5 text-[10px]' : 'px-3.5 py-2 text-xs'
          }`}
        >
          <Download className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
          <span>ADD TO HOME</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
            <div className="w-[min(360px,92vw)] rounded-2xl bg-slate-950 border border-cyan-400/40 p-5 shadow-2xl space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-white tracking-wide">
                  Install Skyline Drift
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                1. Tap the <strong>Share</strong> button in Safari&apos;s toolbar.<br />
                2. Scroll down and tap <strong>Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-display text-xs font-bold cursor-pointer"
              >
                GOT IT
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
