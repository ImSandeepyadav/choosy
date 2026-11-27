import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, minTouch, radius, space, typography } from '@/theme';

import { Icon, type IconName } from './icon';

export type ButtonVariant = 'primary' | 'secondary' | 'tint' | 'text' | 'danger';
/** 52 is full width; 48 and 44 size to their content. */
export type ButtonSize = 52 | 48 | 44;

type ButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  /** Leading 20px icon (frames 03 and 05: "Take selfie"). */
  icon?: IconName;
  /** Overrides the label colour, for buttons on dark or marigold backgrounds. */
  textColor?: string;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 52,
  disabled = false,
  icon,
  textColor: labelColor,
  accessibilityLabel,
  style,
}: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        { height: size },
        size === 52 ? styles.fullWidth : styles.hug,
        containerStyle(variant, pressed),
        disabled && styles.disabled,
        style,
      ]}>
      {({ pressed }) => (
        <View style={styles.inner}>
          {icon && <Icon name={icon} size={20} color={labelColor ?? textColor(variant, pressed)} />}
          <Text style={[typography.button, { color: labelColor ?? textColor(variant, pressed) }]} numberOfLines={1}>
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

function containerStyle(variant: ButtonVariant, pressed: boolean): ViewStyle {
  switch (variant) {
    case 'primary':
      return { backgroundColor: pressed ? colors.primaryPressed : colors.primary };
    case 'secondary':
      return {
        backgroundColor: colors.surface,
        borderWidth: 1.5,
        borderColor: pressed ? colors.primaryPressed : colors.primary,
      };
    case 'tint':
      // Purple-tint fill with purple text ("Send a question", "See chats", "Clear").
      return { backgroundColor: pressed ? colors.lineStrong : colors.purpleTint };
    case 'text':
      return { backgroundColor: 'transparent' };
    case 'danger':
      return { backgroundColor: colors.danger, opacity: pressed ? 0.85 : 1 };
  }
}

function textColor(variant: ButtonVariant, pressed: boolean): string {
  if (variant === 'primary' || variant === 'danger') return colors.surface;
  return pressed ? colors.primaryPressed : colors.primary;
}

const styles = StyleSheet.create({
  base: {
    minHeight: minTouch,
    minWidth: minTouch,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.xl,
  },
  inner: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  fullWidth: { alignSelf: 'stretch' },
  hug: { alignSelf: 'flex-start' },
  disabled: { opacity: 0.4 },
});
