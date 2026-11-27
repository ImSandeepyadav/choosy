import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, fontFamily } from '@/theme';

import { Icon, type IconName } from './icon';

/** The design's coin glyph: a marigold disc with an ink ring. */
export function CoinDot({ size = 20 }: { size?: number }) {
  const ring = size <= 16 ? 1 : 2;
  return (
    <View
      importantForAccessibility="no"
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: size - 6,
          height: size - 6,
          borderRadius: (size - 6) / 2,
          borderWidth: ring,
          borderColor: colors.ink,
        }}
      />
    </View>
  );
}

/** Coin balance pill in screen headers (frames 10, 28). */
export function CoinPill({ amount, onPress }: { amount: number; onPress?: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Coin balance: ${amount}`} onPress={onPress} style={styles.coinPill}>
      <CoinDot />
      <Text style={styles.coinText}>{amount}</Text>
    </Pressable>
  );
}

type IconButtonProps = {
  icon: IconName;
  accessibilityLabel: string;
  onPress: () => void;
  size?: 44 | 48;
  color?: string;
  /** white: on photos and dark headers, without a border. */
  tone?: 'outline' | 'white' | 'grey';
  style?: StyleProp<ViewStyle>;
};

/** Round icon button: Back, Filters, Report, Close. */
export function IconButton({ icon, accessibilityLabel, onPress, size = 44, color = colors.ink, tone = 'outline', style }: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        styles.iconButton,
        { width: size, height: size, borderRadius: size / 2 },
        tone === 'outline' && styles.outline,
        tone === 'grey' && styles.grey,
        pressed && styles.pressed,
        style,
      ]}>
      <Icon name={icon} size={size === 48 ? 22 : 20} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  coinPill: {
    height: 44,
    paddingLeft: 10,
    paddingRight: 14,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  coinText: { fontFamily: fontFamily.body700, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] },
  iconButton: { backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  outline: { borderWidth: 1, borderColor: colors.line },
  grey: { backgroundColor: colors.ground },
  pressed: { opacity: 0.8 },
});
