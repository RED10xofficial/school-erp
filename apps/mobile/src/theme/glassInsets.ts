import { glass, spacing, touch } from './tokens';

type GlassScrollInsetOptions = {
  tabBar?: boolean;
  logout?: boolean;
};

/** Padding so ScrollView content clears floating glass chrome. */
export function glassScrollInsets(opts: GlassScrollInsetOptions = {}) {
  const tabBar = opts.tabBar ?? true;
  const logout = opts.logout ?? true;

  let paddingBottom = spacing.lg;
  if (tabBar) paddingBottom += touch.comfort;
  if (logout) paddingBottom += glass.chromeLogoutInset;

  return {
    paddingTop: glass.chromeHeaderInset + spacing.md,
    paddingHorizontal: spacing.md,
    paddingBottom,
  };
}
