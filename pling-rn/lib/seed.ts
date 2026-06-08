import { doc, setDoc, collection, addDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';

/* Dev-only: seed demo data for the signed-in user so the live (USE_FIREBASE=true)
   screens have something to show. Run ONCE from Settings → "Seed demo data"
   (only visible when USE_FIREBASE is true), then you can delete the button.

   The friend user docs are placeholders (no real accounts behind them); in
   production friends come from contacts import + their own sign-ups. Mirrors the
   mock demo (data/mock.ts) so the live app looks like the prototype. */

const minsFromNow = (m: number) => Timestamp.fromMillis(Date.now() + m * 60_000);

type Seed = { uid: string; name: string; initials: string; status: 'free' | 'busy' | 'offline'; loc: string | null; freeMins: number | null; color: string };
const FRIENDS: Seed[] = [
  { uid: 'demo_ec', name: 'Emily Carter', initials: 'EC', status: 'free', loc: 'Thompson Library', freeMins: 30, color: 'indigo' },
  { uid: 'demo_at', name: 'Ashley Turner', initials: 'AT', status: 'free', loc: 'Caffe Apropos', freeMins: 15, color: 'rose' },
  { uid: 'demo_jm', name: 'Jacob Miller', initials: 'JM', status: 'free', loc: 'RPAC Gym', freeMins: 60, color: 'blue' },
  { uid: 'demo_mb', name: 'Michael Brooks', initials: 'MB', status: 'busy', loc: null, freeMins: null, color: 'slate' },
  { uid: 'demo_df', name: 'Daniel Foster', initials: 'DF', status: 'busy', loc: null, freeMins: null, color: 'teal' },
  { uid: 'demo_sb', name: 'Sarah Bennett', initials: 'SB', status: 'offline', loc: null, freeMins: null, color: 'violet' },
  { uid: 'demo_ky', name: 'Kayla Yeung', initials: 'KY', status: 'free', loc: 'Caffe Apropos', freeMins: 45, color: 'fuchsia' },
  { uid: 'demo_gn', name: 'Grace Nguyen', initials: 'GN', status: 'busy', loc: null, freeMins: null, color: 'amber' },
  { uid: 'demo_jp', name: 'Jisoo Park', initials: 'JP', status: 'free', loc: 'Oxley Hall', freeMins: null, color: 'violet' },
  { uid: 'demo_cr', name: 'Camila Reyes', initials: 'CR', status: 'free', loc: 'Sullivant Hall', freeMins: 20, color: 'rose' },
  { uid: 'demo_dm', name: 'Diego Morales', initials: 'DM', status: 'busy', loc: null, freeMins: null, color: 'blue' },
  { uid: 'demo_kz', name: 'Kevin Zhang', initials: 'KZ', status: 'offline', loc: null, freeMins: null, color: 'slate' },
];

export async function seedDemo(uid: string) {
  // 1) friend user docs + your friend edges
  for (const f of FRIENDS) {
    await setDoc(doc(db, 'users', f.uid), {
      name: f.name, phone: '', initials: f.initials, avatarColor: f.color, status: f.status,
      freeUntil: f.freeMins != null ? minsFromNow(f.freeMins) : null,
      location: f.loc,
      shareLocationWith: f.loc ? [uid] : [], // share location back with you
    });
    await setDoc(doc(db, 'users', uid, 'friends', f.uid), { since: serverTimestamp() });
  }

  // 1b) star a couple favorites on your own doc (merge — keeps your name/avatar)
  await setDoc(doc(db, 'users', uid), { favorites: ['demo_ec', 'demo_at'] }, { merge: true });

  // 2) circles (groups) you belong to
  await setDoc(doc(db, 'groups', 'demo_gym'), {
    name: 'Lifting Monkeys', emoji: '🏋️', members: [uid, 'demo_jm', 'demo_mb', 'demo_at'],
    heat: [[0, 0, 2, 1], [0, 1, 3, 0], [0, 0, 1, 2], [0, 0, 3, 3], [0, 0, 3, 1], [1, 2, 3, 0], [0, 0, 3, 0]],
  });
  await setDoc(doc(db, 'groups', 'demo_study'), {
    name: 'Study Squad', emoji: '📚', members: [uid, 'demo_ec', 'demo_at', 'demo_df', 'demo_mb'],
    heat: [[0, 1, 0, 0], [1, 4, 1, 0], [0, 1, 0, 0], [1, 4, 2, 0], [0, 2, 1, 0], [0, 0, 1, 0], [0, 3, 2, 0]],
  });
  await setDoc(doc(db, 'groups', 'demo_roomies'), {
    name: 'Roommates', emoji: '🏠', members: [uid, 'demo_sb', 'demo_mb'],
    heat: [[0, 0, 2, 2], [0, 0, 1, 2], [0, 0, 2, 1], [0, 0, 2, 2], [0, 0, 1, 1], [1, 1, 2, 2], [1, 1, 2, 1]],
  });
  // a group event (subcollection)
  await setDoc(doc(db, 'groups', 'demo_gym', 'events', 'e1'), {
    emoji: '🏀', title: 'Pickup at RPAC', place: 'RPAC Gym', when: 'Today · 4:00 PM',
    rsvps: { demo_jm: 'going', demo_at: 'maybe' },
  });

  // 3) private hangouts you're invited to / hosting
  await addDoc(collection(db, 'hangouts'), {
    hostId: 'demo_ec', emoji: '☕', title: 'Coffee run', place: 'Berry Café',
    when: 'Now', durationMins: 60, members: ['demo_ec', 'demo_at', uid],
    rsvps: { demo_ec: 'going', demo_at: 'going' }, code: 'K7Q2', createdAt: serverTimestamp(),
  });
  await addDoc(collection(db, 'hangouts'), {
    hostId: uid, emoji: '🎮', title: 'Smash night', place: 'My place',
    when: 'Tonight · 8:00 PM', durationMins: null, members: [uid, 'demo_jm', 'demo_df'],
    rsvps: { [uid]: 'going', demo_jm: 'going' }, code: 'P3X9', createdAt: serverTimestamp(),
  });

  // 4a) a pending friend request — a user who is NOT yet your friend (no edge), with an
  //     'Add' pling addressed to you. Accept it in "New Plings" to create the mutual edge.
  await setDoc(doc(db, 'users', 'demo_req'), {
    name: 'Nora Whitfield', phone: '', initials: 'NW', avatarColor: 'teal', status: 'free',
    freeUntil: minsFromNow(40), location: 'Mirror Lake', shareLocationWith: [],
  });
  await addDoc(collection(db, 'plings'), {
    toUid: uid, fromUid: 'demo_req', fromName: 'Nora Whitfield', emoji: '👋',
    text: 'Nora Whitfield wants to be friends', action: 'Add', read: false, createdAt: serverTimestamp(),
  });

  // 4b) a couple of plings (notifications) addressed to you
  await addDoc(collection(db, 'plings'), {
    toUid: uid, fromUid: 'demo_ec', fromName: 'Emily Carter', emoji: '👋',
    text: 'Emily Carter plinged you — free for 30 min', action: 'Reply', read: false, createdAt: serverTimestamp(),
  });
  await addDoc(collection(db, 'plings'), {
    toUid: uid, fromUid: 'demo_jm', fromName: 'Jacob Miller', emoji: '🏀',
    text: 'Jacob started a pickup game at RPAC', action: 'Join', read: false, createdAt: serverTimestamp(),
  });
}
