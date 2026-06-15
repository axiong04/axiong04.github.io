import { doc, setDoc, deleteDoc, serverTimestamp, Timestamp } from '@/lib/firebase';
import { db } from '@/lib/firebase';
import { routinesToGrid } from '@/lib/schedule';

/* deterministic varied weekly schedule per demo friend (7×6 f|b) */
const demoSchedule = (i: number): string[] => {
  const grid = Array.from({ length: 7 }, () => Array.from({ length: 6 }, () => 'f'));
  for (const d of [i % 7, (i + 2) % 7, (i + 4) % 7]) grid[d][i % 6] = 'b'; // a recurring class/work block
  grid[(i + 1) % 7][4] = 'b'; // an evening commitment (slot 4 = Evening)
  return grid.map((r) => r.join(''));
};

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
  let i = 0;
  for (const f of FRIENDS) {
    const docData: Record<string, unknown> = {
      name: f.name, initials: f.initials, avatarColor: f.color, status: f.status,
      freeUntil: f.freeMins != null ? minsFromNow(f.freeMins) : null,
      shareLocationWith: f.loc ? [uid] : [], // share location back with you
    };
    docData.schedule = demoSchedule(i); // weekly availability for the THIS WEEK / heat views
    await setDoc(doc(db, 'users', f.uid), docData);
    // location now lives in the gated loc subdoc (not the open user doc) — spread around OSU so
    // distance computes once they share with you
    if (f.loc) {
      await setDoc(doc(db, 'users', f.uid, 'loc', 'current'), {
        location: f.loc, geo: { lat: 40.0035 + i * 0.0013, lng: -83.0305 + i * 0.0017 },
      });
    }
    await setDoc(doc(db, 'users', uid, 'friends', f.uid), { since: serverTimestamp() });
    i++;
  }

  // 1b) your own doc: favorites + default settings (merge — keeps name/avatar)
  await setDoc(doc(db, 'users', uid), {
    favorites: ['demo_ec', 'demo_at'],
    notificationPrefs: { plings: true, nudges: true, sounds: false, quiet: true },
    privacy: { location: false, active: true, receipts: true },
    calendarSync: true,
  }, { merge: true });

  // 1c) recurring routines (fixed ids so they can be removed on toggle-off)
  const myRoutines = [
    { emoji: '🏋️', name: 'Morning gym', when: '7:00 – 8:00 AM', days: [0, 2, 4], friends: ['JM', 'MB'], on: true, slots: [0], start: '07:00', end: '08:00' },
    { emoji: '📚', name: 'Library study block', when: '2:00 – 4:00 PM', days: [1, 3, 6], friends: ['EC', 'AT', 'DF'], on: true, slots: [1], start: '14:00', end: '16:00' },
  ];
  await setDoc(doc(db, 'users', uid, 'routines', 'demo_r1'), myRoutines[0]);
  await setDoc(doc(db, 'users', uid, 'routines', 'demo_r2'), myRoutines[1]);
  // your own schedule derived from those routines
  await setDoc(doc(db, 'users', uid), { schedule: routinesToGrid(myRoutines) }, { merge: true });

  // 2) circles (groups) you belong to. No `heat` field — Firestore rejects nested arrays
  //    (array-of-arrays) and aborts the whole write; heat is derived live from member
  //    schedules in groupToMock. Storing it here silently failed the entire group create.
  await setDoc(doc(db, 'groups', 'demo_gym'), {
    name: 'Lifting Monkeys', emoji: '🏋️', members: [uid, 'demo_jm', 'demo_mb', 'demo_at'],
  });
  await setDoc(doc(db, 'groups', 'demo_study'), {
    name: 'Study Squad', emoji: '📚', members: [uid, 'demo_ec', 'demo_at', 'demo_df', 'demo_mb'],
  });
  await setDoc(doc(db, 'groups', 'demo_roomies'), {
    name: 'Roommates', emoji: '🏠', members: [uid, 'demo_sb', 'demo_mb'],
  });
  // a group event (subcollection)
  await setDoc(doc(db, 'groups', 'demo_gym', 'events', 'e1'), {
    emoji: '🏀', title: 'Pickup at RPAC', place: 'RPAC Gym', when: 'Today · 4:00 PM',
    rsvps: { demo_jm: 'going', demo_at: 'maybe' },
  });

  // 3) private hangouts (fixed ids so they can be removed)
  await setDoc(doc(db, 'hangouts', 'demo_hang_coffee'), {
    hostId: 'demo_ec', emoji: '☕', title: 'Coffee run', place: 'Berry Café',
    when: 'Now', durationMins: 60, members: ['demo_ec', 'demo_at', uid],
    rsvps: { demo_ec: 'going', demo_at: 'going' }, code: 'K7Q2', createdAt: serverTimestamp(),
  });
  await setDoc(doc(db, 'hangouts', 'demo_hang_smash'), {
    hostId: uid, emoji: '🎮', title: 'Smash night', place: 'My place',
    when: 'Tonight · 8:00 PM', durationMins: null, members: [uid, 'demo_jm', 'demo_df'],
    rsvps: { [uid]: 'going', demo_jm: 'going' }, code: 'P3X9', createdAt: serverTimestamp(),
  });

  // 4a) a pending friend request (Nora) — not yet a friend (no edge)
  await setDoc(doc(db, 'users', 'demo_req'), {
    name: 'Nora Whitfield', phone: '', initials: 'NW', avatarColor: 'teal', status: 'free',
    freeUntil: minsFromNow(40), location: 'Mirror Lake', shareLocationWith: [],
  });
  await setDoc(doc(db, 'plings', 'demo_pling_req'), {
    toUid: uid, fromUid: 'demo_req', fromName: 'Nora Whitfield', emoji: '👋',
    text: 'Nora Whitfield wants to be friends', action: 'Add', read: false, createdAt: serverTimestamp(),
  });

  // 4b) a couple of plings addressed to you (fixed ids)
  await setDoc(doc(db, 'plings', 'demo_pling_ec'), {
    toUid: uid, fromUid: 'demo_ec', fromName: 'Emily Carter', emoji: '👋',
    text: 'Emily Carter plinged you — free for 30 min', action: 'Reply', read: false, createdAt: serverTimestamp(),
  });
  await setDoc(doc(db, 'plings', 'demo_pling_jm'), {
    toUid: uid, fromUid: 'demo_jm', fromName: 'Jacob Miller', emoji: '🏀',
    text: 'Jacob started a pickup game at RPAC', action: 'Join', read: false, createdAt: serverTimestamp(),
  });

  // mark dev data as on
  await setDoc(doc(db, 'users', uid), { devData: true }, { merge: true });
}

/* Remove everything seedDemo created (toggle the dev-data option off). Each delete is
   independent — partial permissions / already-gone docs don't block the rest. */
export async function unseedDemo(uid: string) {
  const del = (...path: string[]) => deleteDoc(doc(db, path[0], ...path.slice(1))).catch(() => {});
  for (const f of FRIENDS) {
    await del('users', uid, 'friends', f.uid);
    await del('users', f.uid);
  }
  await del('users', 'demo_req');
  await del('users', uid, 'routines', 'demo_r1');
  await del('users', uid, 'routines', 'demo_r2');
  await del('groups', 'demo_gym', 'events', 'e1');
  for (const g of ['demo_gym', 'demo_study', 'demo_roomies']) await del('groups', g);
  for (const h of ['demo_hang_coffee', 'demo_hang_smash']) await del('hangouts', h);
  for (const p of ['demo_pling_req', 'demo_pling_ec', 'demo_pling_jm']) await del('plings', p);
  // clear demo favorites + flag (keep your real name/avatar/settings)
  await setDoc(doc(db, 'users', uid), { favorites: [], devData: false }, { merge: true }).catch(() => {});
}
