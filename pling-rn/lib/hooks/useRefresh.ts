import { useCallback, useState } from 'react';

/* Pull-to-refresh affordance. All live data streams over Firestore listeners, so there's
   nothing to actually re-fetch — the spinner is a moment of reassurance (and a re-render
   nudge for derived values like countdowns/distances). Spin briefly, then settle. */
export function usePullRefresh(durationMs = 700): { refreshing: boolean; onRefresh: () => void } {
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), durationMs);
  }, [durationMs]);
  return { refreshing, onRefresh };
}
