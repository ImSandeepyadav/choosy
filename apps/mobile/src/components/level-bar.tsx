import { StyleSheet, View } from 'react-native';

import { colors } from '@/theme';

const SEGMENTS = 5;

type LevelBarProps = {
  /** 1–5. Values outside the range are clamped. */
  level: number;
};

export function LevelBar({ level }: LevelBarProps) {
  const filled = Math.max(1, Math.min(SEGMENTS, Math.round(level)));
  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Level ${filled} / ${SEGMENTS}`}
      accessibilityValue={{ min: 1, max: SEGMENTS, now: filled }}>
      {Array.from({ length: SEGMENTS }, (_, i) => (
        <View key={i} style={[styles.segment, { backgroundColor: i < filled ? colors.primary : colors.line }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 3 },
  segment: { flex: 1, height: 6, borderRadius: 3 },
});
