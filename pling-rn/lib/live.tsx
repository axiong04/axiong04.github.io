import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import {
  collection, deleteDoc, doc, documentId, getDocs, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, Timestamp, where,
} from '@/lib/firebase';
import { db } from '@/lib/firebase';
import { USE_FIREBASE, USE_RTDB_PRESENCE } from '@/lib/config';
import { setPresenceStatus, goOnline, goOffline, watchPresence, type Presence } from '@/lib/presence';
import { MOCK_ME } from '@/data/mock';
import { useAuth } from '@/lib/hooks/useAuth';
import { logEvent } from '@/lib/events';
import { isHangoutExpired } from '@/lib/hangoutTime';
import type { MiniUser } from '@/lib/hooks/useUsers';
import type { Geo } from '@/lib/location';
import type { UserDoc, Friend, Pling, Availability, Hangout, Group } from '@/lib/types';

/* ============================================================================
   Live-data providers — ONE Firestore listener per resource, shared by every
   consumer via context. Expo-router keeps all tab screens mounted at once, so
   calling useMyStatus/usePlings/useFriends per-screen + per-NotifBell opened the
   SAME doc/query ~4–10×, and Firestore bills per document per listener per change.
   Hoisting to a single root-mounted listener collapses that to 1× with no UX change.

   Scaling guards:
   - #1 Background pause: when the app sits backgrounded past a grace window, ALL listeners
     detach (`active=false`) so we stop paying for friends' presence changes we can't see.
     Reattach on foreground.
   - #2 Bounded queries: limit() on plings (and on hangouts/groups in their hooks).
   - #6 Presence cap: live-watch favourites first, up to PRESENCE_CAP friends; any overflow is
     fetched once (no live stream). Inert at a normal circle size; protects a runaway bill at scale.
   ============================================================================ */

const PRESENCE_CAP = 40;          // max friends we keep a LIVE presence listener on
const BACKGROUND_GRACE_MS = 20_000; // wait this long backgrounded before detaching listeners

const chunk = <T,>(arr: T[], n: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
};

// ---------- Me (users/{uid}) ----------
/* `me` = the user doc merged with the private loc/current subdoc (geo never lives on the
   open user doc — see lib/types.ts UserDoc note). */
export type Me = UserDoc & { geo?: Geo };
type MeCtx = {
  me: Me | null;
  meReady: boolean;
  setStatus: (status: Availability, freeForMins: number | null) => Promise<void>;
  setUserField: (patch: Partial<UserDoc>) => Promise<void>;
};
const MeContext = createContext<MeCtx>({ me: null, meReady: false, setStatus: async () => {}, setUserField: async () => {} });
export const useMe = () => useContext(MeContext);

function MeProvider({ uid, active, children }: { uid: string | null; active: boolean; children: React.ReactNode }) {
  const [meDoc, setMeDoc] = useState<UserDoc | null>(null);
  const [myLoc, setMyLoc] = useState<{ geo?: Geo; location?: string | null }>({});
  const [myPresence, setMyPresence] = useState<Presence | null>(null); // RTDB own status (flag on)
  const [meReady, setMeReady] = useState(false);

  // user doc — non-sensitive presence/profile
  useEffect(() => {
    if (!USE_FIREBASE || !uid) { setMeDoc(null); setMeReady(false); return; }
    if (!active) return; // paused while backgrounded — keep the last value
    return onSnapshot(doc(db, 'users', uid), (snap) => {
      setMeDoc(snap.exists() ? ({ uid, ...snap.data() } as UserDoc) : null);
      setMeReady(true);
    });
  }, [uid, active]);

  // my own location subdoc (raw geo lives off the open user doc now) — merged back into `me`
  useEffect(() => {
    if (!USE_FIREBASE || !uid || !active) { setMyLoc({}); return; }
    return onSnapshot(doc(db, 'users', uid, 'loc', 'current'), (snap) => {
      const d = snap.data() as { geo?: Geo; location?: string | null } | undefined;
      setMyLoc(d ? { geo: d.geo, location: d.location } : {});
    });
  }, [uid, active]);

  // own RTDB presence (flag on) → my live status/freeUntil source once Firestore stops carrying it
  useEffect(() => {
    if (!USE_FIREBASE || !USE_RTDB_PRESENCE || !uid || !active) { setMyPresence(null); return; }
    return watchPresence([uid], (m) => setMyPresence(m.get(uid) ?? null));
  }, [uid, active]);

  const me = useMemo<Me | null>(
    () => {
      // Mock mode (no backend, no `me` doc) → a populated demo self so the profile/schedule render.
      if (!USE_FIREBASE) return MOCK_ME as Me;
      if (!meDoc) return null;
      let m: Me = { ...meDoc, geo: myLoc.geo, location: myLoc.location ?? meDoc.location };
      // Flag on: my status/freeUntil come from RTDB (Firestore no longer written). Fall back to the
      // doc's last value until the RTDB node has a status (e.g. right after enabling the flag).
      if (USE_RTDB_PRESENCE && myPresence?.status) {
        m = { ...m, status: myPresence.status, freeUntil: myPresence.freeUntil != null ? Timestamp.fromMillis(myPresence.freeUntil) : null };
      }
      return m;
    },
    [meDoc, myLoc, myPresence],
  );

  const setStatus = useCallback(async (status: Availability, freeForMins: number | null) => {
    if (!uid) return;
    const freeUntilMs = status === 'free' && freeForMins ? Date.now() + freeForMins * 60_000 : null;
    // Flag ON → status lives ONLY in RTDB. Critically, we STOP writing it to the Firestore user doc:
    // that's what removes the per-read cost (a friend's status change no longer mutates their Firestore
    // doc, so every friend's user-doc listener stops firing on it). Flag OFF → original Firestore path.
    if (USE_RTDB_PRESENCE) {
      await setPresenceStatus(uid, status, freeUntilMs);
    } else {
      const freeUntil = freeUntilMs != null ? Timestamp.fromMillis(freeUntilMs) : null;
      await setDoc(doc(db, 'users', uid), { status, freeUntil, updatedAt: serverTimestamp() }, { merge: true });
    }
    logEvent(uid, status === 'free' ? 'status_free' : 'status_busy', { durationMins: freeForMins });
  }, [uid]);

  // Online presence (RTDB onDisconnect) — mark online while foregrounded, offline on background / kill.
  useEffect(() => {
    if (!USE_FIREBASE || !USE_RTDB_PRESENCE || !uid) return;
    goOnline(uid).catch(() => {});
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') goOnline(uid).catch(() => {});
      else if (s === 'background') goOffline(uid).catch(() => {});
    });
    return () => { sub.remove(); goOffline(uid).catch(() => {}); };
  }, [uid]);

  const setUserField = useCallback(async (patch: Partial<UserDoc>) => {
    if (!uid) return;
    await setDoc(doc(db, 'users', uid), patch, { merge: true });
  }, [uid]);

  // Auto-expire: flip yourself to busy once when the free window ends (keeps presence honest).
  useEffect(() => {
    if (!uid || !me || me.status !== 'free' || !me.freeUntil) return;
    const ms = me.freeUntil.toMillis() - Date.now();
    if (ms <= 0) { setStatus('busy', null).catch(() => {}); return; }
    const t = setTimeout(() => setStatus('busy', null).catch(() => {}), Math.min(ms, 2_147_000_000));
    return () => clearTimeout(t);
  }, [uid, me, setStatus]);

  const value = useMemo(() => ({ me, meReady, setStatus, setUserField }), [me, meReady, setStatus, setUserField]);
  return <MeContext.Provider value={value}>{children}</MeContext.Provider>;
}

// ---------- Plings (addressed to you) ----------
const PlingsContext = createContext<Pling[]>([]);
export const useMyPlings = () => useContext(PlingsContext);

function PlingsProvider({ uid, active, children }: { uid: string | null; active: boolean; children: React.ReactNode }) {
  const [plings, setPlings] = useState<Pling[]>([]);
  useEffect(() => {
    if (!USE_FIREBASE || !uid) { setPlings([]); return; }
    if (!active) return;
    // #2 unread-only + capped: app open reads ONLY actionable plings, never read history.
    // (Read ones leave the snapshot the moment they're marked; NotifBell keeps a local
    // this-session cache so actioned items still show their ✓ chip until the bell closes.)
    const q = query(
      collection(db, 'plings'),
      where('toUid', '==', uid), where('read', '==', false),
      orderBy('createdAt', 'desc'), limit(30),
    );
    return onSnapshot(q, (snap) => setPlings(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Pling, 'id'>) }))));
  }, [uid, active]);
  return <PlingsContext.Provider value={plings}>{children}</PlingsContext.Provider>;
}

// ---------- Friends (presence) ----------
const FriendsContext = createContext<Friend[]>([]);
export const useMyFriends = () => useContext(FriendsContext);

function FriendsProvider({ uid, active, children }: { uid: string | null; active: boolean; children: React.ReactNode }) {
  const { me } = useMe();                          // favourites live on the me doc (FriendsProvider is inside MeProvider)
  const favKey = (me?.favorites ?? []).join(',');
  const [friendUids, setFriendUids] = useState<string[]>([]);
  const [edgePhones, setEdgePhones] = useState<Map<string, string>>(new Map()); // uid → E.164 (from edge docs)
  const [friendsBase, setFriendsBase] = useState<Friend[]>([]);            // profile + (legacy) Firestore presence
  const [sharers, setSharers] = useState<string[]>([]);                    // friends sharing location with me
  const [geoMap, setGeoMap] = useState<Map<string, { geo?: Geo; location?: string | null }>>(new Map());
  const [presenceMap, setPresenceMap] = useState<Map<string, Presence>>(new Map()); // RTDB presence (flag on)

  // stage 1: which uids are my friends (the edges change rarely). Edge docs also carry the
  // friend's phone (denormalized by acceptFriend) for Message/Call/FaceTime.
  useEffect(() => {
    if (!USE_FIREBASE || !uid) { setFriendUids([]); setEdgePhones(new Map()); return; }
    if (!active) return;
    return onSnapshot(collection(db, 'users', uid, 'friends'), (snap) => {
      setFriendUids(snap.docs.map((d) => d.id));
      const phones = new Map<string, string>();
      snap.docs.forEach((d) => { const p = d.get('phone') as string | undefined; if (p) phones.set(d.id, p); });
      setEdgePhones(phones);
    });
  }, [uid, active]);

  // stage 2: presence. #6 — favourites + fill to PRESENCE_CAP get a LIVE listener; any overflow is
  // fetched once (shown, but not streamed). The user doc carries NO GPS now — geo is merged in
  // separately (stage 3) only for friends who've shared their location with you.
  //
  // Read guard: the effect is keyed on the resulting live/rest SETS (sorted), not on favKey.
  // Favourites only influence which uids win a live slot — under PRESENCE_CAP friends the sets
  // never change, so starring someone no longer tears down + re-reads every presence listener.
  const subKey = useMemo(() => {
    const favs = new Set(favKey ? favKey.split(',') : []);
    const ordered = [...friendUids].sort((a, b) => (favs.has(b) ? 1 : 0) - (favs.has(a) ? 1 : 0) || (a < b ? -1 : 1));
    return ordered.slice(0, PRESENCE_CAP).sort().join(',') + '|' + ordered.slice(PRESENCE_CAP).sort().join(',');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [friendUids.join(','), favKey]);

  useEffect(() => {
    if (!uid || friendUids.length === 0 || !active) { setFriendsBase([]); setSharers([]); return; }
    const [liveCsv, restCsv] = subKey.split('|');
    const liveIds = liveCsv ? liveCsv.split(',') : [];
    const restIds = restCsv ? restCsv.split(',') : [];

    const map = new Map<string, Friend>();
    const shareSet = new Set<string>();
    const toFriend = (id: string, u: UserDoc): Friend => {
      if ((u.shareLocationWith ?? []).includes(uid)) shareSet.add(id); else shareSet.delete(id);
      return {
        uid: id, name: u.name, username: u.username, initials: u.initials, avatarColor: u.avatarColor, photoURL: u.photoURL,
        status: u.status, location: null, geo: undefined, schedule: u.schedule, freeUntil: u.freeUntil,
        bio: u.bio, interests: u.interests, banner: u.banner,
      };
    };
    const emit = () => {
      setFriendsBase([...map.values()].sort((a, b) => (a.uid < b.uid ? -1 : 1)));
      setSharers([...shareSet].sort());
    };

    const unsubs = chunk(liveIds, 30).map((ids) =>
      onSnapshot(query(collection(db, 'users'), where(documentId(), 'in', ids)), (snap) => {
        snap.docs.forEach((d) => map.set(d.id, toFriend(d.id, d.data() as UserDoc)));
        emit();
      })
    );
    let cancelled = false;
    chunk(restIds, 30).forEach((ids) =>
      getDocs(query(collection(db, 'users'), where(documentId(), 'in', ids)))
        .then((snap) => { if (cancelled) return; snap.docs.forEach((d) => map.set(d.id, toFriend(d.id, d.data() as UserDoc))); emit(); })
        .catch(() => {})
    );
    return () => { cancelled = true; unsubs.forEach((f) => f()); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, subKey, friendUids.length === 0, active]);

  // stage 3: GPS for friends who share with you — read from their rule-gated loc/current subdoc.
  // Bounded (only sharing friends), so a per-friend listener is fine.
  useEffect(() => {
    if (!uid || !active || sharers.length === 0) { setGeoMap(new Map()); return; }
    const acc = new Map<string, { geo?: Geo; location?: string | null }>();
    const unsubs = sharers.map((fid) =>
      onSnapshot(doc(db, 'users', fid, 'loc', 'current'), (snap) => {
        const d = snap.data() as { geo?: Geo; location?: string | null } | undefined;
        if (d) acc.set(fid, { geo: d.geo, location: d.location }); else acc.delete(fid);
        setGeoMap(new Map(acc));
      }, () => { /* read denied (no longer shared) — ignore */ })
    );
    return () => unsubs.forEach((f) => f());
  }, [uid, sharers.join(','), active]);

  // stage 4 (flag): RTDB presence — status / freeUntil / online. Overrides the Firestore user-doc
  // presence below. One RTDB socket multiplexes these; watchPresence caps the count.
  useEffect(() => {
    if (!USE_FIREBASE || !USE_RTDB_PRESENCE || !uid || !active || friendUids.length === 0) { setPresenceMap(new Map()); return; }
    return watchPresence(friendUids, setPresenceMap);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, friendUids.join(','), active]);

  const friends = useMemo(
    () => friendsBase.map((f) => {
      const l = geoMap.get(f.uid);
      const phone = edgePhones.get(f.uid);
      let base = phone ? { ...f, phone } : f;
      // RTDB presence wins when the flag is on (else keep the Firestore user-doc status from toFriend).
      if (USE_RTDB_PRESENCE) {
        const p = presenceMap.get(f.uid);
        // Not online (app killed / dropped) ⇒ offline, regardless of last-written status. That's the
        // whole point of onDisconnect — otherwise a closed app would linger as "free".
        const online = !!p?.online;
        base = {
          ...base,
          // online but no status yet ⇒ busy (present, not declared free); not online ⇒ offline.
          status: online ? (p!.status ?? 'busy') : 'offline',
          freeUntil: online && p!.freeUntil != null ? Timestamp.fromMillis(p!.freeUntil) : null,
          online,
        };
      }
      return l ? { ...base, geo: l.geo ?? undefined, location: l.location ?? null } : base;
    }),
    [friendsBase, geoMap, edgePhones, presenceMap],
  );

  return <FriendsContext.Provider value={friends}>{children}</FriendsContext.Provider>;
}

// ---------- Hangouts (private, invite-only — members array-contains you) ----------
/* Hoisted for the same reason as the rest: Home AND Plans both render hangouts while
   expo-router keeps both tabs mounted, so the per-screen hook streamed the identical
   query twice (every change billed 2×). One listener, shared via context. */
const HangoutsContext = createContext<Hangout[]>([]);
export const useMyHangouts = () => useContext(HangoutsContext);

function HangoutsProvider({ uid, active, children }: { uid: string | null; active: boolean; children: React.ReactNode }) {
  const [raw, setRaw] = useState<Hangout[]>([]); // unfiltered snapshot
  const [tick, setTick] = useState(0);           // forces expiry re-eval over time
  useEffect(() => {
    if (!USE_FIREBASE || !uid) { setRaw([]); return; }
    if (!active) return; // paused while backgrounded — keep the last value
    const q = query(collection(db, 'hangouts'), where('members', 'array-contains', uid), limit(30));
    return onSnapshot(q, (snap) => setRaw(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Hangout))));
  }, [uid, active]);

  // Expiry is TIME-based, not event-based: without this tick an expired hangout would linger on
  // screen until the next doc change pushed a new snapshot. Re-check every minute.
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 60_000);
    return () => clearInterval(t);
  }, []);

  // Host's client deletes the docs it owns once expired so they're gone server-side too (rules only
  // allow the host to delete). Runs on every snapshot AND every tick.
  useEffect(() => {
    if (!USE_FIREBASE || !uid) return;
    const now = Date.now();
    for (const h of raw) {
      if (h.hostId === uid && isHangoutExpired(h.startAt?.toMillis(), h.durationMins, now)) {
        deleteDoc(doc(db, 'hangouts', h.id)).catch(() => {});
      }
    }
  }, [raw, tick, uid]);

  // Visible list = not-yet-expired. Legacy hangouts (no startAt) never expire. Recomputed on tick so
  // a hangout vanishes for everyone the minute its 2h grace passes — no snapshot required.
  const hangouts = useMemo(
    () => raw.filter((h) => !isHangoutExpired(h.startAt?.toMillis(), h.durationMins)),
    [raw, tick],
  );
  return <HangoutsContext.Provider value={hangouts}>{children}</HangoutsContext.Provider>;
}

// ---------- Groups (members array-contains you) ----------
const GroupsContext = createContext<Group[]>([]);
export const useMyGroups = () => useContext(GroupsContext);

function GroupsProvider({ uid, active, children }: { uid: string | null; active: boolean; children: React.ReactNode }) {
  const [groups, setGroups] = useState<Group[]>([]);
  useEffect(() => {
    if (!USE_FIREBASE || !uid) { setGroups([]); return; }
    if (!active) return;
    const q = query(collection(db, 'groups'), where('members', 'array-contains', uid), limit(30));
    return onSnapshot(q, (snap) => setGroups(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Group))));
  }, [uid, active]);
  return <GroupsContext.Provider value={groups}>{children}</GroupsContext.Provider>;
}

// ---------- Users cache (resolve arbitrary member uids → MiniUser) ----------
const statusText = (x: UserDoc): string => (x.status === 'free' ? 'Free now' : x.status === 'busy' ? 'Busy' : 'No status yet');
type UsersCtx = { map: Map<string, MiniUser>; want: (uids: string[]) => () => void };
const UsersContext = createContext<UsersCtx>({ map: new Map(), want: () => () => {} });

function UsersProvider({ active, children }: { active: boolean; children: React.ReactNode }) {
  const [map, setMap] = useState<Map<string, MiniUser>>(new Map());
  const counts = useRef<Map<string, number>>(new Map());
  const [unionKey, setUnionKey] = useState('');

  /* Read guard: chunks are built over an APPEND-ONLY insertion order (not a sorted union),
     and each chunk keeps its own listener keyed by content. Adding one uid only creates/updates
     the LAST chunk — earlier chunks never detach, so nothing already-watched is re-read.
     Dropped uids stay as tombstones in their chunk (a stale id in an `in` query costs nothing
     unless that user changes); everything tears down together on unmount/background. */
  const order = useRef<string[]>([]);          // insertion-ordered uids, append-only
  const listeners = useRef<Map<string, () => void>>(new Map()); // chunkKey → unsub
  const acc = useRef<Map<string, MiniUser>>(new Map());

  const recompute = useCallback(() => {
    const ks = [...counts.current.entries()].filter(([, n]) => n > 0).map(([k]) => k).sort();
    setUnionKey(ks.join(','));
  }, []);
  const want = useCallback((uids: string[]) => {
    uids.forEach((u) => {
      counts.current.set(u, (counts.current.get(u) ?? 0) + 1);
      if (!order.current.includes(u)) order.current.push(u);
    });
    recompute();
    return () => {
      uids.forEach((u) => { const n = (counts.current.get(u) ?? 1) - 1; if (n <= 0) counts.current.delete(u); else counts.current.set(u, n); });
      recompute(); // tombstone: u stays in order.current — listener kept, no churn
    };
  }, [recompute]);

  useEffect(() => {
    if (!USE_FIREBASE || !active || order.current.length === 0) {
      listeners.current.forEach((u) => u());
      listeners.current.clear();
      if (order.current.length === 0) { acc.current = new Map(); setMap(new Map()); }
      return;
    }
    const desired = new Map(chunk(order.current, 30).map((c) => [c.join(','), c]));
    // detach chunks that no longer exist (only ever the trailing, still-growing one)
    [...listeners.current.keys()].forEach((k) => {
      if (!desired.has(k)) { listeners.current.get(k)!(); listeners.current.delete(k); }
    });
    // attach only NEW chunks — existing ones keep streaming untouched
    desired.forEach((ids, k) => {
      if (listeners.current.has(k)) return;
      listeners.current.set(k, onSnapshot(query(collection(db, 'users'), where(documentId(), 'in', ids)), (snap) => {
        snap.docs.forEach((d) => {
          const x = d.data() as UserDoc;
          acc.current.set(d.id, { uid: d.id, name: x.name, initials: x.initials, avatarColor: x.avatarColor, photoURL: x.photoURL, status: x.status, statusText: statusText(x), schedule: x.schedule });
        });
        setMap(new Map(acc.current));
      }));
    });
  }, [unionKey, active]);

  // full teardown only on unmount
  useEffect(() => () => { listeners.current.forEach((u) => u()); listeners.current.clear(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const value = useMemo(() => ({ map, want }), [map, want]);
  return <UsersContext.Provider value={value}>{children}</UsersContext.Provider>;
}

/** Resolve a set of uids → MiniUser via the shared cache. Same signature as the old hook. */
export function useUsers(uids: string[]): Map<string, MiniUser> {
  const { map, want } = useContext(UsersContext);
  const key = [...new Set(uids)].sort().join(',');
  useEffect(() => {
    if (!USE_FIREBASE || !key) return;
    return want(key.split(','));
  }, [key, want]);
  return map;
}

// ---------- Root provider (mount once) ----------
/* Expose the background-pause flag so non-provider listeners (e.g. the Discover geohash
   feed) can detach while the app is backgrounded too. */
const ActiveContext = createContext(true);
export const useLiveActive = () => useContext(ActiveContext);

export function LiveProvider({ children }: { children: React.ReactNode }) {
  const { uid } = useAuth();
  // #1 — detach all listeners after the app sits backgrounded past a grace window; reattach on
  // foreground. Stops paying for friends' presence changes (the hot, change-billed path) while
  // the user can't see them. The grace avoids thrashing on quick app switches.
  const [active, setActive] = useState(true);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') { if (t) { clearTimeout(t); t = null; } setActive(true); }
      else if (!t) { t = setTimeout(() => setActive(false), BACKGROUND_GRACE_MS); }
    });
    return () => { if (t) clearTimeout(t); sub.remove(); };
  }, []);

  return (
    <ActiveContext.Provider value={active}>
      <UsersProvider active={active}>
        <MeProvider uid={uid} active={active}>
          <PlingsProvider uid={uid} active={active}>
            <FriendsProvider uid={uid} active={active}>
              <HangoutsProvider uid={uid} active={active}>
                <GroupsProvider uid={uid} active={active}>{children}</GroupsProvider>
              </HangoutsProvider>
            </FriendsProvider>
          </PlingsProvider>
        </MeProvider>
      </UsersProvider>
    </ActiveContext.Provider>
  );
}
