import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fontFamily } from '@/theme';

// Toasts from the component sheet: "You got 30 welcome coins", "Declined · Undo".

type ToastOptions = { actionLabel?: string; onAction?: () => void; duration?: number };
type ToastState = { id: number; text: string } & ToastOptions;

const ToastContext = createContext<(text: string, options?: ToastOptions) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const insets = useSafeAreaInsets();
  const nextId = useRef(1);

  const show = useCallback((text: string, options?: ToastOptions) => {
    setToast({ id: nextId.current++, text, ...options });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast((t) => (t?.id === toast.id ? null : t)), toast.duration ?? 3000);
    return () => clearTimeout(id);
  }, [toast]);

  const value = useMemo(() => show, [show]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast && (
        <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom, 16) + 76 }]}>
          <View style={styles.toast} accessibilityLiveRegion="polite" accessibilityRole="alert">
            <Text style={styles.text}>{toast.text}</Text>
            {toast.actionLabel && (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  toast.onAction?.();
                  setToast(null);
                }}
                hitSlop={8}>
                <Text style={styles.action}>{toast.actionLabel}</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  toast: {
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: colors.ink,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    alignSelf: 'stretch',
  },
  text: { flex: 1, fontFamily: fontFamily.body600, fontSize: 15, color: colors.surface },
  action: { fontFamily: fontFamily.body700, fontSize: 15, color: colors.accent },
});
