/* Tiny mock-mode cross-screen feed. When USE_FIREBASE is off there's no backend
   to fan a group proposal out to Plans / the notification bell, so screens share
   these module-level stores instead. Live mode never uses this — Firestore
   listeners (hangouts + plings) do the propagation for every member. */
import type { MockPlan } from '@/data/mock';

export type MockNotif = { e: string; t: string; m: string; a: string };

const plans: MockPlan[] = [];
const notifs: MockNotif[] = [];
const planSubs = new Set<(all: MockPlan[]) => void>();
const notifSubs = new Set<(all: MockNotif[]) => void>();

export function pushMockPlan(p: MockPlan) {
  plans.unshift(p);
  planSubs.forEach((fn) => fn([...plans]));
}
export function onMockPlans(fn: (all: MockPlan[]) => void): () => void {
  planSubs.add(fn);
  fn([...plans]); // replay current state on subscribe
  return () => planSubs.delete(fn);
}

export function pushMockNotif(n: MockNotif) {
  notifs.unshift(n);
  notifSubs.forEach((fn) => fn([...notifs]));
}
export function onMockNotifs(fn: (all: MockNotif[]) => void): () => void {
  notifSubs.add(fn);
  fn([...notifs]);
  return () => notifSubs.delete(fn);
}
