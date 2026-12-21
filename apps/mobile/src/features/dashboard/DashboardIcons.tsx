import Svg, { Circle, Path } from 'react-native-svg';

type IconProps = { color: string; size?: number };

const stroke = { fill: 'none', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export function StarIcon({ color, size = 20 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 3.5 14.8 9l6.2.9-4.5 4.4 1.1 6.2L12 17.8 6.4 20.5l1.1-6.2L3 9.9 9.2 9 12 3.5Z" stroke={color} {...stroke} />
    </Svg>
  );
}

export function PersonCheckIcon({ color, size = 20 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={10} cy={8} r={3.5} stroke={color} {...stroke} />
      <Path d="M4 20c0-3.3 2.7-6 6-6 1.4 0 2.6.4 3.6 1.2M15 18l2 2 4-4" stroke={color} {...stroke} />
    </Svg>
  );
}

export function ClockIcon({ color, size = 20 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={8.5} stroke={color} {...stroke} />
      <Path d="M12 7v5.2l3.2 1.8" stroke={color} {...stroke} />
    </Svg>
  );
}

export function TrophyIcon({ color, size = 20 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M8 4h8v5a4 4 0 0 1-8 0V4ZM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7" stroke={color} {...stroke} />
    </Svg>
  );
}

export function BallIcon({ color, size = 20 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={8.5} stroke={color} {...stroke} />
      <Path d="M8 8c2 2 8 2 8 8M16 8c-2 2-8 2-8 8" stroke={color} {...stroke} />
    </Svg>
  );
}

export function PaletteIcon({ color, size = 20 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 3c-1.5 2.5-4 4.5-4 7a4 4 0 0 0 8 0c0-2.5-2.5-4.5-4-7Z" stroke={color} {...stroke} />
    </Svg>
  );
}

export function MusicIcon({ color, size = 20 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z" stroke={color} {...stroke} />
    </Svg>
  );
}

export function MegaphoneIcon({ color, size = 20 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M4 10v4a1.5 1.5 0 0 0 1.5 1.5H7l5 4V4.5l-5 4H5.5A1.5 1.5 0 0 0 4 10ZM16 8.5a4.5 4.5 0 0 1 0 7" stroke={color} {...stroke} />
    </Svg>
  );
}
