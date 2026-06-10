import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import {
  collection, doc, documentId, getDocs, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, Timestamp, where,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { USE_FIREBASE } from '@/lib/config';
import { useAuth } from '@/lib/hooks/useAuth';
import { logEvent } from '@/lib/events';
import type { MiniUser } from '@/lib/hooks/useUsers';
import type { Geo } from '@/lib/location';
import type { UserDoc, Friend, Pling, Availability } from '@/lib/types';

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
type MeCtx = {
  me: UserDoc | null;
  meReady: boolean;
  setStatus: (status: Availability, freeForMins: number | null) => Promise<void>;
  setUserField: (patch: Partial<UserDoc>) => Promise<void>;
};
const MeContext = createContext<MeCtx>({ me: null, meReady: false, setStatus: async () => {}, setUserField: async () => {} });
export const useMe = () => useContext(MeContext);

function MeProvider({ uid, active, children }: { uid: string | null; active: boolean; children: React.ReactNode }) {
  const [meDoc, setMeDoc] = useState<UserDoc | null>(null);
  const [myLoc, setMyLoc] = useState<{ geo?: Geo; location?: string | null }>({});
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

  const me = useMemo<UserDoc | null>(
    () => (meDoc ? { ...meDoc, geo: myLoc.geo, location: myLoc.location ?? meDoc.location } : null),
    [meDoc, myLoc],
  );

  const setStatus = useCallback(async (status: Availability, freeForMins: number | null) => {
    if (!uid) return;
    const freeUntil = status === 'free' && freeForMins ? Timestamp.fromMillis(Date.now() + freeForMins * 60_000) : null;
    await setDoc(doc(db, 'users', uid), { status, freeUntil, updatedAt: serverTimestamp() }, { merge: true });
    logEvent(uid, status === 'free' ? 'status_free' : 'status_busy', { durationMins: freeForMins });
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
    // #2 cap the feed — only the 50 most recent plings ever stream in.
    const q = query(collection(db, 'plings'), where('toUid', '==', uid), orderBy('createdAt', 'desc'), limit(50));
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
  const [friendsBase, setFriendsBase] = useState<Friend[]>([]);            // presence, no GPS
  const [sharers, setSharers] = useState<string[]>([]);                    // friends sharing location with me
  const [geoMap, setGeoMap] = useState<Map<string, { geo?: Geo; location?: string | null }>>(new Map());

  // stage 1: which uids are my friends (the edges change rarely)
  useEffect(() => {
    if (!USE_FIREBASE || !uid) { setFriendUids([]); return; }
    if (!active) return;
    return onSnapshot(collection(db, 'users', uid, 'friends'), (snap) => setFriendUids(snap.docs.map((d) => d.id)));
  }, [uid, active]);

  // stage 2: presence. #6 — favourites + fill to PRESENCE_CAP get a LIVE listener; any overflow is
  // fetched once (shown, but not streamed). The user doc carries NO GPS now — geo is merged in
  // separately (stage 3) only for friends who've shared their location with you.
  useEffect(() => {
    if (!uid || friendUids.length === 0 || !active) { setFriendsBase([]); setSharers([]); return; }
    const favs = new Set(favKey ? favKey.split(',') : []);
    const ordered = [...friendUids].sort((a, b) => (favs.has(b) ? 1 : 0) - (favs.has(a) ? 1 : 0) || (a < b ? -1 : 1));
    const liveIds = ordered.slice(0, PRESENCE_CAP);
    const restIds = ordered.slice(PRESENCE_CAP);

    const map = new Map<string, Friend>();
    const shareSet = new Set<string>();
    const toFriend = (id: string, u: UserDoc): Friend => {
      if ((u.shareLocationWith ?? []).includes(uid)) shareSet.add(id); else shareSet.delete(id);
      return {
        uid: id, name: u.name, initials: u.initials, avatarColor: u.avatarColor, photoURL: u.photoURL,
        status: u.status, location: null, geo: undefined, schedule: u.schedule, freeUntil: u.freeUntil,
      };
    };
    const emit = () => {
      setFriendsBase([...map.values()].sort((a, b) => (a.uid < b.uid ? -1 : 1)));
      setSharers([...shareSet].sort());
    };

    const unsubs = chunk(liveIds, 10).map((ids) =>
      onSnapshot(query(collection(db, 'users'), where(documentId(), 'in', ids)), (snap) => {
        snap.docs.forEach((d) => map.set(d.id, toFriend(d.id, d.data() as UserDoc)));
        emit();
      })
    );
    let cancelled = false;
    chunk(restIds, 10).forEach((ids) =>
      getDocs(query(collection(db, 'users'), where(documentId(), 'in', ids)))
        .then((snap) => { if (cancelled) return; snap.docs.forEach((d) => map.set(d.id, toFriend(d.id, d.data() as UserDoc))); emit(); })
        .catch(() => {})
    );
    return () => { cancelled = true; unsubs.forEach((f) => f()); };
  }, [uid, friendUids.join(','), favKey, active]);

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

  const friends = useMemo(
    () => friendsBase.map((f) => {
      const l = geoMap.get(f.uid);
      return l ? { ...f, geo: l.geo ?? undefined, location: l.location ?? null } : f;
    }),
    [friendsBase, geoMap],
  );

  return <FriendsContext.Provider value={friends}>{children}</FriendsContext.Provider>;
}

// ---------- Users cache (resolve arbitrary member uids → MiniUser) ----------
const statusText = (x: UserDoc): string => (x.status === 'free' ? 'Free now' : x.status === 'busy' ? 'Busy' : 'No status yet');
type UsersCtx = { map: Map<string, MiniUser>; want: (uids: string[]) => () => void };
const UsersContext = createContext<UsersCtx>({ map: new Map(), want: () => () => {} });

function UsersProvider({ active, children }: { active: boolean; children: React.ReactNode }) {
  const [map, setMap] = useState<Map<string, MiniUser>>(new Map());
  const counts = useRef<Map<string, number>>(new Map());
  const [unionKey, setUnionKey] = useState('');

  const recompute = useCallback(() => {
    const ks = [...counts.current.entries()].filter(([, n]) => n > 0).map(([k]) => k).sort();
    setUnionKey(ks.join(','));
  }, []);
  const want = useCallback((uids: string[]) => {
    uids.forEach((u) => counts.current.set(u, (counts.current.get(u) ?? 0) + 1));
    recompute();
    return () => {
      uids.forEach((u) => { const n = (counts.current.get(u) ?? 1) - 1; if (n <= 0) counts.current.delete(u); else counts.current.set(u, n); });
      recompute();
    };
  }, [recompute]);

  useEffect(() => {
    const ids = unionKey ? unionKey.split(',') : [];
    if (!USE_FIREBASE || ids.length === 0 || !active) { if (ids.length === 0) setMap(new Map()); return; }
    const acc = new Map<string, MiniUser>();
    const unsubs = chunk(ids, 10).map((c) =>
      onSnapshot(query(collection(db, 'users'), where(documentId(), 'in', c)), (snap) => {
        snap.docs.forEach((d) => {
          const x = d.data() as UserDoc;
          acc.set(d.id, { uid: d.id, name: x.name, initials: x.initials, avatarColor: x.avatarColor, photoURL: x.photoURL, status: x.status, statusText: statusText(x), schedule: x.schedule });
        });
        setMap(new Map(acc));
      })
    );
    return () => unsubs.forEach((f) => f());
  }, [unionKey, active]);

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
    <UsersProvider active={active}>
      <MeProvider uid={uid} active={active}>
        <PlingsProvider uid={uid} active={active}>
          <FriendsProvider uid={uid} active={active}>{children}</FriendsProvider>
        </PlingsProvider>
      </MeProvider>
    </UsersProvider>
  );
}
