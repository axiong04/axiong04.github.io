import { useEffect, useRef } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { TabPager } from '@/components/TabPager';
import { goTab, openPlans, TAB_CIRCLES, TAB_DISCOVER, TAB_HOME, TAB_PLANS } from '@/lib/tabNav';

const tabIndexFor = (tab?: string) =>
  tab === 'circles' ? TAB_CIRCLES :
  tab === 'plans' ? TAB_PLANS :
  tab === 'discover' ? TAB_DISCOVER : TAB_HOME;

/* The single route under (tabs) — hosts the custom edge pager. Deep links arrive here as params
   (the hangout Live-Activity redirect and notification taps → ?tab=plans&open=<id>). On the FIRST
   mount we seed the landing tab; for params that arrive later (a tap while the app is already open)
   we drive the pager via the tabNav hub, since initialIndex only seeds the pager once. */
export default function TabsHost() {
  const p = useLocalSearchParams<{ tab?: string; open?: string; seg?: string }>();
  const router = useRouter();
  const initial = useRef(tabIndexFor(p.tab)).current; // captured once for the very first mount
  const mounted = useRef(false);

  useEffect(() => {
    const hasNav = p.tab || p.open || p.seg;
    if (!hasNav) { mounted.current = true; return; }
    // First mount with params: initialIndex already lands the right tab; later taps need goTab.
    if (mounted.current && p.tab) goTab(tabIndexFor(p.tab));
    mounted.current = true;
    const seg = p.seg === 'past' || p.seg === 'upcoming' ? p.seg : undefined;
    // defer a tick so the Plans screen's onOpenPlans subscription is registered
    const t = setTimeout(() => { if (p.open || seg) openPlans({ open: p.open || undefined, seg }); }, 0);
    router.setParams({ tab: '', open: '', seg: '' }); // clear so it doesn't refire on re-render
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.tab, p.open, p.seg]);

  return <TabPager initialIndex={initial} />;
}
