import { Tabs } from 'expo-router';
import { TabBar } from '@/components/TabBar';

/* 4-tab nav: Home · Circles · Discover · Plans.
   Circles = Friends + Groups merged behind a segmented control (circles.tsx).
   Discover = public nearby events feed (discover.tsx).
   Chrome is the custom frosted SVG <TabBar/> (00-foundation §7), not the default tab bar. */
export default function TabsLayout() {
  return (
    <Tabs
      initialRouteName="index"
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <TabBar {...props} />}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="circles" options={{ title: 'Circles' }} />
      <Tabs.Screen name="discover" options={{ title: 'Discover' }} />
      <Tabs.Screen name="plans" options={{ title: 'Plans' }} />
    </Tabs>
  );
}
