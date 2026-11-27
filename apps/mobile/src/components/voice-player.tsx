import { useAudioPlayer, useAudioPlayerStatus, type AudioSource } from 'expo-audio';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fontFamily } from '@/theme';

import { Icon } from './icon';

type VoicePlayerProps = {
  /** Local file, signed URL, or a bundled asset (`require(...)`). */
  uri: string | Exclude<AudioSource, string | null>;
  /** Known length in seconds, shown before playback starts. */
  seconds?: number;
  /** Waveform seed, so different intros look different. */
  seed?: number;
  /** Large variant (64px button, 40 bars). */
  large?: boolean;
  /** Marigold on purple, for dark cards. */
  dark?: boolean;
  /** Called the first time playback starts. */
  onFirstPlay?: () => void;
};

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** The design's Voice component, playing real audio. Bars fill as it plays. */
export function VoicePlayer({ uri, seconds, seed = 3, large = false, dark = false, onFirstPlay }: VoicePlayerProps) {
  const player = useAudioPlayer(uri);
  const status = useAudioPlayerStatus(player);
  const total = status.duration > 0 ? status.duration : (seconds ?? 0);
  const progress = total > 0 ? Math.min(1, status.currentTime / total) : 0;
  const started = status.playing || status.currentTime > 0;

  const toggle = async () => {
    if (status.playing) {
      player.pause();
      return;
    }
    if (status.didJustFinish || (total > 0 && status.currentTime >= total - 0.05)) await player.seekTo(0);
    if (!started) onFirstPlay?.();
    player.play();
  };

  const count = large ? 40 : 30;
  const button = large ? 64 : 44;
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={status.playing ? 'Pause voice intro' : 'Play voice intro'}
        onPress={toggle}
        style={[styles.button, { width: button, height: button, borderRadius: button / 2, backgroundColor: dark ? colors.accent : colors.primary }]}>
        <Icon name={status.playing ? 'pause' : 'play'} size={large ? 28 : 20} color={dark ? colors.ink : colors.surface} />
      </Pressable>
      <View style={[styles.wave, { height: large ? 48 : 30 }]} importantForAccessibility="no-hide-descendants">
        {Array.from({ length: count }, (_, i) => {
          const h = 0.22 + 0.78 * Math.abs(Math.sin(i * 0.9 + seed) * Math.cos(i * 0.37 + seed * 2));
          const played = i / count < progress;
          const color = played ? (dark ? colors.accent : colors.primary) : dark ? 'rgba(255,255,255,0.38)' : '#C9BFD8';
          return <View key={i} style={[styles.bar, { height: `${Math.round(h * 100)}%`, backgroundColor: color }]} />;
        })}
      </View>
      <Text style={[styles.time, { color: dark ? colors.surface : colors.textSecondary }]}>
        {started ? clock(status.currentTime) : clock(total)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, alignSelf: 'stretch' },
  button: { alignItems: 'center', justifyContent: 'center' },
  wave: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 2 },
  bar: { flex: 1, borderRadius: 2 },
  time: { minWidth: 34, textAlign: 'right', fontFamily: fontFamily.body600, fontSize: 13, fontVariant: ['tabular-nums'] },
});
