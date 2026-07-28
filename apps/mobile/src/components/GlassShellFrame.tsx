import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { GlassChromeBar } from './GlassChromeBar';

type GlassShellFrameProps = {
  header?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** When true, footer is not wrapped in full-bleed GlassChromeBar (floating dock). */
  footerFloating?: boolean;
  footerAccessory?: ReactNode;
};

/** Full-bleed content with glass header/tab floating on top (blur needs scroll under chrome). */
export function GlassShellFrame({
  header,
  children,
  footer,
  footerFloating = false,
  footerAccessory,
}: GlassShellFrameProps) {
  return (
    <View style={styles.frame}>
      <View style={styles.content}>{children}</View>
      {header ? (
        <GlassChromeBar edge="top" style={styles.headerChrome}>
          {header}
        </GlassChromeBar>
      ) : null}
      {footer || footerAccessory ? (
        <View style={styles.footerStack} pointerEvents="box-none">
          {footer ? (
            footerFloating ? (
              footer
            ) : (
              <GlassChromeBar edge="bottom">{footer}</GlassChromeBar>
            )
          ) : null}
          {footerAccessory}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    flex: 1,
  },
  content: {
    ...StyleSheet.absoluteFillObject,
  },
  headerChrome: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
  },
  footerStack: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 20,
  },
});
