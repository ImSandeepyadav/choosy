import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { usePreventScreenCapture } from 'expo-screen-capture';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Icon, IconButton } from '@/components';
import { api, signedUrl, type ChatState, type PartnerMedia } from '@/lib/api';
import { colors, fontFamily, space } from '@/theme';
import { VideoPreviewStage } from '@/screens/onboarding/VideoCapture';

// Design: "23 Media viewer". Screenshots and screen recording are blocked while it is open.

type Slide = { kind: 'photo' | 'video'; url: string | null };

export default function MediaViewer() {
  usePreventScreenCapture();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [state, setState] = useState<ChatState | null>(null);
  const [slides, setSlides] = useState<Slide[] | null>(null);
  const [page, setPage] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [s, media] = await Promise.all([api.chatState(id), api.partnerMedia(id).catch(() => null as PartnerMedia | null)]);
      if (cancelled) return;
      setState(s);
      const photos = await Promise.all((media?.photos ?? []).map((p) => signedUrl('profile-media', p.path)));
      const video = media?.video ? await signedUrl('profile-media', media.video.path) : null;
      if (cancelled) return;
      // Storage RLS returns no URL for anything this viewer may not open.
      const list: Slide[] = photos.filter(Boolean).map((url) => ({ kind: 'photo', url }));
      if (video) list.push({ kind: 'video', url: video });
      setSlides(list);
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const name = state?.partner.first_name ?? '';
  const total = slides?.length ?? 0;
  const stageHeight = Math.round(width * 1.25);

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safe}>
      <View style={styles.header}>
        <IconButton icon="back" accessibilityLabel="Back" tone="white" onPress={() => router.back()} />
        <Text style={styles.title}>
          {name}
          {total > 0 ? ` · ${page + 1} / ${total}` : ''}
        </Text>
      </View>
      <View style={styles.body}>
        {!slides && <ActivityIndicator color={colors.accent} />}
        {slides && total === 0 && (
          <AppText style={styles.empty}>Nothing to show yet. Photos open after an unlock or at Level 3.</AppText>
        )}
        {slides && total > 0 && (
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}>
            {slides.map((s, i) => (
              <View key={i} style={{ width, height: stageHeight, alignItems: 'center', justifyContent: 'center' }}>
                {s.kind === 'photo' && s.url ? (
                  <Image source={{ uri: s.url }} style={{ width, height: stageHeight }} contentFit="contain" />
                ) : s.url && page === i ? (
                  <View style={{ width: width - 32 }}>
                    <VideoPreviewStage uri={s.url} height={stageHeight - 40} />
                  </View>
                ) : (
                  <Icon name="play" size={40} color={colors.surface} />
                )}
              </View>
            ))}
          </ScrollView>
        )}
      </View>
      <View style={styles.footer}>
        <View style={styles.note}>
          <Icon name="eyeoff" size={16} color={colors.purpleTint} />
          <Text style={styles.noteText}>Screenshots and recording are blocked</Text>
        </View>
        {state && state.level < 3 && (
          <View style={styles.note}>
            <Icon name="eye" size={16} color={colors.purpleTint} />
            <Text style={styles.noteText}>{name} has been told you viewed them</Text>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.mediaDark },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 4 },
  title: { fontFamily: fontFamily.body700, fontSize: 16, color: colors.surface },
  body: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  empty: { color: colors.purpleTint, textAlign: 'center', paddingHorizontal: space.xxl },
  footer: { paddingHorizontal: space.screenX, paddingBottom: space.md, gap: 8 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  noteText: { fontFamily: fontFamily.body500, fontSize: 13, color: colors.purpleTint },
});
