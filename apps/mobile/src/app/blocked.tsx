import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Button, IconButton } from '@/components';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/onboarding';
import { useToast } from '@/providers/ToastProvider';
import { colors, fontFamily, space } from '@/theme';

// "Blocked list" from frame 17. Unblocking doesn't reopen an old chat.

type Blocked = { id: string; first_name: string | null; blocked_at: string };

export default function BlockedList() {
  const router = useRouter();
  const toast = useToast();
  const [list, setList] = useState<Blocked[] | null>(null);

  const load = useCallback(() => {
    api.myBlocks().then(setList).catch((e) => toast(errorMessage(e)));
  }, [toast]);
  useFocusEffect(load);

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safe}>
      <View style={styles.header}>
        <IconButton icon="back" accessibilityLabel="Back" onPress={() => router.back()} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <AppText style={styles.title}>Blocked list</AppText>
        {list && list.length === 0 && <AppText color="textSecondary">{"You haven't blocked anyone."}</AppText>}
        {list?.map((b) => (
          <View key={b.id} style={styles.row}>
            <Text style={styles.name}>{b.first_name ?? 'Someone'}</Text>
            <Button
              label="Unblock"
              variant="tint"
              size={44}
              onPress={() =>
                api
                  .unblockUser(b.id)
                  .then(() => {
                    toast(`${b.first_name ?? 'They'} can find you again`);
                    load();
                  })
                  .catch((e) => toast(errorMessage(e)))
              }
            />
          </View>
        ))}
        <AppText variant="caption" color="textSecondary" style={styles.note}>
          {"Blocked people can't find you, and you won't see them. Unblocking doesn't reopen an old chat."}
        </AppText>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ground },
  header: { paddingHorizontal: space.screenX, paddingTop: space.sm },
  content: { paddingHorizontal: space.screenX, paddingTop: 12, paddingBottom: space.xxl, gap: 12 },
  title: { fontFamily: fontFamily.display700, fontSize: 30, lineHeight: 34 },
  row: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 20,
    paddingVertical: 10,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  name: { flex: 1, fontFamily: fontFamily.body700, fontSize: 16, color: colors.ink },
  note: { marginTop: 8 },
});
