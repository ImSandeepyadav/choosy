import { Image, StyleSheet, View } from 'react-native';

import { colors } from '@/theme';

import { Icon } from './icon';

export type AvatarSize = 36 | 40 | 48 | 52 | 72;

type AvatarProps = {
  size?: AvatarSize;
  uri?: string;
  /**
   * Locked shows `uri` as given (the server has already blurred it) or a plain tile.
   * Never blur on the device: originals must not reach the phone before unlock.
   */
  locked?: boolean;
  accessibilityLabel?: string;
};

export function Avatar({ size = 48, uri, locked = false, accessibilityLabel }: AvatarProps) {
  const borderRadius = Math.round(size * 0.32);
  const badge = Math.max(16, Math.round(size * 0.36));
  return (
    <View
      style={{ width: size, height: size }}
      accessible={!!accessibilityLabel}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="image">
      {uri ? (
        <Image source={{ uri }} style={[styles.fill, { borderRadius }]} />
      ) : (
        <View style={[styles.fill, styles.placeholder, { borderRadius }]}>
          {!locked && <Icon name="user" size={Math.round(size * 0.5)} color={colors.textSecondary} />}
        </View>
      )}
      {locked && (
        <View
          style={[
            styles.lockBadge,
            { width: badge, height: badge, borderRadius: badge / 2, right: -2, bottom: -2 },
          ]}>
          <Icon name="lock" size={Math.round(badge * 0.6)} color={colors.ink} strokeWidth={2.4} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  placeholder: { backgroundColor: colors.lockedTile, alignItems: 'center', justifyContent: 'center' },
  lockBadge: {
    position: 'absolute',
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
  },
});
