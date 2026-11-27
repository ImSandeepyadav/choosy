import { StyleSheet, Text, View } from 'react-native';

import { colors, fontFamily } from '@/theme';

import { Icon } from './icon';

export type ReviewItem = { label: string; status: 'approved' | 'pending' | 'rejected' | 'missing'; statusText: string };

/** Checklist rows from frames 09 and S8: "Live selfie · Done", "Video intro · In review". */
export function ReviewList({ items }: { items: ReviewItem[] }) {
  return (
    <View>
      {items.map((item, i) => {
        const tone =
          item.status === 'approved' ? colors.positive : item.status === 'rejected' ? colors.danger : colors.primary;
        return (
          <View
            key={item.label}
            style={[styles.row, i < items.length - 1 && styles.divider]}
            accessible
            accessibilityLabel={`${item.label}: ${item.statusText}`}>
            <Icon name={item.status === 'approved' ? 'check' : item.status === 'rejected' ? 'close' : 'clock'} size={20} color={tone} />
            <Text style={styles.label}>{item.label}</Text>
            <Text style={[styles.status, { color: tone }]}>{item.statusText}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.line },
  label: { flex: 1, fontFamily: fontFamily.body400, fontSize: 15, color: colors.ink },
  status: { fontFamily: fontFamily.body600, fontSize: 13 },
});
