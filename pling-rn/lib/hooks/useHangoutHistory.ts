import { useCallback, useEffect, useState } from 'react';
import { collection, doc, setDoc, getDocs, query, orderBy, limit, serverTimestamp } from '@/lib/firebase';
import { db } from '@/lib/firebase';
import { USE_FIREBASE } from '@/lib/config';
import { MOCK_HISTORY } from '@/data/mock';
import type { HangoutHistory } from '@/lib/types';

/** Archive a completed hangout into a user's private history. Idempotent — keyed by the source
    hangout id, so every client archiving the same hangout (and re-runs) collapse to one record. */
export async function archiveHangout(uid: string, record: Omit<HangoutHistory, 'endedAt'>) {
  await setDoc(
    doc(db, 'users', uid, 'hangoutHistory', record.id),
    { ...record, endedAt: serverTimestamp() },
    { merge: true },
  );
}

/** Fetch-on-demand hangout history (newest first). Mock → MOCK_HISTORY. Low read-cost: a getDocs on
    mount + manual refresh (no streaming listener), matching the Discover feed's pattern. */
export function useHangoutHistory(uid: string | null) {
  const [history, setHistory] = useState<HangoutHistory[]>(USE_FIREBASE ? [] : MOCK_HISTORY);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!USE_FIREBASE) { setHistory(MOCK_HISTORY); return; }
    if (!uid) { setHistory([]); return; }
    setLoading(true);
    try {
      const snap = await getDocs(query(
        collection(db, 'users', uid, 'hangoutHistory'), orderBy('endedAt', 'desc'), limit(40),
      ));
      setHistory(snap.docs.map((d) => ({ id: d.id, ...d.data() } as HangoutHistory)));
    } catch { /* best-effort */ }
    setLoading(false);
  }, [uid]);

  useEffect(() => { refresh(); }, [refresh]);

  return { history, loading, refresh };
}
