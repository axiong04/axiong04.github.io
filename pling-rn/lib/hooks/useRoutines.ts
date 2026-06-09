import { useEffect, useState } from 'react';
import { collection, onSnapshot, doc, addDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { MockRoutine } from '@/data/mock';

/* Routines live in users/{uid}/routines/{id}. The doc shape matches MockRoutine
   minus the id, so the UI (which renders MockRoutine) needs no adapter. */
export type RoutineData = Omit<MockRoutine, 'id'>;

export function useRoutines(uid: string | null) {
  const [routines, setRoutines] = useState<MockRoutine[]>([]);
  useEffect(() => {
    if (!uid) { setRoutines([]); return; }
    return onSnapshot(collection(db, 'users', uid, 'routines'), (snap) => {
      setRoutines(snap.docs.map((d) => ({ id: d.id, ...(d.data() as RoutineData) })));
    });
  }, [uid]);
  return routines;
}

/* Firestore rejects any object containing an `undefined` value ("Unsupported field value:
   undefined") and aborts the WHOLE write — a common silent cause of "not saving" when an
   optional field (slots/start/end) is missing. Drop undefined keys before writing. */
function clean<T extends Record<string, unknown>>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

export async function createRoutine(uid: string, r: RoutineData) {
  return addDoc(collection(db, 'users', uid, 'routines'), clean(r as Record<string, unknown>));
}

export async function updateRoutine(uid: string, id: string, patch: Partial<RoutineData>) {
  await updateDoc(doc(db, 'users', uid, 'routines', id), clean(patch as Record<string, unknown>));
}

export async function deleteRoutineDoc(uid: string, id: string) {
  await deleteDoc(doc(db, 'users', uid, 'routines', id));
}
