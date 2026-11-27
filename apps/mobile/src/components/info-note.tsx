import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, fontFamily } from '@/theme';

import { Icon, type IconName } from './icon';

type InfoNoteProps = {
  children: ReactNode;
  icon?: IconName;
  /** purple: general info. green: privacy and safety reassurance. */
  tone?: 'purple' | 'green';
  style?: StyleProp<ViewStyle>;
};

/** Tinted note with a leading icon (role screen, frames 03, 07, 09, S8). */
export function InfoNote({ children, icon = 'info', tone = 'purple', style }: InfoNoteProps) {
  const green = tone === 'green';
  return (
    <View style={[styles.box, { backgroundColor: green ? colors.positiveTint : colors.purpleTint }, style]}>
      <Icon name={icon} size={20} color={green ? colors.positive : colors.primary} />
      <Text style={[styles.text, green && styles.textGreen]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: 16, paddingVertical: 14, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  text: { flex: 1, fontFamily: fontFamily.body400, fontSize: 14, lineHeight: 20, color: colors.ink },
  textGreen: { fontFamily: fontFamily.body600, color: colors.positive },
});
