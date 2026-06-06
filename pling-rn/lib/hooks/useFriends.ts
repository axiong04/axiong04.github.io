import { useEffect, useState } from 'react';
import { collection, onSnapshot, doc, query, documentId, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { Friend, UserDoc } from '@/lib/types';

/* Friends live under users/{uid}/friends/{friendUid}. We watch that list, then
   watch each friend's user doc for live presence. Two-stage listener.
   For scale, batch friend uids into `in` queries (<=10) — left simple here. */
export function useFriends(uid: string | null) {
  const [friendUids, setFriendUids] = useState<string[]>([]);
  const [friends, setFriends] = useState<Friend[]>([]);

  useEffect(() => {
    if (!uid) return;
    return onSnapshot(collection(db, 'users', uid, 'friends'), (snap) => {
      setFriendUids(snap.docs.map((d) => d.id));
    });
  }, [uid]);

  useEffect(() => {
    if (!uid || friendUids.length === 0) {
      setFriends([]);
      return;
    }
    // chunk into groups of 10 for `in` queries
    const chunks: string[][] = [];
    for (let i = 0; i < friendUids.length; i += 10) chunks.push(friendUids.slice(i, i + 10));
    const map = new Map<string, Friend>();
    const unsubs = chunks.map((ids) =>
      onSnapshot(query(collection(db, 'users'), where(documentId(), 'in', ids)), (snap) => {
        snap.docs.forEach((d) => {
          const u = d.data() as UserDoc;
          const sharesLoc = (u.shareLocationWith ?? []).includes(uid);
          map.set(d.id, {
            uid: d.id,
            name: u.name,
            initials: u.initials,
            status: u.status,
            location: sharesLoc ? u.location : null,
            freeUntil: u.freeUntil,
          });
        });
        setFriends([...map.values()]);
      })
    );
    return () => unsubs.forEach((u) => u());
  }, [uid, friendUids.join(',')]);

  return friends;
}
