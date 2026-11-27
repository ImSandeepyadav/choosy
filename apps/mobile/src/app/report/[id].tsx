import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { AppText, Button, Icon, IconButton, Screen } from '@/components';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/onboarding';
import { colors, fontFamily, space } from '@/theme';

// Design: "27 Report" / "34d Report · boy", then "S10" / "S11 Report submitted".
// With kind=profile, `id` is a boy's user id (frame 12's Report flag, before any chat);
// otherwise it is a friendship id.

const REASONS = [
  { key: 'contact', label: 'Asking for a number or Insta ID' },
  { key: 'abuse', label: 'Inappropriate or abusive talk' },
  { key: 'fake', label: 'Fake profile' },
  { key: 'money', label: 'Asking for money, coins or gifts' },
  { key: 'other', label: 'Something else' },
] as const;
type Reason = (typeof REASONS)[number]['key'];

export default function ReportScreen() {
  const { id, name, kind } = useLocalSearchParams<{ id: string; name: string; kind?: 'profile' }>();
  const profile = kind === 'profile';
  const router = useRouter();
  const [reason, setReason] = useState<Reason>('contact');
  const [block, setBlock] = useState(true);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      if (profile) await api.reportProfile(id, reason, details, block);
      else await api.report(id, reason, details, block);
      setDone(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const backToChats = () => {
    router.dismissAll();
  };

  if (done) {
    return (
      <Screen>
        <View style={styles.doneBody}>
          <View style={styles.doneIcon}>
            <Icon name="shield" size={46} color={colors.positive} strokeWidth={1.8} />
          </View>
          <AppText style={styles.doneTitle}>Report received</AppText>
          <AppText style={styles.doneText}>
            {profile
              ? "Their profile is hidden until review. We'll look into it within 24 hours."
              : "This chat is frozen and their profile is hidden until review. We'll look into it within 24 hours."}
          </AppText>
          {block && (
            <View style={styles.blockedPill}>
              <Icon name="block" size={16} color={colors.primary} />
              <Text style={styles.blockedText}>Blocked</Text>
            </View>
          )}
        </View>
        <View style={styles.footer}>
          <Button label={profile ? 'Back to Discover' : 'Back to chats'} onPress={backToChats} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen scroll contentStyle={styles.content}>
      <View style={styles.header}>
        <IconButton icon="back" accessibilityLabel="Back" onPress={() => router.back()} />
        <Text style={styles.headerTitle}>Report {name}</Text>
      </View>
      <View style={styles.body}>
        <AppText style={styles.title}>What happened?</AppText>
        <View accessibilityRole="radiogroup" accessibilityLabel="Reason for report" style={styles.options}>
          {REASONS.map((r) => {
            const on = reason === r.key;
            return (
              <Pressable
                key={r.key}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => setReason(r.key)}
                style={[styles.option, on && styles.optionOn]}>
                <View style={[styles.dot, on && styles.dotOn]} />
                <Text style={styles.optionText}>{r.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: block }} onPress={() => setBlock((b) => !b)} style={styles.check}>
          <View style={[styles.box, block && styles.boxOn]}>{block && <Icon name="check" size={16} color={colors.surface} strokeWidth={3} />}</View>
          <Text style={styles.checkText}>Also block</Text>
        </Pressable>
        <View style={styles.detailsWrap}>
          <AppText variant="label" color="textSecondary">
            Anything else to add? (optional)
          </AppText>
          <TextInput
            accessibilityLabel="Anything else to add? (optional)"
            value={details}
            onChangeText={setDetails}
            placeholder="What happened, in your words"
            placeholderTextColor="#A39BB3"
            multiline
            maxLength={500}
            style={styles.details}
          />
        </View>
        <AppText variant="caption" color="textSecondary">
          {profile
            ? `After you report, ${name}'s profile is hidden until review. They won't know who reported them.`
            : `After you report, the chat freezes and ${name}'s profile is hidden until review. They won't know who reported them.`}
        </AppText>
        {error && <AppText color="danger">{error}</AppText>}
      </View>
      <View style={styles.footer}>
        <Button label={busy ? 'Sending…' : 'Send report'} variant="danger" disabled={busy} onPress={send} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: space.sm },
  headerTitle: { fontFamily: fontFamily.body700, fontSize: 16, color: colors.ink },
  body: { flex: 1, paddingTop: 18, gap: 12 },
  title: { fontFamily: fontFamily.display700, fontSize: 26, lineHeight: 29 },
  options: { gap: 6 },
  option: {
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  optionOn: { borderColor: colors.primary, backgroundColor: colors.purpleTint },
  dot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#8E86A0', backgroundColor: colors.surface },
  dotOn: { borderColor: colors.primary, borderWidth: 7 },
  optionText: { flex: 1, fontFamily: fontFamily.body500, fontSize: 15, color: colors.ink },
  check: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: '#8E86A0', alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkText: { fontFamily: fontFamily.body600, fontSize: 15, color: colors.ink },
  detailsWrap: { gap: 6 },
  details: {
    height: 88,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    paddingTop: 12,
    fontFamily: fontFamily.body400,
    fontSize: 15,
    color: colors.ink,
    textAlignVertical: 'top',
  },
  footer: { paddingTop: 12, paddingBottom: space.sm },
  doneBody: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, paddingHorizontal: 8 },
  doneIcon: { width: 96, height: 96, borderRadius: 48, backgroundColor: colors.positiveTint, alignItems: 'center', justifyContent: 'center' },
  doneTitle: { fontFamily: fontFamily.display700, fontSize: 32, lineHeight: 36, textAlign: 'center' },
  doneText: { fontSize: 16, lineHeight: 24, color: colors.textSecondary, textAlign: 'center' },
  blockedPill: { height: 36, paddingHorizontal: 16, borderRadius: 18, backgroundColor: colors.purpleTint, flexDirection: 'row', alignItems: 'center', gap: 6 },
  blockedText: { fontFamily: fontFamily.body700, fontSize: 14, color: colors.primary },
});
