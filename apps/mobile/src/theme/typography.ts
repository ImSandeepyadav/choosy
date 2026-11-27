import type { TextStyle } from 'react-native';

import { fontFamily } from './fonts';

type TypeStyle = Required<Pick<TextStyle, 'fontFamily' | 'fontSize' | 'lineHeight'>>;

export const typography = {
  // Bricolage Grotesque
  display: { fontFamily: fontFamily.display700, fontSize: 34, lineHeight: 40 },
  title: { fontFamily: fontFamily.display700, fontSize: 30, lineHeight: 36 },
  sheetTitle: { fontFamily: fontFamily.display700, fontSize: 26, lineHeight: 32 },
  headline: { fontFamily: fontFamily.display600, fontSize: 22, lineHeight: 28 },
  // Figtree
  body: { fontFamily: fontFamily.body400, fontSize: 15, lineHeight: 22 },
  bodyStrong: { fontFamily: fontFamily.body600, fontSize: 15, lineHeight: 22 },
  label: { fontFamily: fontFamily.body600, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fontFamily.body400, fontSize: 13, lineHeight: 18 },
  small: { fontFamily: fontFamily.body600, fontSize: 12, lineHeight: 16 },
  button: { fontFamily: fontFamily.body600, fontSize: 16, lineHeight: 20 },
} as const satisfies Record<string, TypeStyle>;

export type TypographyVariant = keyof typeof typography;
