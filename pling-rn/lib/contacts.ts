/* Device contacts → "who's already on Pling" matcher.
   Privacy: we never upload the address book. We read phone numbers locally, normalize to E.164,
   and ask the matchContacts Cloud Function which of them are registered (the client can't query
   users by phone — phone lives only in the function-only phoneIndex). Only matched numbers come
   back; unmatched numbers never leave the device beyond the one lookup request. */
import { Linking, Platform } from 'react-native';
import * as Contacts from 'expo-contacts';
import { httpsCallable } from 'firebase/functions';
import { functions } from './firebase';
import { APP_NAME } from './config';

/** normalize to E.164 (default US +1 when no country code) — must match auth.tsx / useFriends.ts */
const e164 = (p: string) => { const d = p.replace(/[^\d+]/g, ''); return d.startsWith('+') ? d : '+1' + d; };

export type ContactMatch = { uid: string; phone: string; name: string };
/** an address-book contact who ISN'T on Pling yet — invite them by text */
export type ContactInvite = { name: string; phone: string };

export type ContactsResult =
  | { ok: true; matches: ContactMatch[]; invitable: ContactInvite[]; scanned: number }
  | { ok: false; reason: 'denied' | 'empty' | 'error' };

/** Read the address book → {name, phone(E.164)} pairs, one number per contact, deduped. */
async function readContacts(): Promise<ContactInvite[] | null> {
  const { status } = await Contacts.requestPermissionsAsync();
  if (status !== 'granted') return null;
  const { data } = await Contacts.getContactsAsync({ fields: [Contacts.Fields.PhoneNumbers] });
  const seen = new Set<string>();
  const out: ContactInvite[] = [];
  for (const c of data) {
    const raw = c.phoneNumbers?.find((pn) => pn.number)?.number;
    if (!raw) continue;
    const phone = e164(raw);
    if (seen.has(phone)) continue;
    seen.add(phone);
    out.push({ name: c.name || phone, phone });
  }
  return out;
}

/** Request contacts permission, read phones, ask the backend which are on Pling.
    Whoever doesn't match comes back as `invitable` (quick "text them an invite" list). */
export async function findContactsOnPling(): Promise<ContactsResult> {
  try {
    const contacts = await readContacts();
    if (contacts == null) return { ok: false, reason: 'denied' };
    if (!contacts.length) return { ok: false, reason: 'empty' };
    const call = httpsCallable<{ phones: string[] }, { matches: ContactMatch[] }>(functions, 'matchContacts');
    const res = await call({ phones: contacts.map((c) => c.phone) });
    const matches = res.data.matches ?? [];
    const matched = new Set(matches.map((m) => m.phone));
    const invitable = contacts
      .filter((c) => !matched.has(c.phone))
      .sort((a, b) => a.name.localeCompare(b.name));
    return { ok: true, matches, invitable, scanned: contacts.length };
  } catch {
    return { ok: false, reason: 'error' };
  }
}

/** Open Messages (iMessage/SMS) pre-filled with an invite to this contact. */
export function sendInviteText(phone: string) {
  const body = `Join me on ${APP_NAME} — see when your friends are free to hang! 🎉`;
  // iOS uses `&` between recipient and body; Android uses `?`.
  const sep = Platform.OS === 'ios' ? '&' : '?';
  Linking.openURL(`sms:${phone}${sep}body=${encodeURIComponent(body)}`).catch(() => {});
}
