import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components';
import type { Tables } from '@/lib/database.types';
import { CONTENT_TYPES, newObjectId, signedUrls, toBlurThumb, toJpeg, uploadFile } from '@/lib/media';
import type { Role } from '@/lib/onboarding';
import { supabase } from '@/lib/supabase';
import { colors } from '@/theme';

import type { Recording } from './VideoCapture';

export type MediaRow = Tables<'profile_media'>;

type MediaState = { rows: MediaRow[]; urls: Record<string, string> };

async function fetchMedia(uid: string): Promise<MediaState> {
  if (!supabase) return { rows: [], urls: {} };
  const { data, error } = await supabase
    .from('profile_media')
    .select('*')
    .eq('user_id', uid)
    .order('position')
    .order('created_at');
  if (error) console.warn('Profile media load failed:', error.message);
  const rows = data ?? [];
  const urls = await signedUrls('profile-media', rows.filter((r) => r.kind === 'photo').map((r) => r.storage_path));
  return { rows, urls };
}

/** The signed-in user's profile photos and profile video, with add and remove. */
export function useProfileMedia(uid: string | undefined) {
  const [{ rows, urls }, setMedia] = useState<MediaState>({ rows: [], urls: {} });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    fetchMedia(uid).then((media) => {
      if (cancelled) return;
      setMedia(media);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [uid]);

  const load = useCallback(async () => {
    if (uid) setMedia(await fetchMedia(uid));
  }, [uid]);

  const photos = rows.filter((r) => r.kind === 'photo');
  const video = rows.find((r) => r.kind === 'video') ?? null;

  const insert = async (kind: MediaRow['kind'], path: string, position: number, blurPath: string | null = null) => {
    if (!supabase || !uid) return;
    const { error } = await supabase
      .from('profile_media')
      .insert({ user_id: uid, kind, storage_path: path, position, blur_path: blurPath });
    if (error) throw error;
    await load();
  };

  const addPhoto = async (pickedUri: string) => {
    if (!uid) return;
    const id = newObjectId();
    const [jpeg, thumb] = await Promise.all([toJpeg(pickedUri, 1080, 0.82), toBlurThumb(pickedUri)]);
    const path = `${uid}/photo-${id}.jpg`;
    const blurPath = `${uid}/blur-${id}.jpg`;
    await uploadFile('profile-media', path, jpeg, CONTENT_TYPES.jpeg);
    await uploadFile('profile-blur', blurPath, thumb, CONTENT_TYPES.jpeg);
    await insert('photo', path, Math.min(9, photos.reduce((max, p) => Math.max(max, p.position + 1), 0)), blurPath);
  };

  const addVideo = async (recording: Recording) => {
    if (!uid) return;
    const path = `${uid}/profile-video-${newObjectId()}.mp4`;
    await uploadFile('profile-media', path, recording.uri, CONTENT_TYPES.mp4);
    await insert('video', path, 0);
  };

  const remove = async (row: MediaRow) => {
    if (!supabase) return;
    const { error } = await supabase.from('profile_media').delete().eq('id', row.id);
    if (error) throw error;
    const { error: storageError } = await supabase.storage.from('profile-media').remove([row.storage_path]);
    if (storageError) console.warn('Media file not removed:', storageError.message);
    if (row.blur_path) await supabase.storage.from('profile-blur').remove([row.blur_path]);
    await load();
  };

  return { photos, video, urls, loading, addPhoto, addVideo, remove };
}

/** Opens the gallery with a 4:5 crop. Returns the picked image, or null when cancelled. */
export async function pickPhoto(): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', allowsEditing: true, aspect: [4, 5], quality: 1 });
  return result.canceled ? null : (result.assets[0]?.uri ?? null);
}

type PhotoGridProps = {
  role: Role;
  slots: number;
  photos: MediaRow[];
  urls: Record<string, string>;
  /** Slot currently uploading, shown with a spinner. */
  busySlot: number | null;
  onAdd: () => void;
  onPressPhoto: (row: MediaRow) => void;
};

/** Photo slots from frames 04 (girl: 4, blurred with a lock) and 06 (boy: 5). */
export function PhotoGrid({ role, slots, photos, urls, busySlot, onAdd, onPressPhoto }: PhotoGridProps) {
  const girl = role === 'girl';
  const size = girl ? 80 : 72;
  return (
    <View style={[styles.grid, { gap: girl ? 8 : 6 }]}>
      {Array.from({ length: slots }, (_, i) => {
        const row = photos[i];
        if (busySlot === i) {
          return (
            <View key={i} style={[styles.slot, styles.empty, { height: size, borderRadius: girl ? 16 : 14 }]}>
              <ActivityIndicator color={colors.primary} />
            </View>
          );
        }
        if (row) {
          return (
            <Pressable
              key={row.id}
              accessibilityRole="button"
              accessibilityLabel={`Photo ${i + 1}. Remove`}
              onPress={() => onPressPhoto(row)}
              style={[styles.slot, { height: size, borderRadius: girl ? 16 : 14 }]}>
              <Image
                source={urls[row.storage_path] ? { uri: urls[row.storage_path] } : null}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
                blurRadius={girl ? 14 : 0}
                transition={150}
              />
              {girl && (
                <View style={styles.lock}>
                  <Icon name="lock" size={13} color={colors.surface} strokeWidth={2.2} />
                </View>
              )}
            </Pressable>
          );
        }
        return (
          <Pressable
            key={`add-${i}`}
            accessibilityRole="button"
            accessibilityLabel="Add photo"
            disabled={busySlot !== null}
            onPress={onAdd}
            style={[styles.slot, styles.empty, { height: size, borderRadius: girl ? 16 : 14 }]}>
            <Icon name="plus" size={girl ? 22 : 20} color={colors.primary} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row' },
  slot: { flex: 1, overflow: 'hidden', backgroundColor: colors.lockedTile },
  empty: {
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#B9AFC9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lock: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.ink,
    borderWidth: 1.5,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
