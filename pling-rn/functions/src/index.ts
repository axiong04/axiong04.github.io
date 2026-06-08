import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { Expo, ExpoPushMessage } from 'expo-server-sdk';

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
