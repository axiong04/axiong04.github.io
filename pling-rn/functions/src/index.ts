import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onMessagePublished } from 'firebase-functions/v2/pubsub';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { Expo, ExpoPushMessage } from 'expo-server-sdk';
import { CloudBillingClient } from '@google-cloud/billing';

initializeApp();
const db = getFirestore();
const expo = new Expo();

const DEFAULT_TZ = 'America/New_York'; // recipients have no tz yet; assume campus-local for now
const PUSH_CAP_PER_HOUR = 8;           // hard ceiling per recipient (anti-barrage)
const COALESCE_MS = 90_000;            // a 2nd push of the SAME action within this window is suppressed

/* Hour (0–23) → schedule slot index (mirrors lib/schedule.hourToSlot; functions can't import app code). */
function hourToSlot(h: number): number {
  if (h < 6) return 5; if (h < 9) return 0; if (h < 12) return 1;
  if (h < 15) return 2; if (h < 18) return 3; if (h < 21) return 4; return 5;
}
const WD: Record<string, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
/* Recipient's local hour + weekday (Mon=0) in their tz — drives quiet-hours / class suppression. */
function localParts(tz: string): { hour: number; dayMon0: number } {
  const now = new Date();
  const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: '2-digit', hour12: false }).format(now)) % 24;
  const wd = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short' }).format(now);
  return { hour: Number.isFinite(hour) ? hour : 12, dayMon0: WD[wd] ?? 0 };
}
/* Frequency cap + same-type coalesce in one transaction. Returns false when this push should be
   dropped (cap hit, or a same-action push fired within COALESCE_MS). Counter lives in the private
   subdoc so it can't be read by other users. */
async function pushGate(uid: string, action: string): Promise<boolean> {
  const ref = db.doc(`users/${uid}/private/pushrate`);
  const now = Date.now();
  return db.runTransaction(async (tx) => {
    const d = (await tx.get(ref)).data() as { windowStart?: number; count?: number; lastByAction?: Record<string, number> } | undefined;
    const fresh = !d || !d.windowStart || now - d.windowStart > 3_600_000;
    const count = fresh ? 0 : (d?.count || 0);
    if (count >= PUSH_CAP_PER_HOUR) return false;
    const last = (fresh ? {} : d?.lastByAction || {})[action] || 0;
    if (now - last < COALESCE_MS) return false;
    tx.set(ref, {
      windowStart: fresh ? now : d?.windowStart,
      count: count + 1,
      lastByAction: { ...(fresh ? {} : d?.lastByAction || {}), [action]: now },
    }, { merge: true });
    return true;
  });
}

/* Push: when a pling is created, notify the recipient's devices via Expo Push. Tokens live in the
   private subdoc users/{uid}/private/push (not the open user doc) — admin SDK reads them here.
   Layered gates: content prefs → freshness → quiet-hours/class timing → frequency cap/coalesce. The
   pling ALWAYS lands in-app; these gates only decide whether to buzz the device. */
export const sendPlingPush = onDocumentCreated('plings/{id}', async (event) => {
  const p = event.data?.data();
  if (!p?.toUid) return;

  // freshness — never push an availability pling already past its window
  const exp = p.expiresAt as { toMillis?: () => number } | undefined;
  if (exp?.toMillis && exp.toMillis() < Date.now()) return;

  const userSnap = await db.doc(`users/${p.toUid}`).get();
  const prefs = userSnap.get('notificationPrefs') as { plings?: boolean; nudges?: boolean; sounds?: boolean; quiet?: boolean } | undefined;
  if (prefs && prefs.plings === false) return;                 // recipient muted plings
  if (prefs && prefs.nudges === false && p.action === 'Join') return; // nudge/invite pings muted

  // timing gate (anti-mute) — suppress during quiet hours + known class blocks. The pling still shows
  // in-app; we just don't buzz at a bad time, so people don't rage-mute the whole app.
  const tz = (userSnap.get('timezone') as string) || DEFAULT_TZ;
  const { hour, dayMon0 } = localParts(tz);
  const quiet = !!prefs?.quiet && (hour >= 22 || hour < 8);
  const schedule = userSnap.get('schedule') as string[] | undefined;
  const inClass = Array.isArray(schedule) && (schedule[dayMon0] || '')[hourToSlot(hour)] === 'b';
  if (quiet || inClass) return;

  // frequency cap + coalesce a burst of same-type pushes to one recipient
  if (!(await pushGate(p.toUid, String(p.action ?? 'pling')))) return;

  const pushSnap = await db.doc(`users/${p.toUid}/private/push`).get();
  const tokens: string[] = (pushSnap.get('tokens') as string[]) || [];
  const valid = tokens.filter((t) => Expo.isExpoPushToken(t));
  if (!valid.length) return;

  // copy: lead the title with the person/fact (+ emoji), detail goes in the body. Drop the redundant
  // "Pling" (the OS already shows the app name). Separator is ' · ' everywhere.
  const raw = (p.text as string) || 'New pling';
  const [head, ...rest] = raw.split(' · ');
  const emoji = (p.emoji as string) || '';
  const title = `${head}${emoji ? ` ${emoji}` : ''}`.trim();
  const body = rest.join(' · ') || undefined;

  // Soft custom "pling" sound, gated on the Sounds pref. iOS uses the bundled filename; Android routes
  // to the channel that carries the sound ('pling-v2') vs a silent one ('pling-muted').
  const soundsOn = prefs?.sounds !== false;
  const messages: ExpoPushMessage[] = valid.map((to) => ({
    to,
    sound: soundsOn ? 'pling.wav' : undefined,
    channelId: soundsOn ? 'pling-v2' : 'pling-muted',
    title,
    body,
    data: { plingId: event.params.id, action: p.action ?? null, hangoutId: p.hangoutId ?? null },
  }));

  for (const chunk of expo.chunkPushNotifications(messages)) {
    try {
      await expo.sendPushNotificationsAsync(chunk);
    } catch (err) {
      console.error('expo push error', err);
    }
  }
});

/* Invite fan-out — when a hangout is created, every member except the host gets a 'Join' pling
   (which sendPlingPush above then pushes to their devices). Server-side so Plans, group proposals,
   and anything else that creates a hangout all produce invites identically — the client no longer
   loops sendPling (an app close mid-loop silently dropped invites). */
export const onHangoutCreated = onDocumentCreated('hangouts/{id}', async (event) => {
  if (event.params.id.startsWith('demo_')) return; // seeded demo data — never pling fake users
  const h = event.data?.data();
  if (!h?.hostId || !Array.isArray(h.members)) return;
  const others = (h.members as string[]).filter((m) => m && m !== h.hostId && !m.startsWith('demo_'));
  if (!others.length) return;

  const host = await db.doc(`users/${h.hostId}`).get();
  const name = (host.get('name') as string) || 'Someone';
  // Spontaneous "start hangout now" → an Accept/Decline REQUEST (accept flips it live → LA on both).
  // A planned hangout → a quiet Yes/Maybe/No JOIN invite (headcount; start happens day-of).
  const spontaneous = h.kind === 'spontaneous';
  const action = spontaneous ? 'Request' : 'Join';
  const text = spontaneous
    ? `${name} wants to hang${h.title ? ` · ${h.title}` : ''}`
    : `${name} invited you · ${h.title}`;
  const batch = db.batch();
  others.forEach((m) => batch.create(db.collection('plings').doc(), {
    toUid: m, fromUid: h.hostId, fromName: name, emoji: h.emoji || '🎉',
    text, action, hangoutId: event.params.id,
    read: false, createdAt: FieldValue.serverTimestamp(),
  }));
  await batch.commit();
});

/* Day-of nudge — each morning, any PLAN starting today that's still 'open' gets a 'Start' pling sent
   to everyone who RSVP'd 'going' (so the start button reaches them even with the app closed). Guarded
   by `remindedAt` so it fires once per plan. Maybe/late deciders aren't pinged — they join from the
   event view once it's live (#2). Requires a hangouts(state ASC, startAt ASC) composite index. */
export const dayOfReminders = onSchedule({ schedule: 'every day 09:00', timeZone: DEFAULT_TZ }, async () => {
  // Fires 9am local. Window = now → ~midnight local (15h), so we catch plans happening LATER today
  // without TZ-boundary math (and never ping for ones that already passed this morning).
  const now = new Date();
  const horizon = new Date(now.getTime() + 15 * 3_600_000);
  const q = await db.collection('hangouts')
    .where('state', '==', 'open')
    .where('startAt', '>=', now)
    .where('startAt', '<=', horizon)
    .get();

  const batch = db.batch();
  for (const snap of q.docs) {
    const h = snap.data();
    if (h.remindedAt || snap.id.startsWith('demo_')) continue;
    const going = (Array.isArray(h.members) ? (h.members as string[]) : [])
      .filter((m) => m && !m.startsWith('demo_') && h.rsvps?.[m] === 'going');
    const n = going.length;
    going.forEach((m) => batch.create(db.collection('plings').doc(), {
      toUid: m, fromUid: h.hostId, fromName: 'Pling', emoji: h.emoji || '⚡',
      // social proof + clear CTA. ' · ' splits into push title ("… is today") / body ("N going · tap…").
      text: `${h.title} is today · ${n} going · tap when you're heading out`,
      action: 'Start', hangoutId: snap.id,
      read: false, createdAt: FieldValue.serverTimestamp(),
    }));
    batch.update(snap.ref, { remindedAt: FieldValue.serverTimestamp() }); // once per plan, even if 0 going
  }
  await batch.commit();
});

/* Per-caller rate limiter (Firestore counter, fixed window). Throws resource-exhausted past `max`
   attempts in `windowSec`. Cheap brute-force protection for guessable inputs (join codes). */
async function rateLimit(key: string, max: number, windowSec: number) {
  const now = Date.now();
  const ref = db.doc(`ratelimits/${key}`);
  const ok = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const d = snap.data() as { count?: number; resetAt?: number } | undefined;
    if (!d || !d.resetAt || d.resetAt < now) { tx.set(ref, { count: 1, resetAt: now + windowSec * 1000 }); return true; }
    if ((d.count || 0) >= max) return false;
    tx.update(ref, { count: FieldValue.increment(1) });
    return true;
  });
  if (!ok) throw new HttpsError('resource-exhausted', 'Too many attempts — wait a minute and try again.');
}

/* Join-by-code: hangouts are members-only readable, so joining goes through this callable
   (admin SDK) which looks up the code and adds the caller as a member. Rate-limited so the short
   share codes can't be brute-forced. */
export const joinByCode = onCall(async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first');
  await rateLimit(`join_${uid}`, 10, 60); // ≤10 code attempts/min per user

  const code = String(req.data?.code || '').trim().toUpperCase();
  if (!code) throw new HttpsError('invalid-argument', 'A code is required');

  const q = await db.collection('hangouts').where('code', '==', code).limit(1).get();
  if (q.empty) throw new HttpsError('not-found', 'No hangout with that code');

  const docRef = q.docs[0].ref;
  await docRef.update({
    members: FieldValue.arrayUnion(uid),
    [`rsvps.${uid}`]: 'going',
  });
  return { id: docRef.id, title: q.docs[0].get('title') as string };
});

/* Join-a-GROUP-by-code: groups are members-only readable too, so joining mirrors joinByCode —
   admin lookup by code, then arrayUnion the caller into members. Shares the same rate limiter. */
export const joinGroupByCode = onCall(async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first');
  await rateLimit(`join_${uid}`, 10, 60); // ≤10 code attempts/min per user (shared with hangout joins)

  const code = String(req.data?.code || '').trim().toUpperCase();
  if (!code) throw new HttpsError('invalid-argument', 'A code is required');

  const q = await db.collection('groups').where('code', '==', code).limit(1).get();
  if (q.empty) throw new HttpsError('not-found', 'No group with that code');

  const docRef = q.docs[0].ref;
  await docRef.update({ members: FieldValue.arrayUnion(uid) });
  return { id: docRef.id, name: q.docs[0].get('name') as string };
});

/* Friend request by phone — runs server-side so the client never needs to read/query other users'
   docs (closes phone-number enumeration + harvesting). Looks the user up by their PRIVATE phone
   record, then creates an 'Add' pling addressed to them. Rate-limited against number-scraping. */
export const requestFriendByPhone = onCall(async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first');
  await rateLimit(`friendreq_${uid}`, 20, 3600); // ≤20 lookups/hr per user

  const phone = String(req.data?.phone || '').trim();
  if (!phone) throw new HttpsError('invalid-argument', 'A phone number is required');

  const idx = await db.doc(`phoneIndex/${phone}`).get();
  if (!idx.exists) return { ok: false, reason: 'notfound' };
  const targetUid = idx.get('uid') as string;
  if (targetUid === uid) return { ok: false, reason: 'self' };

  const edge = await db.doc(`users/${uid}/friends/${targetUid}`).get();
  if (edge.exists) return { ok: false, reason: 'exists' };

  const [meSnap, targetSnap] = await Promise.all([db.doc(`users/${uid}`).get(), db.doc(`users/${targetUid}`).get()]);
  const myName = (meSnap.get('name') as string) || 'Someone';
  await db.collection('plings').add({
    toUid: targetUid, fromUid: uid, fromName: myName, emoji: '👋',
    text: `${myName} wants to be friends`, action: 'Add', read: false,
    createdAt: FieldValue.serverTimestamp(),
  });
  return { ok: true, name: (targetSnap.get('name') as string) || 'Friend' };
});

/* Accept a friend request — writes BOTH friend edges server-side and deletes the pling. The client
   can no longer write a peer's friends list directly (that allowed forced friendship), so the
   mutual edge is created here after verifying the pling is genuinely addressed to the caller. */
export const acceptFriend = onCall(async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first');
  const plingId = String(req.data?.plingId || '').trim();
  if (!plingId) throw new HttpsError('invalid-argument', 'plingId required');

  const plingRef = db.doc(`plings/${plingId}`);
  const pling = await plingRef.get();
  if (!pling.exists) throw new HttpsError('not-found', 'Request no longer exists');
  if (pling.get('toUid') !== uid) throw new HttpsError('permission-denied', 'Not your request');
  if (pling.get('action') !== 'Add') throw new HttpsError('failed-precondition', 'Not a friend request');
  const fromUid = pling.get('fromUid') as string;

  // Denormalize each peer's phone onto the OTHER side's edge doc — friends can then
  // Message/Call/FaceTime each other without the client ever querying phoneIndex.
  const phoneOf = async (target: string): Promise<string | null> => {
    const q = await db.collection('phoneIndex').where('uid', '==', target).limit(1).get();
    return q.empty ? null : q.docs[0].id; // phoneIndex doc id IS the E.164 number
  };
  const [fromPhone, myPhone] = await Promise.all([phoneOf(fromUid), phoneOf(uid)]);

  const since = FieldValue.serverTimestamp();
  const batch = db.batch();
  batch.set(db.doc(`users/${uid}/friends/${fromUid}`), { since, phone: fromPhone });
  batch.set(db.doc(`users/${fromUid}/friends/${uid}`), { since, phone: myPhone });
  batch.delete(plingRef);
  await batch.commit();
  return { ok: true };
});

/* Contacts matcher — given a batch of E.164 phone numbers from the caller's address book, return the
   subset that belong to registered Pling users (excluding self + people they're already friends with).
   Lives server-side because the security refactor moved phone into the function-only phoneIndex, so the
   client can't query users by phone. Privacy: numbers are looked up, never stored; nothing is logged. */
export const matchContacts = onCall(async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first');
  await rateLimit(`match_${uid}`, 12, 3600);                    // ≤12 syncs/hour per user

  const raw = Array.isArray(req.data?.phones) ? (req.data.phones as unknown[]) : [];
  const phones = [...new Set(raw.map((p) => String(p ?? '').trim()).filter((p) => /^\+\d{6,15}$/.test(p)))].slice(0, 2000);
  if (!phones.length) return { matches: [] };

  // Batch-read the phoneIndex directory (getAll handles many refs; chunk to stay well-bounded).
  const hits: { phone: string; uid: string }[] = [];
  for (let i = 0; i < phones.length; i += 300) {
    const refs = phones.slice(i, i + 300).map((p) => db.doc(`phoneIndex/${p}`));
    const snaps = await db.getAll(...refs);
    for (const s of snaps) {
      if (!s.exists) continue;
      const tUid = s.get('uid') as string;
      if (tUid && tUid !== uid) hits.push({ phone: s.id, uid: tUid });
    }
  }
  if (!hits.length) return { matches: [] };

  // Drop existing friends + resolve display names.
  const resolved = await Promise.all(hits.map(async (h) => {
    const [edge, u] = await Promise.all([
      db.doc(`users/${uid}/friends/${h.uid}`).get(),
      db.doc(`users/${h.uid}`).get(),
    ]);
    if (edge.exists || !u.exists) return null;
    return { uid: h.uid, phone: h.phone, name: (u.get('name') as string) || 'Friend' };
  }));

  return { matches: resolved.filter((m): m is { uid: string; phone: string; name: string } => m != null) };
});

/* ============================================================================
   SCALING SAFEGUARDS — protect a broke-student wallet from a runaway bill.
   ============================================================================ */

/* HARD billing cap. A GCP Budget publishes cost updates to the `billing-alerts` Pub/Sub topic;
   when actual cost passes the budget, we DISABLE BILLING on the project — a hard stop (the app
   pauses) instead of an open-ended bill. Setup in SCALING_SAFEGUARDS.md (create budget → topic →
   grant the function's service account roles/billing.projectManager → deploy).
   NOTE: disabling billing turns OFF Blaze services (Functions, Storage, outbound SMS). Re-enable
   manually in the console once you've dealt with the spike. This is the safety net, not a toggle. */
const billing = new CloudBillingClient();
export const capBilling = onMessagePublished('billing-alerts', async (event) => {
  const data = event.data.message.json as { costAmount?: number; budgetAmount?: number } | undefined;
  if (!data || data.costAmount === undefined || data.budgetAmount === undefined) return;
  if (data.costAmount <= data.budgetAmount) return; // under budget — nothing to do

  const projectId = process.env.GCLOUD_PROJECT;
  if (!projectId) { console.error('capBilling: no GCLOUD_PROJECT'); return; }
  const name = `projects/${projectId}`;

  const [info] = await billing.getProjectBillingInfo({ name });
  if (!info.billingEnabled) { console.log('capBilling: billing already disabled'); return; }

  await billing.updateProjectBillingInfo({ name, projectBillingInfo: { billingAccountName: '' } });
  console.warn(`🛑 BILLING DISABLED — cost $${data.costAmount} exceeded budget $${data.budgetAmount}`);
});

/* Soft daily signup cap. The client calls this BEFORE triggering phone verification, so a viral
   spike (or abuse that slips past App Check) can't blast unbounded SMS — extra signups are turned
   away for the day instead of charging you. App Check enforcement (consumeAppCheckTokens) is the
   real abuse wall; this caps cost even from legitimate surges. Tune DAILY_SIGNUP_CAP to taste. */
const DAILY_SIGNUP_CAP = 800;
export const precheckSignup = onCall({ enforceAppCheck: false /* set true once App Check is wired */ }, async () => {
  const day = new Date().toISOString().slice(0, 10); // UTC YYYY-MM-DD
  const ref = db.doc(`counters/signups_${day}`);
  const allowed = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const cur = (snap.get('count') as number) || 0;
    if (cur >= DAILY_SIGNUP_CAP) return false;
    tx.set(ref, { count: cur + 1, day }, { merge: true });
    return true;
  });
  if (!allowed) throw new HttpsError('resource-exhausted', "We're at capacity for new signups today — try again tomorrow 🙏");
  return { ok: true };
});
