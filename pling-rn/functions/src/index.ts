import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onMessagePublished } from 'firebase-functions/v2/pubsub';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { Expo, ExpoPushMessage } from 'expo-server-sdk';
import { CloudBillingClient } from '@google-cloud/billing';

initializeApp();
const db = getFirestore();
const expo = new Expo();

/* Push: when a pling is created, notify the recipient's devices via Expo Push. */
export const sendPlingPush = onDocumentCreated('plings/{id}', async (event) => {
  const p = event.data?.data();
  if (!p?.toUid) return;

  const userSnap = await db.doc(`users/${p.toUid}`).get();
  const tokens: string[] = (userSnap.get('pushTokens') as string[]) || [];
  const prefs = userSnap.get('notificationPrefs') as { plings?: boolean } | undefined;
  if (prefs && prefs.plings === false) return; // recipient muted plings

  const valid = tokens.filter((t) => Expo.isExpoPushToken(t));
  if (!valid.length) return;

  const messages: ExpoPushMessage[] = valid.map((to) => ({
    to,
    sound: 'default',
    title: `${p.emoji || '👋'} Pling`,
    body: p.text || 'You have a new pling',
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

/* Join-by-code: hangouts are members-only readable, so joining goes through this callable
   (admin SDK) which looks up the code and adds the caller as a member. */
export const joinByCode = onCall(async (req) => {
  const uid = req.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first');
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
