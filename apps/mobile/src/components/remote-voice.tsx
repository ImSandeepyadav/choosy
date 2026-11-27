import { StyleSheet, View } from 'react-native';

import { useSignedUrl } from '@/hooks/use-signed-url';
import type { Bucket } from '@/lib/media';
import { colors } from '@/theme';

import { Icon } from './icon';
import { VoicePlayer } from './voice-player';

type RemoteVoiceProps = {
  bucket: Bucket;
  path: string | null | undefined;
  seconds?: number;
  seed?: number;
  large?: boolean;
  dark?: boolean;
  onFirstPlay?: () => void;
};

/** VoicePlayer for a stored recording. Shows an inert waveform until the signed URL arrives. */
export function RemoteVoice({ bucket, path, seconds, seed = 3, large = false, dark = false, onFirstPlay }: RemoteVoiceProps) {
  const url = useSignedUrl(bucket, path);
  if (url) {
    return <VoicePlayer key={url} uri={url} seconds={seconds} seed={seed} large={large} dark={dark} onFirstPlay={onFirstPlay} />;
  }
  const button = large ? 64 : 44;
  return (
    <View style={styles.row} accessibilityLabel="Loading voice">
      <View style={[styles.button, { width: button, height: button, borderRadius: button / 2, backgroundColor: dark ? colors.accent : colors.primary }]}>
        <Icon name="play" size={large ? 28 : 20} color={dark ? colors.ink : colors.surface} />
      </View>
      <View style={[styles.wave, { height: large ? 48 : 30, backgroundColor: dark ? 'rgba(255,255,255,0.2)' : colors.lockedTile }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, alignSelf: 'stretch', opacity: 0.6 },
  button: { alignItems: 'center', justifyContent: 'center' },
  wave: { flex: 1, borderRadius: 6 },
});
