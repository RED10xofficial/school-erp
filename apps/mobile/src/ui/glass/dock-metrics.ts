/** Floating tab dock geometry, shared by the tab bar and scroll insets. */
export const DOCK = {
  pillHeight: 60,
  horizontalMargin: 14,
  bottomGap: 8,
  radius: 30,
  innerPadding: 16,
} as const;

/** Scroll padding so content clears the floating dock: pill + gap + margin + typical home indicator. */
export const DOCK_SCROLL_INSET = DOCK.pillHeight + DOCK.bottomGap + DOCK.horizontalMargin + 28;
