import { StyleSheet, View } from 'react-native';
import Svg, { Ellipse, Path, Rect } from 'react-native-svg';

// Flat illustrated portrait from the design's Portrait component (role cards).
// Drawn in a 100×100 box; shapes and palettes copied from the design HTML.

const palettes = [
  { bg: '#EFE8F7', skin: '#C68B63', hair: '#2B1D16', shirt: '#4B1F7A' },
  { bg: '#E6F2F0', skin: '#A9714E', hair: '#1E1430', shirt: '#0B6E64' },
  { bg: '#F8E6CC', skin: '#D9A47E', hair: '#3A2618', shirt: '#5C5470' },
  { bg: '#E3DEEA', skin: '#8C5A3C', hair: '#1E1430', shirt: '#F4A93B' },
  { bg: '#F3E7DA', skin: '#B97F59', hair: '#2B1D16', shirt: '#0B6E64' },
  { bg: '#EFE8F7', skin: '#9A6646', hair: '#2B1D16', shirt: '#F4A93B' },
] as const;

type PortraitProps = {
  /** Palette index, 0–5. */
  tone?: number;
  /** Long hair. */
  long?: boolean;
  size?: number;
  radius?: number;
};

export function Portrait({ tone = 0, long = false, size = 72, radius = 20 }: PortraitProps) {
  const p = palettes[tone % palettes.length];
  return (
    <View style={[styles.clip, { width: size, height: size, borderRadius: radius }]} importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Rect width={100} height={100} fill={p.bg} />
        {long && (
          <Path
            d="M48.16 19H51.84A21.16 28.52 0 0 1 73 47.52V67.36A10.12 13.64 0 0 1 62.88 81H37.12A10.12 13.64 0 0 1 27 67.36V47.52A21.16 28.52 0 0 1 48.16 19Z"
            fill={p.hair}
          />
        )}
        <Path d="M13 92A37 25 0 0 1 87 92V117H13Z" fill={p.shirt} />
        <Rect x={43.5} y={52} width={13} height={18} fill={p.skin} />
        <Ellipse cx={50} cy={42} rx={16} ry={19} fill={p.skin} />
        <Path
          d="M50 19.5A17 8.5 0 0 1 67 28V31.4A10.2 5.1 0 0 1 56.8 36.5H43.2A10.2 5.1 0 0 1 33 31.4V28A17 8.5 0 0 1 50 19.5Z"
          fill={p.hair}
        />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
});
