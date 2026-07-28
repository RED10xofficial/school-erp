import Svg, { Path } from 'react-native-svg';

import { colors, hill } from '../theme/tokens';

type HillCapProps = {
  width: number;
};

/** Shared upward arc used by auth, welcome, and child switcher sheets. */
export function HillCap({ width }: HillCapProps) {
  const h = hill.cap;
  return (
    <Svg
      width={width}
      height={h + 2}
      style={{ position: 'absolute', top: 0, left: 0 }}
      accessibilityElementsHidden
    >
      <Path
        d={`M 0 ${h} Q ${width / 2} 6 ${width} ${h} L ${width} ${h + 2} L 0 ${h + 2} Z`}
        fill={colors.profileSheetGlass}
      />
      <Path
        d={`M 0 ${h} Q ${width / 2} 6 ${width} ${h}`}
        fill="none"
        stroke={hill.stroke}
        strokeWidth={1}
      />
    </Svg>
  );
}
