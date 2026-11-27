import { StyleSheet, View, type DimensionValue } from 'react-native';

import { colors } from '@/theme';

/** Grey placeholder block for loading states (S14). */
export function Skeleton({ width = '100%', height, radius = 12 }: { width?: DimensionValue; height: number; radius?: number }) {
  return <View style={[styles.block, { width, height, borderRadius: radius }]} />;
}

/** A card-shaped skeleton like the feed's boy card. */
export function CardSkeleton() {
  return (
    <View style={styles.card} accessibilityLabel="Loading">
      <View style={styles.row}>
        <Skeleton width={60} height={60} radius={18} />
        <View style={styles.lines}>
          <Skeleton width="55%" height={18} />
          <Skeleton width="40%" height={14} />
        </View>
      </View>
      <Skeleton height={72} radius={18} />
      <View style={styles.row}>
        <View style={styles.flex}>
          <Skeleton height={48} radius={14} />
        </View>
        <View style={styles.flex}>
          <Skeleton height={48} radius={14} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { backgroundColor: colors.line },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 24, padding: 16, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  lines: { flex: 1, gap: 8 },
  flex: { flex: 1 },
});
