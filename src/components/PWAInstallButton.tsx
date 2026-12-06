import React, { useState } from 'react';
import { MonitorDown, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#F7931A] px-3.5 py-1.5 text-xs font-semibold text-[#0B0F17] transition-colors hover:bg-[#FFA233] whitespace-nowrap shrink-0"
      >
        <MonitorDown className="h-3.5 w-3.5" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#2D3B4E] bg-[#182030] px-3.5 py-1.5 text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-[#222D42] whitespace-nowrap shrink-0"
        >
          <Share className="h-3.5 w-3.5 text-[#F7931A]" />
          <span>Install on iOS</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="w-full max-w-sm rounded-xl border border-[#263244] bg-[#121824] p-6 shadow-2xl">
              <div className="flex items-start justify-between gap-4">
                <h3 id="ios-install-title" className="text-base font-semibold text-[#F8FAFC]">
                  Install on iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close instructions"
                  className="rounded-lg p-1.5 text-[#94A3B8] hover:bg-[#182030] hover:text-[#F8FAFC]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-sm leading-relaxed text-[#CBD5E1]">
                <li>1. Tap the Share button in Safari toolbar.</li>
                <li>2. Scroll down and tap Add to Home Screen.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 min-h-[40px] w-full rounded-lg border border-[#2D3B4E] bg-[#182030] px-4 py-2 text-sm font-medium text-[#E2E8F0] transition-colors hover:bg-[#222D42]"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
