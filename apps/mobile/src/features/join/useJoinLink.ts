import { useEffect, useRef } from 'react';
import { Linking } from 'react-native';

import { joinCodeFrom } from '../../lib/join-code';

/** The link that started the app stays readable: without this it would open again after signing out. */
let startLinkRead = false;

/** Calls `onCode` when the phone's own camera opened the app from a slip. */
export function useJoinLink(onCode: (code: string) => void) {
  const latest = useRef(onCode);
  useEffect(() => {
    latest.current = onCode;
  });
  useEffect(() => {
    let mounted = true;
    const take = (url: string | null | undefined) => {
      const code = joinCodeFrom(url);
      if (code && mounted) latest.current(code);
    };
    if (!startLinkRead) {
      startLinkRead = true;
      Linking.getInitialURL().then(take, () => {});
    }
    const listener = Linking.addEventListener('url', ({ url }) => take(url));
    return () => {
      mounted = false;
      listener.remove();
    };
  }, []);
}
