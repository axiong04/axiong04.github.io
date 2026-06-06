import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { Group } from '@/lib/types';

/** Groups you're a member of. Events live in groups/{id}/events subcollection. */
export function useGroups(uid: string | null) {
  const [groups, setGroups] = useState<Group[]>([]);
  useEffect(() => {
    if (!uid) return;
    const q = query(collection(db, 'groups'), where('members', 'array-contains', uid));
    return onSnapshot(q, (snap) => {
      setGroups(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Group)));
    });
  }, [uid]);
  return groups;
}
