import { Stack } from 'expo-router';

/* (tabs) is now a single-route group: index.tsx hosts the custom edge-swipe pager
   (components/TabPager.tsx), which mounts all four tab screens itself. The old expo-router <Tabs>
   navigator is gone — Snapchat-style live peek + bounce needs every screen mounted in one strip,
   which a tab navigator can't do (it mounts one screen at a time). */
export default function TabsLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
