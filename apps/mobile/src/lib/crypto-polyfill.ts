import * as ExpoCrypto from 'expo-crypto';

// supabase-js builds the PKCE verifier with crypto.getRandomValues and the S256
// challenge with crypto.subtle.digest. React Native has neither, and without
// them supabase-js silently falls back to Math.random and the `plain` method.
// Fill only what is missing, from expo-crypto (bundled in Expo Go).
type MinimalCrypto = {
  getRandomValues?: typeof ExpoCrypto.getRandomValues;
  subtle?: { digest?: (algorithm: string, data: BufferSource) => Promise<ArrayBuffer> };
};

const g = globalThis as unknown as { crypto?: MinimalCrypto };
const target: MinimalCrypto = g.crypto ?? {};

if (typeof target.getRandomValues !== 'function') {
  target.getRandomValues = ExpoCrypto.getRandomValues;
}
if (typeof target.subtle?.digest !== 'function') {
  target.subtle = {
    ...target.subtle,
    digest: (algorithm, data) => ExpoCrypto.digest(algorithm as ExpoCrypto.CryptoDigestAlgorithm, data),
  };
}
if (!g.crypto) g.crypto = target;
