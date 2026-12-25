import { Notice } from '../../ui/layout/Notice';
import { useEmergencies, useEmergencyText } from './useEmergencies';

/** Confirmed messages stay readable on the first page while they are current. */
export function EmergencyNotice() {
  const show = useEmergencyText();
  return useEmergencies()
    .filter((message) => message.seen_at)
    .map((message) => {
      const { title, body, sent } = show(message);
      return (
        <Notice
          key={message.id}
          tone={message.state === 'clear' ? 'success' : 'danger'}
          title={title}
          message={`${body}\n${sent}`}
        />
      );
    });
}
