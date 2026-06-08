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

export async function createRoutine(uid: string, r: RoutineData) {
  return addDoc(collection(db, 'users', uid, 'routines'), r);
}

export async function updateRoutine(uid: string, id: string, patch: Partial<RoutineData>) {
  await updateDoc(doc(db, 'users', uid, 'routines', id), patch as Record<string, unknown>);
}

export async function deleteRoutineDoc(uid: string, id: string) {
  await deleteDoc(doc(db, 'users', uid, 'routines', id));
}
