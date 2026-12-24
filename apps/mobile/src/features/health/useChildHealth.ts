import { getChildHealthMobile, type ChildHealth, type SickRoomVisit } from '../../api/child-health';
import { callConsented } from '../../api/http';
import { parentKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import type { Tone } from '../../theme/tones';

export const OUTCOME_TONE: Record<SickRoomVisit['outcome'], Tone> = {
  resting: 'warning',
  class: 'success',
  home: 'info',
  doctor: 'danger',
};

export function useChildHealth(studentId: string) {
  return useRefreshableQuery({
    queryKey: parentKeys.health(studentId),
    queryFn: () => callConsented<ChildHealth>(getChildHealthMobile),
  });
}
