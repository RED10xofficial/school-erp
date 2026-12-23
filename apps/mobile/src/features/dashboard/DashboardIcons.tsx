import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

type IconProps = { color: string; size?: number };

const stroke = {
  fill: 'none',
  strokeWidth: 1.6,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

const STAR = 'M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8L12 3.2Z';

export function StarIcon({ color, size = 20 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={STAR} stroke={color} {...stroke} />
    </Svg>
  );
}

/** Football: centre pentagon with seams running to the edge patches. */
export function BallIcon({ color, size = 20 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={9.6} stroke={color} {...stroke} strokeWidth={1.3} />
      <Path
        d="M12 7.8l4 2.9-1.5 4.7h-5L8 10.7l4-2.9ZM9.2 2.9 12 4.8l2.8-1.9a9.6 9.6 0 0 0-5.6 0ZM21.5 10.6l-2.6 2 .9 3.6a9.6 9.6 0 0 0 1.7-5.6ZM2.5 10.6l2.6 2-.9 3.6a9.6 9.6 0 0 1-1.7-5.6ZM14 21.4l1.3-2.9 3-.2a9.6 9.6 0 0 1-4.3 3.1ZM10 21.4l-1.3-2.9-3-.2a9.6 9.6 0 0 0 4.3 3.1Z"
        fill={color}
      />
      <Path
        d="M12 7.8v-3M16 10.7l2.9 1.9M14.5 15.4l.8 3.1M9.5 15.4l-.8 3.1M8 10.7l-2.9 1.9"
        stroke={color}
        {...stroke}
        strokeWidth={1.1}
      />
    </Svg>
  );
}

export function PaletteIcon({ color, size = 20 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M12 2.8a9.2 9.2 0 1 0 0 18.4c1.6 0 2.3-1.1 2-2.4-.5-1.9.4-3.4 2.4-3.4h1.9c1.9 0 2.9-1.4 2.9-3.4 0-5.1-4.1-9.2-9.2-9.2Z"
        stroke={color}
        {...stroke}
        strokeWidth={1.4}
      />
      <G stroke={color} {...stroke} strokeWidth={1.2}>
        <Circle cx={7} cy={13} r={1.3} />
        <Circle cx={8.3} cy={8.4} r={1.3} />
        <Circle cx={12.8} cy={6.5} r={1.3} />
        <Circle cx={17} cy={9.4} r={1.3} />
      </G>
    </Svg>
  );
}

export function MusicIcon({ color, size = 20 }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z"
        stroke={color}
        {...stroke}
      />
    </Svg>
  );
}

/** Rosette for the class band card. */
export function MedalIcon({ size = 40 }: { size?: number }) {
  return (
    <Svg width={size} height={size * 1.2} viewBox="0 0 40 48" accessibilityElementsHidden>
      <Defs>
        <LinearGradient id="medal" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#F2D27A" />
          <Stop offset="1" stopColor="#CC9A2E" />
        </LinearGradient>
      </Defs>
      <Path
        d="M10 27 2.5 43l7.5-1.5L14.5 47 21 31ZM30 27l7.5 16-7.5-1.5L25.5 47 19 31Z"
        fill="#17857E"
      />
      <Circle
        cx={20}
        cy={18.5}
        r={17}
        fill="url(#medal)"
        stroke="rgba(255,255,255,0.7)"
        strokeWidth={1.2}
      />
      <Circle
        cx={20}
        cy={18.5}
        r={13}
        fill="none"
        stroke="rgba(255,255,255,0.35)"
        strokeWidth={1}
      />
      <G transform="translate(8.6 6.8) scale(0.95)">
        <Path
          d={STAR}
          fill="rgba(255,255,255,0.45)"
          stroke="#FFFFFF"
          strokeWidth={1.4}
          strokeLinejoin="round"
        />
      </G>
    </Svg>
  );
}

const CHAKRA_SPOKES = Array.from({ length: 12 }, (_, i) => {
  const angle = (i * Math.PI) / 12;
  const dx = 3.6 * Math.cos(angle);
  const dy = 3.6 * Math.sin(angle);
  return `M ${22.5 - dx} ${15 - dy} L ${22.5 + dx} ${15 + dy}`;
}).join(' ');

export function IndiaFlag({ width = 36 }: { width?: number }) {
  return (
    <Svg width={width} height={(width * 30) / 45} viewBox="0 0 45 30" accessibilityElementsHidden>
      <Path d="M0 10V2.5A2.5 2.5 0 0 1 2.5 0h40A2.5 2.5 0 0 1 45 2.5V10Z" fill="#F58A33" />
      <Rect y={10} width={45} height={10} fill="#FFFFFF" />
      <Path d="M0 20h45v7.5a2.5 2.5 0 0 1-2.5 2.5h-40A2.5 2.5 0 0 1 0 27.5Z" fill="#1E8A3C" />
      <Circle cx={22.5} cy={15} r={4} fill="none" stroke="#1B2F7A" strokeWidth={0.8} />
      <Path d={CHAKRA_SPOKES} stroke="#1B2F7A" strokeWidth={0.35} />
    </Svg>
  );
}
