import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { colors } from '../../theme/tokens';

type ChartProps = {
  data: Array<{ label: string; value: number }>;
  width: number;
  height?: number;
};

const CHART_H = 96;
const PAD = { top: 8, right: 8, bottom: 22, left: 28 };

export function DashboardMiniLineChart({ data, width, height = CHART_H }: ChartProps) {
  if (data.length === 0) return null;

  const innerW = width - PAD.left - PAD.right;
  const innerH = height - PAD.top - PAD.bottom;
  const maxY = Math.max(100, ...data.map((d) => d.value));
  const minY = 0;
  const stepX = data.length > 1 ? innerW / (data.length - 1) : 0;

  const points = data.map((d, i) => {
    const x = PAD.left + (data.length > 1 ? i * stepX : innerW / 2);
    const y = PAD.top + innerH - ((d.value - minY) / (maxY - minY)) * innerH;
    return { x, y, label: d.label };
  });

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');

  return (
    <Svg width={width} height={height} accessibilityElementsHidden>
      {[0, 50, 100].map((tick) => {
        const y = PAD.top + innerH - (tick / maxY) * innerH;
        return (
          <Path
            key={tick}
            d={`M ${PAD.left} ${y} H ${width - PAD.right}`}
            stroke={colors.border}
            strokeWidth={0.5}
            opacity={0.35}
          />
        );
      })}
      <Path d={linePath} fill="none" stroke={colors.primaryAccent} strokeWidth={2.5} />
      {points.map((p) => (
        <Circle key={p.label} cx={p.x} cy={p.y} r={4} fill={colors.primaryAccent} />
      ))}
    </Svg>
  );
}

export function DashboardMiniBarChart({ data, width, height = CHART_H }: ChartProps) {
  if (data.length === 0) return null;

  const innerW = width - PAD.left - PAD.right;
  const innerH = height - PAD.top - PAD.bottom;
  const maxY = Math.max(100, ...data.map((d) => d.value));
  const barGap = 8;
  const barW = (innerW - barGap * (data.length - 1)) / data.length;

  return (
    <Svg width={width} height={height} accessibilityElementsHidden>
      <Defs>
        <LinearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor={colors.primaryAccent} stopOpacity={1} />
          <Stop offset="100%" stopColor={colors.primaryAccent} stopOpacity={0.15} />
        </LinearGradient>
      </Defs>
      {data.map((d, i) => {
        const barH = (d.value / maxY) * innerH;
        const x = PAD.left + i * (barW + barGap);
        const y = PAD.top + innerH - barH;
        return (
          <Rect
            key={d.label}
            x={x}
            y={y}
            width={barW}
            height={Math.max(barH, 4)}
            rx={4}
            fill="url(#barGrad)"
          />
        );
      })}
    </Svg>
  );
}
