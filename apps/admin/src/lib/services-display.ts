import type { ClassWithDivisions } from '../lib/roster-api';
import type { ServiceAudience, ServiceOffer } from '../lib/services-api';

export function serviceAudienceLabel(
  offer: Pick<ServiceOffer, 'audience' | 'class_ids'>,
  classes: ClassWithDivisions[],
  t: (key: string, opts?: Record<string, unknown>) => string,
): string {
  if (offer.audience !== 'classes' || offer.class_ids.length === 0) {
    return t('admin.services.audience.school');
  }
  const names = offer.class_ids
    .map((id) => classes.find((row) => row.id === id)?.name)
    .filter((name): name is string => Boolean(name));
  if (names.length === 0) return t('admin.services.audience.classes');
  return names.join(', ');
}

export function toggleClassId(selected: string[], classId: string): string[] {
  return selected.includes(classId)
    ? selected.filter((id) => id !== classId)
    : [...selected, classId];
}

export type { ServiceAudience };
