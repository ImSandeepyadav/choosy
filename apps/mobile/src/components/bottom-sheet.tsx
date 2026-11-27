import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, space } from '@/theme';

import { AppText } from './app-text';
import { Icon } from './icon';

type BottomSheetProps = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  /** Round close button next to the title (frame 11 Filters). */
  closeButton?: boolean;
  /** Scroll the content when it's taller than most of the screen. */
  scroll?: boolean;
  children?: ReactNode;
};

export function BottomSheet({ visible, onClose, title, closeButton = false, scroll = false, children }: BottomSheetProps) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
        />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, space.xxl) }]}>
          <View style={styles.handle} />
          {title ? (
            <View style={styles.titleRow}>
              <AppText variant="sheetTitle" style={styles.title}>
                {title}
              </AppText>
              {closeButton && (
                <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.close}>
                  <Icon name="close" size={20} />
                </Pressable>
              )}
            </View>
          ) : null}
          {scroll ? (
            <ScrollView style={{ maxHeight: height * 0.72 }} keyboardShouldPersistTaps="handled">
              {children}
            </ScrollView>
          ) : (
            children
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingHorizontal: space.screenX,
    paddingTop: space.md,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.line,
    marginBottom: space.lg,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  title: { flex: 1, marginBottom: space.md },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.ground,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.md,
  },
});
