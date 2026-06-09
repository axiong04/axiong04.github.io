import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where, documentId } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { UserDoc, Availability } from '@/lib/types';

/** Minimal profile resolved from a uid — for rendering group members / plan guests. */
export type MiniUser = {
  uid: string; name: string; initials: string; avatarColor?: string; photoURL?: string;
  status: Availability; statusText: string; schedule?: string[];
};

function statusText(x: UserDoc): string {
  if (x.status === 'free') return 'Free now';
  if (x.status === 'busy') return 'Busy';
  return 'No status yet';
}

/* Watch a set of user docs (presence) and return a uid→MiniUser map. Chunks into
   `in` queries (≤10 ids each). Used by Circles + Plans to resolve member uids to
   names/initials/status. Empty list → empty map (and no listeners). */
export function useUsers(uids: string[]) {
  const [map, setMap] = useState<Map<string, MiniUser>>(new Map());
  const key = [...new Set(uids)].sort().join(',');
  useEffect(() => {
    const ids = key ? key.split(',') : [];
    if (ids.length === 0) { setMap(new Map()); return; }
    const chunks: string[][] = [];
    for (let i = 0; i < ids.length; i += 10) chunks.push(ids.slice(i, i + 10));
    const acc = new Map<string, MiniUser>();
    const unsubs = chunks.map((c) =>
      onSnapshot(query(collection(db, 'users'), where(documentId(), 'in', c)), (snap) => {
        snap.docs.forEach((d) => {
          const x = d.data() as UserDoc;
          acc.set(d.id, { uid: d.id, name: x.name, initials: x.initials, avatarColor: x.avatarColor, photoURL: x.photoURL, status: x.status, statusText: statusText(x), schedule: x.schedule });
        });
        setMap(new Map(acc));
      })
    );
    return () => unsubs.forEach((f) => f());
  }, [key]);
  return map;
}
