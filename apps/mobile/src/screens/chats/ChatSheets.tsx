import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppText, BlurPhoto, BottomSheet, Button, CoinDot, Icon, type IconName } from '@/components';
import { LEVEL_NAMES } from '@/lib/format';
import { colors, fontFamily, space } from '@/theme';

const LADDER = [
  { when: 'When the request is accepted', gives: 'Text chat and icebreakers only. Numbers and links blocked.' },
  { when: '3 active days', gives: 'Voice notes' },
  { when: 'After Level 2, both tap "Reveal"', gives: 'Both photos and his video, free. You can give tags.' },
  { when: '10 active days within 14', gives: 'You can share a number or Insta.' },
  { when: '20 active days within 30, both confirm', gives: 'Private badge only you two can see. Expires after 30 days without chatting.' },
];

/** "21 Friendship ladder · sheet". */
export function LadderSheet({ visible, level, onClose }: { visible: boolean; level: number; onClose: () => void }) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Friendship ladder" closeButton>
      <View style={styles.ladder}>
        {LADDER.map((step, i) => {
          const here = i + 1 === level;
          return (
            <View key={step.when} style={[styles.step, here && styles.stepHere]}>
              <View style={[styles.stepNum, here && styles.stepNumHere]}>
                <Text style={[styles.stepNumText, here && styles.stepNumTextHere]}>{i + 1}</Text>
              </View>
              <View style={styles.flex}>
                <View style={styles.stepTitleRow}>
                  <Text style={styles.stepTitle}>{LEVEL_NAMES[i]}</Text>
                  {here && (
                    <View style={styles.here}>
                      <Text style={styles.hereText}>{"You're here"}</Text>
                    </View>
                  )}
                </View>
                <AppText variant="caption" color="textSecondary">
                  {step.when}
                </AppText>
                <Text style={styles.gives}>{step.gives}</Text>
              </View>
            </View>
          );
        })}
        <View style={styles.footnote}>
          <Icon name="info" size={18} color={colors.primary} />
          <AppText variant="caption" style={styles.flex}>
            Active day means you both sent at least one message that day.
          </AppText>
        </View>
      </View>
    </BottomSheet>
  );
}

type UnlockSheetProps = {
  visible: boolean;
  name: string;
  /** Girl unlocking a boy: photos and his video. Boy unlocking a girl: what she said yes to. */
  what: string;
  blurPaths: (string | null)[];
  hasVideo: boolean;
  coins: number;
  busy: boolean;
  onUnlock: () => void;
  onBuyCoins: () => void;
  onClose: () => void;
};

/** "22 Unlock · sheet". 25 coins now, or free at Level 3. */
export function UnlockSheet({ visible, name, what, blurPaths, hasVideo, coins, busy, onUnlock, onBuyCoins, onClose }: UnlockSheetProps) {
  const enough = coins >= 25;
  return (
    <BottomSheet visible={visible} onClose={() => !busy && onClose()} title={`${name}'s ${what}`}>
      <View style={styles.grid}>
        {blurPaths.slice(0, 5).map((p, i) => (
          <BlurPhoto key={`${p}-${i}`} blurPath={p} size={96} radius={16} tone={i} />
        ))}
        {hasVideo && (
          <View style={styles.videoTile}>
            <Icon name="play" size={14} color={colors.surface} />
            <Text style={styles.videoText}>Video</Text>
          </View>
        )}
      </View>
      {(
        [
          ['eye', `${name} will know you viewed them`],
          ['eyeoff', 'Screenshots and screen recording are blocked'],
          ['ladder', 'These also unlock free at Level 3'],
        ] as [IconName, string][]
      ).map(([icon, text]) => (
        <View key={text} style={styles.point}>
          <Icon name={icon} size={18} color={colors.primary} />
          <AppText variant="body" style={styles.flex}>
            {text}
          </AppText>
        </View>
      ))}
      <View style={styles.priceRow}>
        <View style={styles.priceLeft}>
          <CoinDot size={28} />
          <Text style={styles.price}>25 coins</Text>
        </View>
        <AppText variant="label" color="textSecondary">
          You have {coins} coins
        </AppText>
      </View>
      {enough ? (
        <Button label={busy ? 'Opening…' : 'View for 25 coins'} disabled={busy} onPress={onUnlock} />
      ) : (
        <Button label="Buy coins" onPress={onBuyCoins} />
      )}
      <Button label="Wait for Level 3" variant="text" size={48} onPress={onClose} style={styles.stretch} />
    </BottomSheet>
  );
}

type PhotoReplySheetProps = {
  visible: boolean;
  name: string;
  blurPath: string | null;
  hasVideo: boolean;
  busy: boolean;
  onAnswer: (answer: 'photo' | 'photo_video' | 'declined') => void;
  onClose: () => void;
};

/** "24 Photo request reply · sheet". */
export function PhotoReplySheet({ visible, name, blurPath, hasVideo, busy, onAnswer, onClose }: PhotoReplySheetProps) {
  return (
    <BottomSheet visible={visible} onClose={() => !busy && onClose()}>
      <View style={styles.replyHead}>
        <BlurPhoto blurPath={blurPath} size={44} radius={22} />
        <Text style={styles.replyTitle}>{name} wants to see your photo</Text>
      </View>
      <View style={styles.replyButtons}>
        <Button label="Photo only" size={52} disabled={busy} onPress={() => onAnswer('photo')} style={styles.replyButton} />
        {hasVideo && <Button label="Photo + video" size={52} disabled={busy} onPress={() => onAnswer('photo_video')} style={styles.replyButton} />}
        <Button label="Not now" variant="secondary" size={52} disabled={busy} onPress={() => onAnswer('declined')} style={styles.replyButton} />
      </View>
      <View style={styles.replyInfo}>
        <View style={styles.point}>
          <Icon name="check" size={18} color={colors.primary} strokeWidth={2.2} />
          <AppText variant="body" style={styles.flex}>
            <Text style={styles.bold}>If you say yes,</Text> he can spend 25 coins to see it now, or see it free at Level 3.
          </AppText>
        </View>
        <View style={styles.point}>
          <Icon name="clock" size={18} color={colors.primary} />
          <AppText variant="body" style={styles.flex}>
            <Text style={styles.bold}>If you say no,</Text> {"he can't ask again for 7 days."}
          </AppText>
        </View>
      </View>
      <View style={styles.point}>
        <Icon name="shield" size={18} color={colors.positive} />
        <AppText variant="label" color="positive" style={styles.flex}>
          Your verification video is never shown to anyone.
        </AppText>
      </View>
    </BottomSheet>
  );
}

/** "32 Photo request sent · sheet". */
export function PhotoRequestSentSheet({ visible, name, onClose }: { visible: boolean; name: string; onClose: () => void }) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Request sent">
      <AppText color="textSecondary">{name} has three choices:</AppText>
      <View style={styles.choices}>
        {(
          [
            ['image', 'Photo only'],
            ['video', 'Photo + video'],
            ['clock', 'Not now'],
          ] as [IconName, string][]
        ).map(([icon, text]) => (
          <View key={text} style={styles.point}>
            <Icon name={icon} size={18} color={colors.primary} />
            <AppText variant="bodyStrong">{text}</AppText>
          </View>
        ))}
      </View>
      <AppText variant="body">If she says yes: see it now for 25 coins, or free at Level 3.</AppText>
      <AppText variant="body" style={styles.gap}>
        {"If she says no: you can't ask again for 7 days."}
      </AppText>
      <View style={styles.point}>
        <Icon name="lock" size={18} color={colors.positive} />
        <AppText variant="label" color="positive" style={styles.flex}>
          Without her yes, her photo can never be opened.
        </AppText>
      </View>
      <Button label="Got it" onPress={onClose} style={styles.gotIt} />
    </BottomSheet>
  );
}

type MoreSheetProps = {
  visible: boolean;
  name: string;
  onLadder: () => void;
  onReport: () => void;
  onBlock: () => void;
  onClose: () => void;
};

/** Options behind the ⋯ in the chat header. */
export function MoreSheet({ visible, name, onLadder, onReport, onBlock, onClose }: MoreSheetProps) {
  const rows: [IconName, string, () => void, boolean][] = [
    ['ladder', 'Friendship ladder', onLadder, false],
    ['flag', `Report ${name}`, onReport, true],
    ['block', `Block ${name}`, onBlock, true],
  ];
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      {rows.map(([icon, label, action, danger]) => (
        <Pressable key={label} accessibilityRole="button" onPress={action} style={styles.moreRow}>
          <Icon name={icon} size={20} color={danger ? colors.danger : colors.ink} />
          <Text style={[styles.moreText, danger && styles.danger]}>{label}</Text>
        </Pressable>
      ))}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  stretch: { alignSelf: 'stretch' },
  ladder: { gap: 6 },
  step: { borderWidth: 1, borderColor: colors.line, borderRadius: 16, padding: 12, flexDirection: 'row', gap: 12 },
  stepHere: { backgroundColor: colors.purpleTint, borderColor: colors.primary },
  stepNum: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.ground, alignItems: 'center', justifyContent: 'center' },
  stepNumHere: { backgroundColor: colors.primary },
  stepNumText: { fontFamily: fontFamily.display700, fontSize: 16, color: colors.primary },
  stepNumTextHere: { color: colors.surface },
  stepTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepTitle: { fontFamily: fontFamily.body700, fontSize: 15, color: colors.ink },
  here: { height: 22, paddingHorizontal: 8, borderRadius: 11, backgroundColor: colors.primary, justifyContent: 'center' },
  hereText: { fontFamily: fontFamily.body700, fontSize: 11, color: colors.surface },
  gives: { fontFamily: fontFamily.body400, fontSize: 13, lineHeight: 18, color: colors.ink },
  footnote: { flexDirection: 'row', gap: 8, backgroundColor: colors.ground, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, marginTop: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: space.md },
  videoTile: { width: 96, height: 96, borderRadius: 16, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center', gap: 4 },
  videoText: { fontFamily: fontFamily.body700, fontSize: 12, color: colors.surface },
  point: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 10 },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 14,
    marginTop: 4,
    marginBottom: 14,
  },
  priceLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  price: { fontFamily: fontFamily.display700, fontSize: 26, color: colors.ink },
  replyHead: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: space.lg },
  replyTitle: { flex: 1, fontFamily: fontFamily.display700, fontSize: 22, lineHeight: 26, color: colors.ink },
  replyButtons: { flexDirection: 'row', gap: 8, marginBottom: space.lg },
  replyButton: { flex: 1, alignSelf: 'auto', paddingHorizontal: 6 },
  replyInfo: { backgroundColor: colors.purpleTint, borderRadius: 16, padding: 14, paddingBottom: 4, marginBottom: space.md },
  bold: { fontFamily: fontFamily.body700 },
  choices: { marginVertical: space.md },
  gap: { marginTop: 6, marginBottom: space.md },
  gotIt: { marginTop: space.md },
  moreRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56 },
  moreText: { fontFamily: fontFamily.body600, fontSize: 16, color: colors.ink },
  danger: { color: colors.danger },
});
