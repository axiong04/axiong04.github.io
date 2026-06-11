import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { colors } from '@/theme/tokens';

/* Native date/time field. iOS renders Apple's compact inline picker (tap → wheel popover);
   Android opens the system dialog on tap. The web build lives in DateTimeField.web.tsx. */
export function DateTimeField({ mode, value, onChange, minimumDate, maximumDate }: {
  mode: 'date' | 'time';
  value: Date;
  onChange: (d: Date) => void;
  minimumDate?: Date;
  maximumDate?: Date;
}) {
  const [show, setShow] = useState(false);

  if (Platform.OS === 'ios') {
    // compact picker is itself the tappable input — render it directly
    return (
      <View style={st.iosWrap}>
        <DateTimePicker
          value={value} mode={mode} display="compact"
          minimumDate={minimumDate} maximumDate={maximumDate}
          onChange={(_, d) => d && onChange(d)}
          accentColor={colors.textDark}
        />
      </View>
    );
  }

  // Android: a field that opens the system dialog
  const label = mode === 'date'
    ? value.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
    : value.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return (
    <>
      <Pressable style={st.field} onPress={() => setShow(true)}>
        <Text style={st.fieldTxt}>{label}</Text>
      </Pressable>
      {show && (
        <DateTimePicker
          value={value} mode={mode} display="default"
          minimumDate={minimumDate} maximumDate={maximumDate}
          onChange={(_, d) => { setShow(false); if (d) onChange(d); }}
        />
      )}
    </>
  );
}

const st = StyleSheet.create({
  iosWrap: { alignSelf: 'flex-start' },
  field: { backgroundColor: '#faf5f8', borderRadius: 14, paddingVertical: 13, paddingHorizontal: 15 },
  fieldTxt: { fontSize: 15, color: colors.textDark, fontWeight: '600' },
});
