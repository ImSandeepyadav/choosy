import { Redirect } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Screen } from '@/components';
import type { ReviewState } from '@/hooks/use-review-status';
import { BannedScreen } from '@/screens/BannedScreen';
import { FinishDeletionScreen } from '@/screens/FinishDeletionScreen';
import { RetakeCard } from '@/screens/RetakeCard';
import { colors, space } from '@/theme';

// Dev only: account states that real test accounts can't safely be put into (rejected
// review, suspended, deletion half done), rendered with sample data. The preview can't be
// tapped, because the real screens' buttons act on the signed-in account.

type State = 'retake' | 'banned' | 'closing';

const SAMPLE_REVIEW: ReviewState = {
  selfie: 'rejected',
  voice: 'rejected',
  video: 'approved',
  waitlistPosition: null,
  allApproved: false,
  reasons: { selfie: "Your face wasn't clearly visible. Retake it in good light.", voice: null, video: null },
};

export default function DevStates() {
  const [state, setState] = useState<State>('retake');
  if (!__DEV__) return <Redirect href="/" />;

  return (
    <View style={styles.root}>
      <View style={styles.preview} pointerEvents="none">
        {state === 'retake' && (
          <Screen>
            <View style={styles.retake}>
              <AppText variant="title">Discover</AppText>
              <RetakeCard review={SAMPLE_REVIEW} />
            </View>
          </Screen>
        )}
        {state === 'banned' && <BannedScreen />}
        {state === 'closing' && <FinishDeletionScreen />}
      </View>
      <View style={styles.switcher}>
        <AppText variant="small" color="textSecondary" style={styles.note}>
          Preview with sample data · not tappable
        </AppText>
        <View style={styles.buttons}>
          <Button label="Retake" size={44} variant={state === 'retake' ? 'primary' : 'secondary'} onPress={() => setState('retake')} style={styles.button} />
          <Button label="Suspended" size={44} variant={state === 'banned' ? 'primary' : 'secondary'} onPress={() => setState('banned')} style={styles.button} />
          <Button label="Deleting" size={44} variant={state === 'closing' ? 'primary' : 'secondary'} onPress={() => setState('closing')} style={styles.button} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ground },
  preview: { flex: 1 },
  retake: { paddingTop: space.lg, gap: space.lg },
  switcher: { borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.surface, padding: space.sm, paddingBottom: space.xl, gap: space.xs },
  note: { textAlign: 'center' },
  buttons: { flexDirection: 'row', gap: space.xs },
  button: { flex: 1, alignSelf: 'auto', paddingHorizontal: 4 },
});
