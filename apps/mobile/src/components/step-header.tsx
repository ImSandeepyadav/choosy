import { Pressable, StyleSheet, View } from 'react-native';

import { colors, space } from '@/theme';

import { AppText } from './app-text';
import { Icon } from './icon';

type StepHeaderProps = {
  /** 1-based. */
  step: number;
  total: number;
  /** Hidden when not set (the first step has nowhere to go back to). */
  onBack?: () => void;
};

/** Back button, segmented progress and "1/4", as in frames 03–08. */
export function StepHeader({ step, total, onBack }: StepHeaderProps) {
  return (
    <View style={styles.row}>
      {onBack ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={styles.back} hitSlop={4}>
          <Icon name="back" size={20} />
        </Pressable>
      ) : (
        <View style={styles.backSpacer} />
      )}
      <View
        style={styles.track}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={`Step ${step} of ${total}`}
        accessibilityValue={{ min: 0, max: total, now: step }}>
        {Array.from({ length: total }, (_, i) => (
          <View key={i} style={[styles.segment, i < step && styles.segmentOn]} />
        ))}
      </View>
      <AppText variant="label" color="textSecondary" importantForAccessibility="no">
        {step}/{total}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: space.sm },
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backSpacer: { width: 0, height: 44 },
  track: { flex: 1, flexDirection: 'row', gap: 6 },
  segment: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.line },
  segmentOn: { backgroundColor: colors.primary },
});
