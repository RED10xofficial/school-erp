import type { Env } from '../../env';

/** The page of the app a tapped alert opens. */
export type AlertScreen = 'attendance' | 'bus' | 'requests' | 'health' | 'events' | 'meetings' | 'certificates' | 'documents' | 'cases' | 'chat' | 'homework' | 'materials' | 'diary' | 'emergency' | 'home';

/**
 * F32 — push sender seam.
 *
 * No push service is connected yet: that needs an Expo project with Apple and Google credentials.
 * Until then a stand-in keeps the last alerts in KV, so the flow can be tested and nothing leaves
 * this Worker. It is refused in production.
 *
 * To connect one: add it here and return it from `pushSender()` when its key is set. It must send in
 * batches (Expo allows 100 a call), use a timeout, and drop tokens reported as no longer registered.
 * Name the service in the privacy notice first, as the messages pass through it.
 */
export type PushMessage = {
  to: string;
  title: string;
  body: string;
  /** Read by the app when the alert is tapped. Ids only, never names. */
  data: { screen: AlertScreen; student_id?: string };
  /** F45 — ask the phone to show it at once, also when it is saving power. */
  urgent?: true;
};

export type PushSender = { name: 'stand-in'; send(messages: PushMessage[]): Promise<void> };

export const OUTBOX_KEY = 'push:outbox';
const OUTBOX_MAX = 20;
const OUTBOX_TTL_S = 60 * 60 * 24;

const standIn = (kv: KVNamespace): PushSender => ({
  name: 'stand-in',
  async send(messages) {
    const raw = await kv.get(OUTBOX_KEY);
    const earlier = raw ? (JSON.parse(raw) as PushMessage[]) : [];
    await kv.put(OUTBOX_KEY, JSON.stringify([...messages, ...earlier].slice(0, OUTBOX_MAX)), {
      expirationTtl: OUTBOX_TTL_S,
    });
  },
});

/** The sender for this environment, or null when alerts are unavailable. */
export function pushSender(env: Pick<Env, 'ENVIRONMENT' | 'KV'>): PushSender | null {
  return (env.ENVIRONMENT ?? 'dev') === 'production' ? null : standIn(env.KV);
}
