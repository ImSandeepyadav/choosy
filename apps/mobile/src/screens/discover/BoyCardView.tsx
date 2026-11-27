import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BlurPhoto, Button, RemoteVoice, Tag, TrustBadge } from '@/components';
import { api, type BoyCard } from '@/lib/api';
import { goodForLabel } from '@/lib/onboarding';
import { colors, fontFamily } from '@/theme';

type BoyCardViewProps = {
  boy: BoyCard;
  index: number;
  /** Buttons are greyed out until the girl is verified (S7). */
  canAct: boolean;
  busy?: boolean;
  onOpen: () => void;
  onQuestion: () => void;
  onRequest: () => void;
};

export const placeLine = (area: string | null, city: string | null) => [area, city].filter(Boolean).join(', ');

/** Boy card from frame 10 and the component sheet. */
export function BoyCardView({ boy, index, canAct, busy = false, onOpen, onQuestion, onRequest }: BoyCardViewProps) {
  const badge = boy.trusted ? 'trusted' : boy.is_new ? 'new' : null;
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${boy.first_name}, ${boy.age}. Open profile`}
          onPress={onOpen}
          style={styles.identity}>
          <BlurPhoto blurPath={boy.blur_path} size={60} radius={18} tone={index % 6} />
          <View style={styles.names}>
            <Text style={styles.name}>
              {boy.first_name}, {boy.age}
            </Text>
            <Text style={styles.place}>{placeLine(boy.area, boy.city)}</Text>
          </View>
        </Pressable>
        {badge && <TrustBadge kind={badge} />}
      </View>

      {boy.voice && (
        <View style={styles.voice}>
          <Text style={styles.answered}>
            Answered: <Text style={styles.question}>{boy.voice.question}</Text>
          </Text>
          <RemoteVoice
            bucket="voice-intros"
            path={boy.voice.path}
            seconds={Math.round(boy.voice.duration_ms / 1000)}
            seed={3 + (index % 5) * 2}
            onFirstPlay={() => api.recordVoicePlay(boy.id).catch(() => {})}
          />
        </View>
      )}

      {(boy.girl_tags.length > 0 || boy.good_for.length > 0) && (
        <View style={styles.tags}>
          {boy.girl_tags.slice(0, 2).map((t) => (
            <Tag key={t} label={t} />
          ))}
          {boy.good_for.map((t) => (
            <Tag key={t} label={goodForLabel(t)} variant="outline" />
          ))}
        </View>
      )}

      <View style={styles.actions}>
        <Button label="Send a question" variant="tint" size={48} disabled={!canAct || busy} onPress={onQuestion} style={styles.action} />
        <Button label="Friend request" size={48} disabled={!canAct || busy} onPress={onRequest} style={styles.action} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 24, padding: 16, gap: 14 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  identity: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
  names: { flex: 1, gap: 3 },
  name: { fontFamily: fontFamily.display700, fontSize: 20, lineHeight: 22, color: colors.ink },
  place: { fontFamily: fontFamily.body400, fontSize: 14, color: colors.textSecondary },
  voice: { backgroundColor: colors.purpleTint, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 14, gap: 10 },
  answered: { fontFamily: fontFamily.body400, fontSize: 13, lineHeight: 18, color: colors.textSecondary },
  question: { fontFamily: fontFamily.body700, color: colors.ink },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  actions: { flexDirection: 'row', gap: 8 },
  action: { flex: 1, alignSelf: 'auto', paddingHorizontal: 8 },
});
