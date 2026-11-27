import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AppText, BottomSheet, Button, Chip, Icon, IconButton, Screen, StepHeader, TextField, Toggle } from '@/components';
import {
  CITIES,
  dobProblem,
  errorMessage,
  formatDob,
  GOOD_FOR,
  LANGUAGES,
  LOOKING_FOR,
  maskDob,
  parseDob,
  PHOTO_LIMITS,
  stepHref,
  stepsFor,
  VIDEO_INTRO_MAX_SECONDS,
  type Role,
} from '@/lib/onboarding';
import { api } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/AuthProvider';
import { useToast } from '@/providers/ToastProvider';
import { colors, fontFamily, space } from '@/theme';

import { PhotoGrid, pickPhoto, useProfileMedia, type MediaRow } from './PhotoGrid';
import { VideoPreviewStage, VideoRecorderStage, type Recording } from './VideoCapture';

// Design: "04 Girl setup · 2/2" and "06 Boy setup · 2/4".

/** `edit`: opened from My profile; saving goes back instead of on to the next step. */
export function ProfileSetupScreen({ role, mode = 'onboarding' }: { role: Role; mode?: 'onboarding' | 'edit' }) {
  const router = useRouter();
  const toast = useToast();
  const editing = mode === 'edit';
  const { session, profile, refreshProfile } = useAuth();
  const girl = role === 'girl';
  const limits = PHOTO_LIMITS[role];
  const tagOptions = girl ? LOOKING_FOR : GOOD_FOR;
  const media = useProfileMedia(session?.user.id);

  const [name, setName] = useState(profile?.first_name ?? '');
  const [dob, setDob] = useState(formatDob(profile?.birth_date ?? null));
  const [area, setArea] = useState(profile?.area ?? '');
  const [city, setCity] = useState<string | null>(profile?.city ?? null);
  const [tags, setTags] = useState<string[]>((girl ? profile?.looking_for : profile?.good_for) ?? []);
  const [paidUnlock, setPaidUnlock] = useState(profile?.allow_paid_unlock ?? true);
  const [languages, setLanguages] = useState<string[]>(profile?.languages ?? []);
  const [inviteCode, setInviteCode] = useState('');
  const [busySlot, setBusySlot] = useState<number | null>(null);
  const [removing, setRemoving] = useState<MediaRow | null>(null);
  const [videoSheet, setVideoSheet] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleTag = (key: string) => setTags((t) => (t.includes(key) ? t.filter((k) => k !== key) : [...t, key]));

  const addPhoto = async () => {
    setError(null);
    const uri = await pickPhoto();
    if (!uri) return;
    setBusySlot(media.photos.length);
    try {
      await media.addPhoto(uri);
    } catch (e) {
      console.warn('Photo upload failed:', e);
      setError(errorMessage(e));
    } finally {
      setBusySlot(null);
    }
  };

  const removeMedia = async () => {
    if (!removing) return;
    const row = removing;
    setRemoving(null);
    try {
      await media.remove(row);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const problem = (): string | null => {
    if (!name.trim()) return 'Enter your first name.';
    const dobError = dobProblem(dob);
    if (dobError) return dobError;
    if (area.trim().length < 2) return 'Enter your area, like "Hauz Khas".';
    if (!city) return 'Pick your city.';
    if (tags.length === 0) return girl ? 'Pick what you are looking for.' : 'Pick what you are a good friend for.';
    if (languages.length === 0) return 'Pick the languages you speak.';
    if (inviteCode.trim() && inviteCode.trim().length !== 6) return 'Invite codes have 6 letters and numbers.';
    if (media.photos.length < limits.min) return girl ? 'Add at least one photo.' : `Add at least ${limits.min} photos.`;
    return null;
  };

  const submit = async () => {
    const p = problem();
    setError(p);
    if (p || !supabase || !city) return;
    setSaving(true);
    if (inviteCode.trim()) {
      try {
        await api.redeemInvite(inviteCode.trim());
      } catch (e) {
        setSaving(false);
        setError(errorMessage(e));
        return;
      }
    }
    const { error: rpcError } = await supabase.rpc('save_profile', {
      p_first_name: name.trim(),
      p_birth_date: parseDob(dob)!,
      p_area: area.trim(),
      p_city: city,
      p_tags: tags,
      p_allow_paid_unlock: paidUnlock,
      p_languages: languages,
    });
    if (rpcError) {
      setSaving(false);
      setError(errorMessage(rpcError));
      return;
    }
    await refreshProfile();
    setSaving(false);
    if (editing) {
      toast('Profile saved');
      router.back();
      return;
    }
    // Girls are done: the routing guard moves on. Boys continue to the voice intro.
    if (!girl) router.push(stepHref('boy', 'voice'));
  };

  const back = () => (router.canGoBack() ? router.back() : router.replace(stepHref(role, 'verify')));

  return (
    <Screen scroll contentStyle={styles.content}>
      {editing ? (
        <View style={styles.editHeader}>
          <IconButton icon="back" accessibilityLabel="Back" onPress={() => router.back()} />
        </View>
      ) : (
        <StepHeader step={2} total={stepsFor(role).length} onBack={back} />
      )}
      <View style={styles.body}>
        <AppText style={styles.title}>{editing ? 'Edit profile' : girl ? 'Create your profile' : 'Create profile'}</AppText>

        <View style={styles.twoCol}>
          <View style={styles.col}>
            <TextField
              label={girl ? 'First name' : 'Name'}
              value={name}
              onChangeText={setName}
              autoCapitalize="words"
              autoComplete="given-name"
              maxLength={30}
            />
          </View>
          <View style={styles.col}>
            <TextField
              label="Date of birth"
              value={dob}
              onChangeText={(t) => setDob(maskDob(t))}
              placeholder="DD/MM/YYYY"
              keyboardType="number-pad"
              maxLength={10}
            />
          </View>
        </View>

        <TextField label="Area" value={area} onChangeText={setArea} placeholder={girl ? 'Hauz Khas' : 'Sector 29'} maxLength={60} />

        <View style={styles.group}>
          <AppText variant="label" color="textSecondary">
            City
          </AppText>
          <View style={styles.chips}>
            {CITIES.map((c) => (
              <Chip key={c} label={c} selected={city === c} onPress={() => setCity(c)} />
            ))}
          </View>
        </View>

        <View style={styles.group}>
          <Text style={styles.groupTitle}>{girl ? 'Looking for' : 'What are you a good friend for?'}</Text>
          <View style={styles.chips}>
            {tagOptions.map((t) => (
              <Chip key={t.key} label={t.label} selected={tags.includes(t.key)} onPress={() => toggleTag(t.key)} />
            ))}
          </View>
        </View>

        <View style={styles.group}>
          <Text style={styles.groupTitle}>Languages you speak</Text>
          <View style={styles.chips}>
            {LANGUAGES.map((l) => (
              <Chip
                key={l.key}
                label={l.label}
                selected={languages.includes(l.key)}
                onPress={() => setLanguages((ls) => (ls.includes(l.key) ? ls.filter((k) => k !== l.key) : [...ls, l.key]))}
              />
            ))}
          </View>
        </View>

        <View style={styles.group}>
          <View style={styles.groupHeader}>
            <Text style={styles.groupTitle}>Photos</Text>
            <AppText variant="caption" color="textSecondary">
              {girl ? 'Stay blurred for everyone' : `${media.photos.length} / ${limits.max} · at least ${limits.min}`}
            </AppText>
          </View>
          <PhotoGrid
            role={role}
            slots={limits.max}
            photos={media.photos}
            urls={media.urls}
            busySlot={busySlot}
            onAdd={addPhoto}
            onPressPhoto={setRemoving}
          />
        </View>

        {girl ? (
          <View style={styles.rowCard}>
            <Icon name="video" size={22} color={colors.primary} />
            <View style={styles.rowText}>
              <AppText variant="bodyStrong">Profile video</AppText>
              <AppText variant="caption" color="textSecondary">
                {media.video ? 'Added · stays blurred' : 'Optional · also stays blurred'}
              </AppText>
            </View>
            <Button
              label={media.video ? 'Remove' : 'Add'}
              variant="text"
              size={44}
              style={styles.addButton}
              onPress={() => (media.video ? setRemoving(media.video) : setVideoSheet(true))}
            />
          </View>
        ) : (
          <View style={[styles.rowCard, styles.toggleCard]}>
            <View style={styles.rowText}>
              <AppText variant="bodyStrong">A girl can pay to see my photos and video</AppText>
              <AppText variant="caption" color="textSecondary">
                Only after a chat has started. Payment goes to the platform.
              </AppText>
            </View>
            <Toggle value={paidUnlock} onChange={setPaidUnlock} accessibilityLabel="A girl can pay to see my photos and video" />
          </View>
        )}

        {!editing && profile?.invited_by == null && (
          <TextField
            label="Invite code (optional)"
            value={inviteCode}
            onChangeText={(t) => setInviteCode(t.toUpperCase())}
            autoCapitalize="characters"
            maxLength={6}
            placeholder="ABC123"
          />
        )}

        {error && (
          <AppText variant="bodyStrong" color="danger" accessibilityLiveRegion="polite">
            {error}
          </AppText>
        )}
      </View>

      <View style={styles.footer}>
        <Button
          label={saving ? 'Saving…' : editing ? 'Save' : girl ? 'Create profile' : 'Next'}
          disabled={saving || busySlot !== null || media.loading}
          onPress={submit}
        />
      </View>

      <BottomSheet visible={removing !== null} onClose={() => setRemoving(null)} title={removing?.kind === 'video' ? 'Remove video?' : 'Remove photo?'}>
        <View style={styles.sheetButtons}>
          <Button label="Remove" variant="danger" onPress={removeMedia} />
          <Button label="Keep it" variant="text" size={48} onPress={() => setRemoving(null)} style={styles.center} />
        </View>
      </BottomSheet>

      {girl && (
        <ProfileVideoSheet
          visible={videoSheet}
          onClose={() => setVideoSheet(false)}
          onSave={async (rec) => {
            await media.addVideo(rec);
            setVideoSheet(false);
          }}
        />
      )}
    </Screen>
  );
}

function ProfileVideoSheet({ visible, onClose, onSave }: { visible: boolean; onClose: () => void; onSave: (r: Recording) => Promise<void> }) {
  const [recording, setRecording] = useState<Recording | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    if (saving) return;
    setRecording(null);
    setError(null);
    onClose();
  };

  const save = async () => {
    if (!recording) return;
    setSaving(true);
    try {
      await onSave(recording);
      setRecording(null);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet visible={visible} onClose={close} title="Profile video">
      <AppText color="textSecondary" style={styles.sheetNote}>
        {VIDEO_INTRO_MAX_SECONDS} seconds, recorded in the app. It stays blurred until you say yes.
      </AppText>
      {visible &&
        (recording ? (
          <VideoPreviewStage uri={recording.uri} height={320} />
        ) : (
          <VideoRecorderStage height={320} maxSeconds={VIDEO_INTRO_MAX_SECONDS} onRecorded={setRecording} onError={setError} />
        ))}
      {error && (
        <AppText variant="bodyStrong" color="danger" style={styles.sheetError}>
          {error}
        </AppText>
      )}
      <View style={styles.sheetButtons}>
        <Button label={saving ? 'Saving…' : 'Save video'} disabled={!recording || saving} onPress={save} />
        <Button
          label={recording ? 'Record again' : 'Cancel'}
          variant="text"
          size={48}
          disabled={saving}
          onPress={() => (recording ? setRecording(null) : close())}
          style={styles.center}
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1 },
  editHeader: { paddingTop: space.sm },
  body: { flex: 1, paddingTop: 18, gap: space.md },
  title: { fontFamily: fontFamily.display700, fontSize: 30, lineHeight: 32 },
  twoCol: { flexDirection: 'row', gap: 10 },
  col: { flex: 1, minWidth: 0 },
  group: { gap: 10 },
  groupHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  groupTitle: { fontFamily: fontFamily.body700, fontSize: 15, lineHeight: 20, color: colors.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  rowCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 20,
    paddingVertical: 12,
    paddingLeft: 16,
    paddingRight: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  toggleCard: { paddingVertical: 14, paddingRight: 16, gap: 14 },
  rowText: { flex: 1, gap: 2 },
  addButton: { backgroundColor: colors.purpleTint, paddingHorizontal: 14 },
  footer: { paddingTop: space.md, paddingBottom: space.sm },
  center: { alignSelf: 'center' },
  sheetButtons: { gap: space.xs, marginTop: space.lg },
  sheetNote: { marginBottom: space.md },
  sheetError: { marginTop: space.sm },
});
