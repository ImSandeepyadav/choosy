import {
  BricolageGrotesque_600SemiBold,
  BricolageGrotesque_700Bold,
  BricolageGrotesque_800ExtraBold,
} from '@expo-google-fonts/bricolage-grotesque';
import {
  Figtree_400Regular,
  Figtree_500Medium,
  Figtree_600SemiBold,
  Figtree_700Bold,
} from '@expo-google-fonts/figtree';

// Each weight is its own family. On Android, custom fonts ignore fontWeight,
// so always pick the weight through fontFamily.
export const fontFamily = {
  display600: 'BricolageGrotesque_600SemiBold',
  display700: 'BricolageGrotesque_700Bold',
  display800: 'BricolageGrotesque_800ExtraBold',
  body400: 'Figtree_400Regular',
  body500: 'Figtree_500Medium',
  body600: 'Figtree_600SemiBold',
  body700: 'Figtree_700Bold',
} as const;

export const fontAssets = {
  [fontFamily.display600]: BricolageGrotesque_600SemiBold,
  [fontFamily.display700]: BricolageGrotesque_700Bold,
  [fontFamily.display800]: BricolageGrotesque_800ExtraBold,
  [fontFamily.body400]: Figtree_400Regular,
  [fontFamily.body500]: Figtree_500Medium,
  [fontFamily.body600]: Figtree_600SemiBold,
  [fontFamily.body700]: Figtree_700Bold,
};
