import { useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { colors, fontFamily, radius, space } from '@/theme';

import { AppText } from './app-text';

// Lighter than textSecondary so an example never reads as a filled-in value.
const PLACEHOLDER = '#A39BB3';

type TextFieldProps = Omit<TextInputProps, 'style'> & {
  label: string;
};

export function TextField({ label, onFocus, onBlur, ...rest }: TextFieldProps) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.wrap}>
      <AppText variant="label" color="textSecondary" importantForAccessibility="no">
        {label}
      </AppText>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={PLACEHOLDER}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[styles.input, focused && styles.inputFocused]}
        {...rest}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm - 2 },
  input: {
    // No lineHeight: it clips TextInput text on Android.
    // Frames 04 and 06: 52 tall, 16px medium.
    fontFamily: fontFamily.body500,
    fontSize: 16,
    height: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    color: colors.ink,
    minWidth: 0,
  },
  inputFocused: { borderColor: colors.primary },
});
