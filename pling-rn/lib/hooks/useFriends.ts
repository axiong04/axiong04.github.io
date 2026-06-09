import { useEffect, useState } from 'react';
import {
  collection, onSnapshot, doc, getDoc, query, documentId, where, getDocs, addDoc,
  setDoc, deleteDoc, arrayUnion, arrayRemove, serverTimestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { Friend, UserDoc } from '@/lib/types';

/** Live set of your starred friend uids (users/{uid}.favorites). */
export function useFavorites(uid: string | null) {
  const [favs, setFavs] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!uid) { setFavs(new Set()); return; }
    return onSnapshot(doc(db, 'users', uid), (snap) => {
      setFavs(new Set((snap.data() as Partial<UserDoc>)?.favorites ?? []));
    });
  }, [uid]);
  return favs;
}

/** Star / unstar a friend (persisted on your user doc). merge: create-or-update. */
export async function toggleFavorite(uid: string, friendUid: string, on: boolean) {
  await setDoc(doc(db, 'users', uid), {
    favorites: on ? arrayUnion(friendUid) : arrayRemove(friendUid),
  }, { merge: true });
}

/** Remove a friend — drops YOUR edge (the peer keeps theirs until they remove you too). */
export async function removeFriend(myUid: string, friendUid: string) {
  await deleteDoc(doc(db, 'users', myUid, 'friends', friendUid));
}

/** Per-friend location sharing: add/remove a friend from your shareLocationWith list. */
export async function toggleShareLocationWith(myUid: string, friendUid: string, on: boolean) {
  await setDoc(doc(db, 'users', myUid), {
    shareLocationWith: on ? arrayUnion(friendUid) : arrayRemove(friendUid),
  }, { merge: true });
}

/** normalize to E.164 (default US +1 when no country code) — must match auth.tsx */
const e164 = (p: string) => { const d = p.replace(/[^\d+]/g, ''); return d.startsWith('+') ? d : '+1' + d; };

export type AddFriendResult =
  | { ok: true; name: string }
  | { ok: false; reason: 'self' | 'notfound' | 'exists' | 'error'; message?: string };

/* Send a friend REQUEST by phone number. Looks up the user whose `phone` matches and creates
   an 'Add' pling addressed to them — it lands in their "New Plings" feed where they Accept
   (writes the mutual edge) or Decline. No auto-add: requires consent. The reciprocal edge on
   accept needs the friends rule allowing a user to add THEMSELVES to another's list. */
export async function addFriendByPhone(myUid: string, rawPhone: string): Promise<AddFriendResult> {
  const phone = e164(rawPhone);
  try {
    const snap = await getDocs(query(collection(db, 'users'), where('phone', '==', phone)));
    if (snap.empty) return { ok: false, reason: 'notfound' };
    const target = snap.docs[0];
    if (target.id === myUid) return { ok: false, reason: 'self' };

    // already friends? (edge exists)
    const edge = await getDoc(doc(db, 'users', myUid, 'friends', target.id));
    if (edge.exists()) return { ok: false, reason: 'exists' };

    const me = await getDoc(doc(db, 'users', myUid));
    const myName = (me.data() as Partial<UserDoc>)?.name ?? 'Someone';
    await addDoc(collection(db, 'plings'), {
      toUid: target.id, fromUid: myUid, fromName: myName, emoji: '👋',
      text: `${myName} wants to be friends`, action: 'Add', read: false, createdAt: serverTimestamp(),
    });
    return { ok: true, name: (target.data() as Partial<UserDoc>)?.name ?? 'Friend' };
  } catch (e: any) {
    return { ok: false, reason: 'error', message: e?.message };
  }
}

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
            avatarColor: u.avatarColor,
            photoURL: u.photoURL,
            status: u.status,
            location: sharesLoc ? u.location : null,
            geo: sharesLoc ? (u.geo ?? undefined) : undefined,
            schedule: u.schedule,
            freeUntil: u.freeUntil,
          });
        });
        // stable order (by uid) so the index-based "Recommended" tiebreak doesn't reshuffle across snapshots
        setFriends([...map.values()].sort((a, b) => (a.uid < b.uid ? -1 : 1)));
      })
    );
    return () => unsubs.forEach((u) => u());
  }, [uid, friendUids.join(',')]);

  return friends;
}
