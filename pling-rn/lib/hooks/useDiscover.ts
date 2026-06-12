/* Discover feed — public nearby events with a 12-mile radius, expiring when the event starts.
 *
 * How it stays simple:
 * - One active post per user, enforced structurally: the doc id IS the author's uid
 *   (discoverPosts/{uid}), so a second create just overwrites your own — no race, no count query.
 * - Geo querying via geohash (geofire-common): the radius becomes a handful of orderBy(geohash)
 *   range queries, then we filter to exact distance client-side.
 * - Expiry: expiresAt IS the event start time (max 7 days out). Every query filters
 *   expiresAt > now client-side; a Firestore TTL policy on `expiresAt` garbage-collects
 *   the docs server-side once the event begins.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection, deleteDoc, doc, getDocs, onSnapshot, orderBy, query, serverTimestamp, setDoc,
  startAt, endAt, updateDoc, arrayUnion, arrayRemove, Timestamp, limit,
} from 'firebase/firestore';
import { geohashForLocation, geohashQueryBounds, distanceBetween } from 'geofire-common';
import { db } from '@/lib/firebase';
import { USE_FIREBASE } from '@/lib/config';
import { useLiveActive } from '@/lib/live';
import type { DiscoverPost } from '@/lib/types';
import type { Geo } from '@/lib/location';

const RADIUS_MILES = 12;
const RADIUS_M = RADIUS_MILES * 1609.34;
const MAX_DAYS_OUT = 7; // events must start within one week

const col = () => collection(db, 'discoverPosts');
const isActive = (p: DiscoverPost) => p.expiresAt.toMillis() > Date.now();

/* ---- create / delete (1 active post per user — doc id == uid) ---- */

export async function createDiscoverPost(uid: string, input: {
  authorName: string; authorInitials: string; authorColor?: string;
  asId?: string; link?: string;
  textContent: string; imageUrl: string | null; geo: Geo;
  category: string; place: string; eventDate: Date;
}) {
  const geohash = geohashForLocation([input.geo.lat, input.geo.lng]);
  // the post expires the moment the event starts; clamp to one week out
  const maxMs = Date.now() + MAX_DAYS_OUT * 86400_000;
  const expiresAt = Timestamp.fromMillis(Math.min(input.eventDate.getTime(), maxMs));
  await setDoc(doc(db, 'discoverPosts', uid), {
    postId: uid,
    authorId: uid,
    authorName: input.authorName,
    authorInitials: input.authorInitials,
    authorColor: input.authorColor ?? null,
    asId: input.asId ?? null,
    link: input.link ?? null,
    textContent: input.textContent,
    imageUrl: input.imageUrl,
    category: input.category,
    place: input.place,
    createdAt: serverTimestamp(),
    expiresAt,
    interestedUsers: [],
    location: { lat: input.geo.lat, lng: input.geo.lng, geohash },
  });
}

export async function deleteDiscoverPost(uid: string) {
  await deleteDoc(doc(db, 'discoverPosts', uid));
}

/** Edit my active post in place (interest + author + location stay; content/timing change). */
export async function updateDiscoverPost(uid: string, patch: {
  textContent: string; category: string; place: string; eventDate: Date; imageUrl?: string | null;
}) {
  const maxMs = Date.now() + MAX_DAYS_OUT * 86400_000;
  const data: Record<string, unknown> = {
    textContent: patch.textContent,
    category: patch.category,
    place: patch.place,
    expiresAt: Timestamp.fromMillis(Math.min(patch.eventDate.getTime(), maxMs)),
  };
  if (patch.imageUrl !== undefined) data.imageUrl = patch.imageUrl;
  await updateDoc(doc(db, 'discoverPosts', uid), data);
}

/** Relabel my live post after its posting identity was edited (name/initials/link). */
export async function updateMyPostAuthor(uid: string, patch: {
  authorName: string; authorInitials: string; link?: string;
}) {
  await updateDoc(doc(db, 'discoverPosts', uid), {
    authorName: patch.authorName,
    authorInitials: patch.authorInitials,
    link: patch.link ?? null,
  });
}

/* ---- my active post (drives the "you already have an event" state) ---- */

export function useMyDiscoverPost(uid: string | null): DiscoverPost | null {
  const [post, setPost] = useState<DiscoverPost | null>(null);
  const live = useLiveActive();
  useEffect(() => {
    if (!USE_FIREBASE || !uid) { setPost(null); return; }
    if (!live) return; // backgrounded — detach, keep last value
    return onSnapshot(doc(db, 'discoverPosts', uid), (snap) => {
      const d = snap.data() as DiscoverPost | undefined;
      setPost(d && d.expiresAt && isActive(d) ? d : null);
    });
  }, [uid, live]);
  return post;
}

/* ---- the feed: posts within RADIUS_MILES of the anchor, newest first ----
   Read optimization: the feed is FETCHED (getDocs), not live-streamed. A public feed on
   always-on listeners bills every viewer for every nearby interest-toggle — quadratic at
   scale. Instead we fetch on tab focus + pull-to-refresh; `refresh` is returned so the
   screen can wire both. (Your own post + interest writes still feel instant — local state.) */

export function useDiscoverFeed(anchor: Geo | null): { posts: DiscoverPost[]; loading: boolean; refresh: () => Promise<void> } {
  const [map, setMap] = useState<Map<string, DiscoverPost>>(new Map());
  const [loading, setLoading] = useState(true);
  const hasData = useRef(false); // silent refreshes after first load — no full-page spinner

  const refresh = useCallback(async () => {
    if (!USE_FIREBASE || !anchor) { setMap(new Map()); setLoading(false); return; }
    if (!hasData.current) setLoading(true);
    try {
      // each geohash bound is one range query; results merge into a single map
      const bounds = geohashQueryBounds([anchor.lat, anchor.lng], RADIUS_M);
      const snaps = await Promise.all(bounds.map(([start, end]) =>
        getDocs(query(col(), orderBy('location.geohash'), startAt(start), endAt(end), limit(30)))
      ));
      const acc = new Map<string, DiscoverPost>();
      snaps.forEach((snap) => snap.docs.forEach((d) => acc.set(d.id, { ...(d.data() as DiscoverPost), postId: d.id })));
      setMap(acc);
      hasData.current = true;
    } catch { /* keep the last feed on a failed fetch */ }
    setLoading(false);
  }, [anchor?.lat, anchor?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  // initial load + anchor change
  useEffect(() => { refresh(); }, [refresh]);

  // exact-distance + TTL filter happens here (geohash bounds are approximate)
  const posts = useMemo(() => {
    if (!anchor) return [];
    return [...map.values()]
      .filter((p) => p.createdAt && isActive(p))
      .filter((p) => distanceBetween([p.location.lat, p.location.lng], [anchor.lat, anchor.lng]) * 1000 <= RADIUS_M)
      .sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis());
  }, [map, anchor?.lat, anchor?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  return { posts, loading, refresh };
}

/* ---- interested toggle ---- */

export async function setInterested(postId: string, uid: string, on: boolean) {
  await updateDoc(doc(db, 'discoverPosts', postId), {
    interestedUsers: on ? arrayUnion(uid) : arrayRemove(uid),
  });
}

/* ---- mock posts for USE_FIREBASE=false (demo/web preview) ---- */

export const MOCK_DISCOVER: DiscoverPost[] = [
  {
    postId: 'mock1', authorId: 'mock1', authorName: 'Sigma Chi OSU', authorInitials: 'ΣΧ', authorColor: 'violet',
    link: 'https://instagram.com/sigmachiosu',
    textContent: 'Sigma Chi Welcome Week Party — DJ + free food 🎉',
    imageUrl: 'https://picsum.photos/seed/welcomeweek/800/450', category: 'Social', place: '100 N High St',
    createdAt: Timestamp.fromMillis(Date.now() - 60 * 60_000),
    expiresAt: Timestamp.fromMillis(Date.now() + 18 * 3600_000),
    interestedUsers: ['demo_emily', 'demo_jacob', ...Array.from({ length: 10 }, (_, i) => `demo_int_${i}`)],
    location: { lat: 40.0096, lng: -83.0305, geohash: 'dphsd' },
  },
  {
    postId: 'mock2', authorId: 'mock2', authorName: 'Maya Chen', authorInitials: 'MC', authorColor: 'teal',
    link: 'https://instagram.com/mayachen',
    textContent: 'Pickup soccer at the rec field — all levels welcome ⚽', imageUrl: null, category: 'Sports',
    place: 'RPAC rec field',
    createdAt: Timestamp.fromMillis(Date.now() - 30 * 60_000),
    expiresAt: Timestamp.fromMillis(Date.now() + 20 * 3600_000),
    interestedUsers: ['demo_emily', 'demo_tyler'],
    location: { lat: 40.0125, lng: -83.0305, geohash: 'dphsd' },
  },
  {
    postId: 'mock3', authorId: 'mock3', authorName: 'Jordan Lee', authorInitials: 'JL', authorColor: 'blue',
    link: '',
    textContent: 'Study group for the econ midterm 📚', imageUrl: null, category: 'Study',
    place: 'Thompson Library, 3rd floor',
    createdAt: Timestamp.fromMillis(Date.now() - 2 * 3600_000),
    expiresAt: Timestamp.fromMillis(Date.now() + 10 * 3600_000),
    interestedUsers: [],
    location: { lat: 40.0067, lng: -83.0097, geohash: 'dphsd' },
  },
];

/** mock-mode friend names for social proof (live mode uses the real friend list) */
export const MOCK_FRIEND_NAMES = new Map<string, string>([
  ['demo_emily', 'Emily'],
  ['demo_jacob', 'Jacob'],
]);
