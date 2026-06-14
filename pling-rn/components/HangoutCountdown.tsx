import { useEffect, useState } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';
import { hangoutCountdown } from '@/lib/hangoutTime';

/* Live "in 2h 15m" / "ends in 40m" / "ended" label for a hangout, ticking every 30s. Renders
   nothing for legacy hangouts with no start timestamp. */
export function HangoutCountdown({ startMs, durationMins, style }: {
  startMs?: number | null;
  durationMins?: number | null;
  style?: StyleProp<TextStyle>;
}) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (startMs == null) return;
    const t = setInterval(() => setTick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, [startMs]);

  const label = hangoutCountdown(startMs, durationMins ?? null);
  if (!label) return null;
  return <Text style={style}>{label}</Text>;
}
