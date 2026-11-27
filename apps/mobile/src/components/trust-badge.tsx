import { StyleSheet, Text, View } from 'react-native';

import { colors, fontFamily } from '@/theme';

import { Icon, type IconName } from './icon';

export type TrustBadgeKind = 'trusted' | 'new' | 'super' | 'verified' | 'best' | 'premium';

const look: Record<TrustBadgeKind, { label: string; bg: string; fg: string; icon?: IconName }> = {
  trusted: { label: 'Trusted', bg: colors.accent, fg: colors.ink, icon: 'shield' },
  new: { label: 'New', bg: colors.purpleTint, fg: colors.primary },
  super: { label: 'Super friend', bg: colors.primary, fg: colors.surface, icon: 'shield' },
  verified: { label: 'Selfie verified', bg: colors.positiveTint, fg: colors.positive, icon: 'check' },
  best: { label: 'Best Friend · private', bg: colors.ink, fg: colors.accent, icon: 'shield' },
  premium: { label: 'Premium', bg: colors.accent, fg: colors.ink },
};

/** Trust badges from the component sheet: Trusted, New, Super friend, Selfie verified, Best Friend. */
export function TrustBadge({ kind, label }: { kind: TrustBadgeKind; label?: string }) {
  const l = look[kind];
  return (
    <View style={[styles.base, { backgroundColor: l.bg }]}>
      {l.icon && <Icon name={l.icon} size={14} color={l.fg} strokeWidth={2.2} />}
      <Text style={[styles.text, { color: l.fg }]}>{label ?? l.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 26, paddingHorizontal: 10, borderRadius: 13, alignSelf: 'flex-start' },
  text: { fontFamily: fontFamily.body700, fontSize: 12 },
});
