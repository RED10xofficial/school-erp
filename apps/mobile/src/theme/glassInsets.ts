import { glass, spacing } from './tokens';
import { PARENT_DOCK_SCROLL_INSET } from '../components/ParentTabBar';

type GlassScrollInsetOptions = {
  tabBar?: boolean;
  logout?: boolean;
};

/** Padding so ScrollView content clears floating glass chrome (still scrolls under it). */
export function glassScrollInsets(opts: GlassScrollInsetOptions = {}) {
  const tabBar = opts.tabBar ?? true;
  const logout = opts.logout ?? false;

  let paddingBottom = spacing.xl;
  if (tabBar) paddingBottom += PARENT_DOCK_SCROLL_INSET;
  if (logout) paddingBottom += glass.chromeLogoutInset;

  return {
    paddingTop: glass.chromeHeaderInset + spacing.xl,
    paddingHorizontal: spacing.md,
    paddingBottom,
  };
}
