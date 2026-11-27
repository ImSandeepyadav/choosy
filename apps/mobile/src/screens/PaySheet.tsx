import { StyleSheet, Text, View } from 'react-native';

import { AppText, BottomSheet, Button, CoinDot } from '@/components';
import { colors, fontFamily, space } from '@/theme';

// Frames 15b, 16b, 33b, in test mode (D-017): no money moves until Google Play Billing is connected.

type PaySheetProps = {
  visible: boolean;
  title: string;
  subtitle: string;
  price: string;
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
  coinItem?: boolean;
};

export function PaySheet({ visible, title, subtitle, price, busy, onConfirm, onClose, coinItem = false }: PaySheetProps) {
  return (
    <BottomSheet visible={visible} onClose={() => !busy && onClose()}>
      <AppText variant="label" color="textSecondary">
        Test purchase
      </AppText>
      <View style={styles.item}>
        <View style={styles.icon}>{coinItem ? <CoinDot size={28} /> : <Text style={styles.c}>C</Text>}</View>
        <View style={styles.flex}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </View>
        <Text style={styles.title}>{price}</Text>
      </View>
      <AppText variant="caption" color="textSecondary" style={styles.note}>
        Test mode: no money is charged. Real payments will go through Google Play.
        {coinItem ? " Coins can only be spent on Choosy features. They can't be cashed out." : ' Cancel anytime.'}
      </AppText>
      <Button label={busy ? 'Processing…' : coinItem ? '1-tap buy' : 'Subscribe'} disabled={busy} onPress={onConfirm} style={styles.buy} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    marginTop: space.sm,
  },
  icon: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.purpleTint, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  c: {
    width: 48,
    height: 48,
    lineHeight: 48,
    textAlign: 'center',
    fontFamily: fontFamily.display800,
    fontSize: 18,
    color: colors.accent,
    backgroundColor: colors.primary,
  },
  flex: { flex: 1, gap: 2 },
  title: { fontFamily: fontFamily.body700, fontSize: 16, color: colors.ink },
  subtitle: { fontFamily: fontFamily.body400, fontSize: 13, color: colors.textSecondary },
  note: { marginTop: space.lg, marginBottom: space.lg },
  buy: { backgroundColor: colors.positive },
});
