import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { colors, fontFamily, radius, space } from '@/theme';

/** Marigold coin. Deliberately no currency symbol on it. */
function CoinGlyph({ size = 18 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 20 20">
      <Circle cx={10} cy={10} r={9.5} fill={colors.accent} />
      <Circle cx={10} cy={10} r={6.5} fill="none" stroke={colors.accentSoft} strokeWidth={1.5} />
      <Path d="M10 6.5l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z" fill={colors.accentSoft} />
    </Svg>
  );
}

type CoinChipProps = {
  amount: number;
};

export function CoinChip({ amount }: CoinChipProps) {
  return (
    <View style={styles.base} accessible accessibilityLabel={`${amount} Choosy Coins`}>
      <CoinGlyph />
      <Text style={styles.amount}>{amount}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs + 2,
    backgroundColor: colors.accentSoft,
    borderRadius: radius.pill,
    paddingLeft: space.xs + 2,
    paddingRight: space.md,
    paddingVertical: space.xs,
  },
  amount: { fontFamily: fontFamily.body700, fontSize: 14, lineHeight: 18, color: colors.ink },
});
