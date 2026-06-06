import { doc, setDoc, collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';

/* Dev-only: seed a little data for the signed-in user so the live screens have
   something to show. Call once from a temporary button, then delete it.
   NOTE: friend user docs here are fake placeholders; real friends come from
   contacts import + their own accounts. */
export async function seedDemo(uid: string) {
  const friends = [
    { uid: 'demo_hy', name: 'Helen Yan', initials: 'HY', status: 'free' },
    { uid: 'demo_nl', name: 'Nik Lako', initials: 'NL', status: 'free' },
    { uid: 'demo_ag', name: 'Ansh Gupta', initials: 'AG', status: 'busy' },
  ] as const;

  for (const f of friends) {
    await setDoc(doc(db, 'users', f.uid), {
      name: f.name, phone: '', initials: f.initials, status: f.status,
      freeUntil: null, location: f.status === 'free' ? 'On campus' : null,
      shareLocationWith: [uid],
    });
    await setDoc(doc(db, 'users', uid, 'friends', f.uid), { since: serverTimestamp() });
  }

  await addDoc(collection(db, 'hangouts'), {
    hostId: 'demo_hy', emoji: '☕', title: 'Coffee run', place: 'Berry Café',
    when: 'now', durationMins: 60, members: ['demo_hy', uid],
    rsvps: { demo_hy: 'going' }, code: 'K7Q2', createdAt: serverTimestamp(),
  });

  await setDoc(doc(db, 'groups', 'demo_gym'), {
    name: 'Lifting Monkeys', emoji: '🏋️', members: [uid, 'demo_nl', 'demo_ag'],
    heat: [[0, 0, 2, 1], [0, 1, 3, 0], [0, 0, 1, 2], [0, 0, 3, 3], [0, 0, 3, 1], [1, 2, 3, 0], [0, 0, 3, 0]],
  });
}
