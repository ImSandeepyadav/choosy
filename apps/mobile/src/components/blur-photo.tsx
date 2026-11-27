import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { useSignedUrl } from '@/hooks/use-signed-url';
import { colors } from '@/theme';

import { Icon } from './icon';
import { Portrait } from './portrait';

type BlurPhotoProps = {
  /** profile-blur path (a 32 px copy). Missing → illustrated placeholder. */
  blurPath: string | null | undefined;
  size: number;
  radius?: number;
  /** Placeholder palette when there is no photo. */
  tone?: number;
  long?: boolean;
  locked?: boolean;
};

/**
 * Someone else's photo as the design's locked Portrait: blurred, with a lock badge.
 * Only the tiny blur copy is ever downloaded (D-013), so nothing clear reaches the phone.
 */
export function BlurPhoto({ blurPath, size, radius = 18, tone = 0, long = false, locked = true }: BlurPhotoProps) {
  const url = useSignedUrl('profile-blur', blurPath);
  const lock = Math.round(Math.min(34, Math.max(20, size * 0.3)));
  return (
    <View style={{ width: size, height: size }} accessibilityRole="image" accessibilityLabel="Photo locked, blurred">
      <View style={[styles.clip, { width: size, height: size, borderRadius: radius }]}>
        {url ? (
          <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={Math.max(6, size * 0.12)} />
        ) : (
          <Portrait tone={tone} long={long} size={size} radius={radius} />
        )}
      </View>
      {locked && (
        <View style={[styles.lock, { width: lock, height: lock, borderRadius: lock / 2, right: radius >= size / 2 ? -2 : 6, bottom: radius >= size / 2 ? -2 : 6 }]}>
          <Icon name="lock" size={Math.round(lock * 0.55)} color={colors.surface} strokeWidth={2.2} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden', backgroundColor: colors.lockedTile },
  lock: {
    position: 'absolute',
    backgroundColor: colors.ink,
    borderWidth: 1.5,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
