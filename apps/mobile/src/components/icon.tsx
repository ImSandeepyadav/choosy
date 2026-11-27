import type { ReactNode } from 'react';
import type { ColorValue } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { colors } from '@/theme';

export const iconNames = [
  'back',
  'close',
  'lock',
  'play',
  'mic',
  'send',
  'check',
  'eye',
  'flag',
  'filter',
  'bolt',
  'user',
  'chat',
  'search',
  'chevron-right',
  'compass',
  'inbox',
  'info',
  'camera',
  'video',
  'shield',
  'refresh',
  'plus',
  'clock',
  'bell',
  'pause',
  'stop',
  'more',
  'ladder',
  'image',
  'eyeoff',
  'star',
  'block',
  'logout',
  'book',
  'edit',
  'right',
  'wifioff',
] as const;

export type IconName = (typeof iconNames)[number];

// 24×24 outline glyphs, drawn with the stroke colour. `play`, `pause` and `stop` are filled.
const glyphs: Record<IconName, (color: ColorValue) => ReactNode> = {
  back: () => <Path d="M15 18l-6-6 6-6" />,
  close: () => <Path d="M18 6L6 18M6 6l12 12" />,
  lock: () => (
    <>
      <Rect x={5} y={11} width={14} height={10} rx={2} />
      <Path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </>
  ),
  play: (color) => <Path d="M7 4.5v15l12-7.5z" fill={color} />,
  mic: () => (
    <>
      <Rect x={9} y={3} width={6} height={12} rx={3} />
      <Path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </>
  ),
  send: () => <Path d="M22 2L11 13M22 2l-7 20-4-9-9-4z" />,
  check: () => <Path d="M20 6L9 17l-5-5" />,
  eye: () => (
    <>
      <Path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <Circle cx={12} cy={12} r={3} />
    </>
  ),
  flag: () => <Path d="M5 22V4M5 4h13l-2.5 4L18 12H5" />,
  filter: () => <Path d="M4 6h16M7 12h10M10 18h4" />,
  bolt: () => <Path d="M13 2L4 14h7l-1 8 9-12h-7z" />,
  user: () => (
    <>
      <Circle cx={12} cy={8} r={4} />
      <Path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  chat: () => <Path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />,
  search: () => (
    <>
      <Circle cx={11} cy={11} r={7} />
      <Path d="M20 20l-3.5-3.5" />
    </>
  ),
  'chevron-right': () => <Path d="M9 18l6-6-6-6" />,
  compass: () => <Path d="M12 3a9 9 0 100 18 9 9 0 000-18zM15.5 8.5l-2 5-5 2 2-5z" />,
  inbox: () => <Path d="M4 13l3-8h10l3 8v6H4zM4 13h5l1 2h4l1-2h5" />,
  info: () => <Path d="M12 3a9 9 0 100 18 9 9 0 000-18zM12 11v5M12 8h.01" />,
  // From the design's Ic component.
  camera: () => <Path d="M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7z" />,
  video: () => <Path d="M3 7h12v10H3zM15 10.5l6-3.5v10l-6-3.5" />,
  shield: () => <Path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6zM8.5 12l2.5 2.5 4.5-5" />,
  refresh: () => <Path d="M20 11a8 8 0 10-2.3 5.7M20 5v6h-6" />,
  plus: () => <Path d="M12 5v14M5 12h14" />,
  clock: () => <Path d="M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l3 2" />,
  bell: () => <Path d="M6 16v-5a6 6 0 0112 0v5l2 2H4zM10 20.5a2 2 0 004 0" />,
  pause: (color) => <Path d="M7.5 5h3.2v14H7.5zM13.3 5h3.2v14h-3.2z" fill={color} stroke="none" />,
  stop: (color) => <Rect x={6} y={6} width={12} height={12} rx={2} fill={color} stroke="none" />,
  more: () => <Path d="M12 5h.01M12 12h.01M12 19h.01" strokeWidth={3} />,
  ladder: () => <Path d="M7 3v18M17 3v18M7 7.5h10M7 12h10M7 16.5h10" />,
  image: () => <Path d="M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01" />,
  eyeoff: () => (
    <Path d="M3 3l18 18M10.6 6.1c.5-.1 1-.1 1.4-.1 6 0 9.5 6 9.5 6a16 16 0 01-3 3.6M6.6 6.6C4 8.3 2.5 12 2.5 12s3.5 6.5 9.5 6.5c1.6 0 3-.4 4.3-1.1M9.9 9.9a3 3 0 004.2 4.2" />
  ),
  star: () => <Path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z" />,
  block: () => <Path d="M12 3a9 9 0 100 18 9 9 0 000-18zM5.6 5.6l12.8 12.8" />,
  logout: () => <Path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" />,
  book: () => <Path d="M12 7v13M3.5 5H10a2 2 0 012 2 2 2 0 012-2h6.5v13H14a2 2 0 00-2 2 2 2 0 00-2-2H3.5z" />,
  edit: () => <Path d="M4 20h4L19 9l-4-4L4 16z" />,
  right: () => <Path d="M9 5l7 7-7 7" />,
  wifioff: () => (
    <Path d="M3 3l18 18M8.5 16.4a5 5 0 017 0M5 12.6a10 10 0 015-2.7M14.6 10.1a10 10 0 014.4 2.5M2 8.8A15 15 0 016.3 6M10.5 5.1A15 15 0 0122 8.8M12 20h.01" />
  ),
};

type IconProps = {
  name: IconName;
  size?: number;
  color?: ColorValue;
  strokeWidth?: number;
  /** Set only when the icon carries meaning on its own. Otherwise it is hidden from screen readers. */
  accessibilityLabel?: string;
};

export function Icon({ name, size = 24, color = colors.ink, strokeWidth = 2, accessibilityLabel }: IconProps) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessible={!!accessibilityLabel}
      accessibilityLabel={accessibilityLabel}
      importantForAccessibility={accessibilityLabel ? 'yes' : 'no-hide-descendants'}>
      {glyphs[name](color)}
    </Svg>
  );
}
