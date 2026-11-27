import { StyleSheet, Text, View } from 'react-native';

import { colors, fontFamily, radius, space } from '@/theme';

export type BadgeVariant = 'bharosemand' | 'naya' | 'superDost';

const variantStyle = {
  bharosemand: { bg: colors.accent, fg: colors.ink },
  naya: { bg: colors.lockedTile, fg: colors.ink },
  superDost: { bg: colors.primary, fg: colors.surface },
} as const;

type BadgeProps = {
  variant: BadgeVariant;
  label: string;
};

export function Badge({ variant, label }: BadgeProps) {
  const { bg, fg } = variantStyle[variant];
  return (
    <View style={[styles.base, { backgroundColor: bg }]}>
      <Text style={[styles.text, { color: fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    paddingHorizontal: space.sm + 2,
    paddingVertical: 3,
  },
  text: { fontFamily: fontFamily.body700, fontSize: 12, lineHeight: 16 },
});
