import { useEffect, useState } from 'react';

import { signedUrl } from '@/lib/api';
import type { Bucket } from '@/lib/media';

/** Signed URL for a stored object, or null while loading / when not allowed. */
export function useSignedUrl(bucket: Bucket, path: string | null | undefined): string | null {
  const [state, setState] = useState<{ key: string; url: string | null } | null>(null);
  const key = path ? `${bucket}/${path}` : '';

  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    signedUrl(bucket, path).then((url) => {
      if (!cancelled) setState({ key: `${bucket}/${path}`, url });
    });
    return () => {
      cancelled = true;
    };
  }, [bucket, path]);

  return state && state.key === key ? state.url : null;
}
