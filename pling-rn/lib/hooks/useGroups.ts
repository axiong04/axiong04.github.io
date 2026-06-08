import { useEffect, useState } from 'react';
import {
  collection, onSnapshot, query, where, doc, addDoc, updateDoc,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { Group, GroupEvent, Rsvp } from '@/lib/types';

/** Groups you're a member of. Events live in groups/{id}/events subcollection. */
export function useGroups(uid: string | null) {
  const [groups, setGroups] = useState<Group[]>([]);
  useEffect(() => {
    if (!uid) { setGroups([]); return; }
    const q = query(collection(db, 'groups'), where('members', 'array-contains', uid));
    return onSnapshot(q, (snap) => {
      setGroups(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Group)));
    });
  }, [uid]);
  return groups;
}

/** Live events of one group (the open workspace). */
export function useGroupEvents(groupId: string | null) {
  const [events, setEvents] = useState<GroupEvent[]>([]);
  useEffect(() => {
    if (!groupId) { setEvents([]); return; }
    return onSnapshot(collection(db, 'groups', groupId, 'events'), (snap) => {
      setEvents(snap.docs.map((d) => ({ id: d.id, ...d.data() } as GroupEvent)));
    });
  }, [groupId]);
  return events;
}

export async function createGroup(name: string, emoji: string, memberUids: string[]) {
  return addDoc(collection(db, 'groups'), {
    name, emoji, members: memberUids,
    heat: Array.from({ length: 7 }, () => [0, 0, 0, 0]),
  });
}

export async function proposeEvent(groupId: string, ev: Omit<GroupEvent, 'id'>) {
  return addDoc(collection(db, 'groups', groupId, 'events'), ev);
}

export async function setEventRsvp(groupId: string, eventId: string, uid: string, choice: Rsvp) {
  await updateDoc(doc(db, 'groups', groupId, 'events', eventId), { [`rsvps.${uid}`]: choice });
}
