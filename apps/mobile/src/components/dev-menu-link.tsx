import { Link } from 'expo-router';
import { StyleSheet } from 'react-native';

import { space, type ColorName } from '@/theme';

import { AppText } from './app-text';

/** Dev builds only: small link to the dev menu. */
export function DevMenuLink({ color = 'textSecondary' }: { color?: ColorName }) {
  return (
    <Link href="/dev" style={styles.devLink}>
      <AppText variant="small" color={color}>
        Dev menu
      </AppText>
    </Link>
  );
}

const styles = StyleSheet.create({
  devLink: { alignSelf: 'center', paddingVertical: space.md },
});
