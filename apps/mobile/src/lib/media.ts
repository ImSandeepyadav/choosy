import * as Crypto from 'expo-crypto';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { supabase } from './supabase';

// Upload helpers for the private media buckets (D-013). Every object lives under
// <user id>/..., which the storage policies require.

export type Bucket = 'verification' | 'profile-media' | 'voice-intros' | 'profile-blur' | 'voice-replies' | 'chat-voice';

export const CONTENT_TYPES = {
  jpeg: 'image/jpeg',
  mp4: 'video/mp4',
  m4a: 'audio/mp4',
} as const;

/** Reads a local file and uploads it. Overwrites an existing object at the same path. */
export async function uploadFile(bucket: Bucket, path: string, uri: string, contentType: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured');
  const bytes = await new File(uri).bytes();
  const { error } = await supabase.storage.from(bucket).upload(path, bytes, { contentType, upsert: true });
  if (error) throw error;
}

/** Resizes a photo to at most `maxWidth` wide and re-encodes it as JPEG. */
export async function toJpeg(uri: string, maxWidth = 1080, compress = 0.8): Promise<string> {
  const context = ImageManipulator.manipulate(uri);
  context.resize({ width: maxWidth, height: null });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress, format: SaveFormat.JPEG });
  return saved.uri;
}

/**
 * Tiny, heavily compressed copy of a photo for the blurred previews other people see (D-013).
 * 32 px wide is enough for a soft blur and too little to recognise anyone.
 */
export async function toBlurThumb(uri: string): Promise<string> {
  return toJpeg(uri, 32, 0.5);
}

/** Short random id for object names. */
export function newObjectId(): string {
  return Crypto.randomUUID();
}

/** Signed URLs for the owner's own objects, keyed by path. Missing paths are left out. */
export async function signedUrls(bucket: Bucket, paths: string[], expiresIn = 3600): Promise<Record<string, string>> {
  if (!supabase || paths.length === 0) return {};
  const { data, error } = await supabase.storage.from(bucket).createSignedUrls(paths, expiresIn);
  if (error || !data) return {};
  const out: Record<string, string> = {};
  for (const item of data) {
    if (item.path && item.signedUrl) out[item.path] = item.signedUrl;
  }
  return out;
}

const ALL_BUCKETS: Bucket[] = ['verification', 'profile-media', 'voice-intros', 'profile-blur', 'voice-replies', 'chat-voice'];

/** Every file path under a folder, one level of subfolders deep (chat-voice is <uid>/<chat>/<file>). */
async function listFiles(bucket: Bucket, folder: string): Promise<string[]> {
  if (!supabase) return [];
  const { data } = await supabase.storage.from(bucket).list(folder, { limit: 1000 });
  const out: string[] = [];
  for (const item of data ?? []) {
    const path = `${folder}/${item.name}`;
    // Folders have no id.
    if (item.id) out.push(path);
    else out.push(...(await listFiles(bucket, path)));
  }
  return out;
}

/** Removes all of a user's own files from every Choosy bucket (account deletion). */
export async function deleteAllMyFiles(uid: string): Promise<void> {
  if (!supabase) return;
  for (const bucket of ALL_BUCKETS) {
    const paths = await listFiles(bucket, uid);
    for (let i = 0; i < paths.length; i += 100) {
      const { error } = await supabase.storage.from(bucket).remove(paths.slice(i, i + 100));
      if (error) throw error;
    }
  }
}
