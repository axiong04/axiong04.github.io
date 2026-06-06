import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '@/theme/tokens';

export function ScreenStub({ title, note }: { title: string; note: string }) {
  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
      </View>
      <View style={styles.body}>
        <Text style={styles.note}>{note}</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.appBg },
  header: { paddingHorizontal: 22, paddingVertical: 10 },
  title: { fontSize: 28, fontWeight: '800', color: colors.textDark, letterSpacing: -0.5 },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30 },
  note: { fontSize: 14, color: colors.textGray, textAlign: 'center', lineHeight: 20 },
});
