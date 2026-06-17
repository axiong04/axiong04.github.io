/* Tab-navigation hub for the custom edge pager (components/TabPager.tsx). Replaces the cross-tab
   router.navigate calls that the old expo-router <Tabs> used — the four tab screens are now plain
   components mounted side-by-side in one swipeable strip, so "go to another tab" is a local index
   change, not a route change. Mirrors lib/settingsHub.ts / lib/runItBackHub.ts (single-subscriber
   event hubs). All four screens are always mounted, so these fire reliably from anywhere. */

export const TAB_HOME = 0;
export const TAB_CIRCLES = 1;
export const TAB_PLANS = 2;
export const TAB_DISCOVER = 3;
export const TAB_COUNT = 4;

/* goTab — switch the active tab. Single subscriber: the pager registers here; everything else
   (Home's "see all friends", banners, TabBar taps go direct) calls goTab(i). */
let goListener: ((i: number) => void) | null = null;
export function onGoTab(fn: (i: number) => void): () => void {
  goListener = fn;
  return () => { if (goListener === fn) goListener = null; };
}
export function goTab(i: number) { goListener?.(i); }

/* activeTab — the pager publishes the landed index; multiple screens may listen (Discover refreshes
   its feed when it becomes active, replacing the old useFocusEffect). */
const activeListeners = new Set<(i: number) => void>();
export function onActiveTab(fn: (i: number) => void): () => void {
  activeListeners.add(fn);
  return () => { activeListeners.delete(fn); };
}
export function setActiveTab(i: number) { activeListeners.forEach((f) => f(i)); }

/* openPlans — switch to Plans AND drive its segment / auto-open a plan. Replaces the
   router params {seg,open} the Plans screen used to read. Single subscriber: the Plans screen. */
export type PlansSignal = { seg?: 'past' | 'upcoming'; open?: string };
let plansListener: ((s: PlansSignal) => void) | null = null;
export function onOpenPlans(fn: (s: PlansSignal) => void): () => void {
  plansListener = fn;
  return () => { if (plansListener === fn) plansListener = null; };
}
export function openPlans(s: PlansSignal) { plansListener?.(s); }
