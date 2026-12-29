import { useEffect, useState } from 'react';

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      className="fixed bottom-3 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium text-[#fff7e6] shadow-lg"
      style={{
        backgroundColor: 'rgba(26, 20, 16, 0.92)',
        border: '1px solid rgba(244, 180, 0, 0.5)',
      }}
    >
      <span className="h-2 w-2 rounded-full bg-[#f4b400] animate-pulse" />
      <span>Offline Mode — Playing from cached assets</span>
    </div>
  );
}
