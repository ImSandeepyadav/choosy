import { StyleSheet, Text, View } from 'react-native';

import { colors, fontFamily, radius, space } from '@/theme';

type TagProps = {
  /** Words only. Never pass a count (no "12 friends", no "4.8"). */
  label: string;
  size?: 12 | 13;
  /** green: what girls said. outline: what he's a good friend for. */
  variant?: 'green' | 'outline';
};

export function Tag({ label, size = 13, variant = 'green' }: TagProps) {
  const outline = variant === 'outline';
  return (
    <View style={[styles.base, outline && styles.outline]}>
      <Text style={[styles.text, { fontSize: size, lineHeight: size + 5 }, outline && styles.outlineText]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    alignSelf: 'flex-start',
    backgroundColor: colors.positiveTint,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm + 2,
    paddingVertical: space.xs,
  },
  text: { fontFamily: fontFamily.body600, color: colors.positive },
  outline: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, paddingVertical: space.xs - 1 },
  outlineText: { fontFamily: fontFamily.body500, color: colors.textSecondary },
});
