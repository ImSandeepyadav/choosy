// Choosy design tokens. If design/html/ disagrees with a value here, the HTML wins
// and the override is logged in docs/design-notes.md.

export const colors = {
  primary: '#4B1F7A', // jamun purple: primary buttons, active, own bubbles
  primaryPressed: '#2E1150',
  accent: '#F4A93B', // genda marigold: badges, Boost, coins (text on it = ink)
  accentSoft: '#FCE6C2',
  ink: '#1E1430',
  textSecondary: '#5C5470',
  ground: '#F3F1F6', // screen background
  surface: '#FFFFFF',
  line: '#E3DEEA',
  lineStrong: '#CFC6DB',
  positive: '#0B6E64', // verified, tags
  positiveTint: '#E6F2F0',
  danger: '#B42318',
  purpleTint: '#EFE8F7',
  lockedTile: '#EDE8F3',
  overlay: 'rgba(30, 20, 48, 0.6)', // bottom-sheet backdrop
  mediaDark: '#120C1E',
} as const;

export const radius = { sm: 10, md: 14, lg: 16, xl: 20, xxl: 24, sheet: 28, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32, screenX: 20 } as const;
export const minTouch = 44;

export type ColorName = keyof typeof colors;
