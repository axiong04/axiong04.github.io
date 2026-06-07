import { Tabs } from 'expo-router';
import { TabBar } from '@/components/TabBar';

/* 4-tab nav matching the HTML prototype: Home · Circles · Plans · Friends.
   (Schedule tab removed — its content lives in Home → Settings → Schedule.)
   Naming: "Circles" is canonical here; the HTML Groups tab is aligned to it.
   Chrome is the custom frosted SVG <TabBar/> (00-foundation §7), not the default tab bar. */
export default function TabsLayout() {
  return (
    <Tabs
      initialRouteName="index"
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <TabBar {...props} />}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="groups" options={{ title: 'Circles' }} />
      <Tabs.Screen name="plans" options={{ title: 'Plans' }} />
      <Tabs.Screen name="friends" options={{ title: 'Friends' }} />
    </Tabs>
  );
}
