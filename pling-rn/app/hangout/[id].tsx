import { Redirect, useLocalSearchParams } from 'expo-router';

/* Deep-link target for the hangout Live Activity card (pling://hangout/<id>). expo-router resolves
   it here; we hand off to the Plans tab (where the hangout is listed). Passing `open` so Plans can
   later auto-expand the specific plan. */
export default function HangoutDeepLink() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  // The (tabs) group is now a single pager route; land on it with tab+open params, which the host
  // (app/(tabs)/index.tsx) forwards to the Plans screen via the tabNav hub.
  return <Redirect href={{ pathname: '/(tabs)', params: id ? { tab: 'plans', open: id } : {} }} />;
}
