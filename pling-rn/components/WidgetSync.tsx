import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useMe, useMyFriends } from '@/lib/live';
import { USE_FIREBASE } from '@/lib/config';
import { syncWidget, takeWidgetPendingToggle } from '@/lib/widget';

/* Keeps the iOS home-screen widget in sync with live presence, and applies status flips the user
   made from the widget while the app was closed. Renders nothing. Mounted once under LiveProvider. */
export function WidgetSync() {
  const { me, setStatus } = useMe();
  const friends = useMyFriends();

  // Mirror presence → shared container whenever my status or the friend list changes.
  useEffect(() => {
    syncWidget(me ?? null, friends);
  }, [me?.status, me?.freeUntil, friends]); // eslint-disable-line react-hooks/exhaustive-deps

  // On foreground: drain a flip the widget's App Intent left, push it to the backend, then re-sync.
  useEffect(() => {
    const apply = () => {
      const pending = takeWidgetPendingToggle();
      if (!pending) return;
      if (USE_FIREBASE) {
        // widget defaults to a 1h window when flipping to available
        setStatus(pending.status === 'available' ? 'free' : 'busy', pending.status === 'available' ? 60 : null)
          .catch(() => {});
      }
    };
    apply(); // catch a toggle that happened while we were backgrounded before this mounted
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') apply(); });
    return () => sub.remove();
  }, [setStatus]);

  return null;
}
