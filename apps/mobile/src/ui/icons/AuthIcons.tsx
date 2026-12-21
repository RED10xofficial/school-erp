import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { colors } from '../../theme/tokens';

type AuthIconProps = {
  color?: string;
  size?: number;
};

export function EyeIcon({ color = colors.primaryBrand, size = 18 }: AuthIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden>
      <Path
        d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"
        fill="none"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle cx={12} cy={12} r={3} fill="none" stroke={color} strokeWidth={1.6} />
    </Svg>
  );
}

export function EyeOffIcon({ color = colors.primaryBrand, size = 18 }: AuthIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden>
      <Path
        d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61M2 2l20 20"
        fill="none"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function MailIcon({ color = colors.primaryBrand, size = 18 }: AuthIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden>
      <Rect
        x={3.5}
        y={6}
        width={17}
        height={12}
        rx={2}
        fill="none"
        stroke={color}
        strokeWidth={1.6}
      />
      <Path
        d="M4 7.5 12 13l8-5.5"
        fill="none"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function LockIcon({ color = colors.primaryBrand, size = 18 }: AuthIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden>
      <Rect
        x={5}
        y={10}
        width={14}
        height={10}
        rx={2}
        fill="none"
        stroke={color}
        strokeWidth={1.6}
      />
      <Path
        d="M8 10V8a4 4 0 0 1 8 0v2"
        fill="none"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function UserIcon({ color = colors.primaryBrand, size = 18 }: AuthIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden>
      <Circle cx={12} cy={8} r={3.25} fill="none" stroke={color} strokeWidth={1.6} />
      <Path
        d="M5.5 19c1.2-3.2 3.5-4.8 6.5-4.8S16.8 15.8 18.5 19"
        fill="none"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
      />
    </Svg>
  );
}
