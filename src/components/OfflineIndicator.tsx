import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-40 flex max-w-md items-center gap-2.5 rounded-lg border border-[#F7931A]/50 bg-[#121824] px-3.5 py-2.5 text-xs font-medium text-[#FDE68A] shadow-xl"
    >
      <WifiOff className="h-4 w-4 shrink-0 text-[#F7931A]" />
      <span>Offline mode — Local key tools work; network required for balance sync &amp; broadcast.</span>
    </div>
  );
}
