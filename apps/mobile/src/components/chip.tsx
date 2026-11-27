import { Pressable, StyleSheet, Text } from 'react-native';

import { colors, fontFamily, minTouch, radius, space } from '@/theme';

type ChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
};

export function Chip({ label, selected, onPress }: ChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.base, selected ? styles.on : styles.off]}>
      <Text style={[styles.text, selected ? styles.textOn : styles.textOff]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    height: minTouch,
    minWidth: minTouch,
    borderRadius: radius.pill,
    paddingHorizontal: space.lg,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  on: { backgroundColor: colors.primary, borderColor: colors.primary },
  off: { backgroundColor: colors.surface, borderColor: colors.line },
  text: { fontSize: 15, lineHeight: 20 },
  textOn: { fontFamily: fontFamily.body600, color: colors.surface },
  textOff: { fontFamily: fontFamily.body500, color: colors.ink },
});
