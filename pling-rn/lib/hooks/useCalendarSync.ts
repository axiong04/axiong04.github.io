import { useCallback, useEffect, useState } from 'react';
import { Alert, Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Calendar from 'expo-calendar';

const KEY = 'pling_synced_calendar_ids';

/* Local calendar-connection state. We only request READ access + remember which calendar
   ids are synced (in AsyncStorage); we never write to the calendar. */
export function useCalendarSync() {
  const [calIds, setCalIds] = useState<string[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(KEY);
        if (raw) setCalIds(JSON.parse(raw));
      } catch { /* ignore */ }
    })();
  }, []);

  const persist = useCallback(async (ids: string[]) => {
    setCalIds(ids);
    try { await AsyncStorage.setItem(KEY, JSON.stringify(ids)); } catch { /* ignore */ }
  }, []);

  /* Apple Calendar: request permission, store every readable event calendar's id. */
  const connectApple = useCallback(async (): Promise<boolean> => {
    const { status } = await Calendar.requestCalendarPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(
        'Calendar access needed',
        'Turn on Calendar access for Pling in Settings so we can auto-set you busy during classes and events.',
        [{ text: 'Not now', style: 'cancel' }, { text: 'Open Settings', onPress: () => Linking.openSettings() }],
      );
      return false;
    }
    const cals = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
    await persist(cals.map((c) => c.id));
    return true;
  }, [persist]);

  const disconnect = useCallback(async () => { await persist([]); }, [persist]);

  /* Is a timed calendar event happening RIGHT NOW across the synced calendars? Drives the
     "auto-set busy during classes & events" feature (previously this hook stored calendar ids but
     never actually read events — connecting did nothing). All-day events are ignored. */
  const isBusyOnCalendarNow = useCallback(async (): Promise<boolean> => {
    if (calIds.length === 0) return false;
    try {
      const now = Date.now();
      const events = await Calendar.getEventsAsync(calIds, new Date(now - 60_000), new Date(now + 60_000));
      return events.some((e) => !e.allDay
        && new Date(e.startDate).getTime() <= now && new Date(e.endDate).getTime() >= now);
    } catch {
      return false;
    }
  }, [calIds]);

  return { calIds, connected: calIds.length > 0, count: calIds.length, connectApple, disconnect, isBusyOnCalendarNow };
}
