import { getClass } from '../roster/roster-store';

export type ServiceAudience = 'school' | 'classes';

export type ServiceAudienceFields = {
  audience: ServiceAudience;
  class_ids: string[];
};

export function normalizeServiceAudience(
  offer: Partial<ServiceAudienceFields>,
): ServiceAudienceFields {
  const audience = offer.audience === 'classes' ? 'classes' : 'school';
  const class_ids = audience === 'classes' ? (offer.class_ids ?? []) : [];
  return { audience, class_ids };
}

export function studentEligibleForService(
  offer: ServiceAudienceFields,
  studentClassId: string,
): boolean {
  const normalized = normalizeServiceAudience(offer);
  if (normalized.audience === 'school') return true;
  return normalized.class_ids.includes(studentClassId);
}

export async function validateServiceAudience(
  kv: KVNamespace,
  audience: ServiceAudience | undefined,
  class_ids: string[] | undefined,
):
  Promise<
    | { ok: true; audience: ServiceAudience; class_ids: string[] }
    | { ok: false; message: string }
  > {
  const resolved = audience === 'classes' ? 'classes' : 'school';
  if (resolved === 'school') {
    return { ok: true, audience: 'school', class_ids: [] };
  }
  const ids = [...new Set((class_ids ?? []).filter(Boolean))];
  if (ids.length === 0) {
    return { ok: false, message: 'Select at least one class' };
  }
  for (const classId of ids) {
    const klass = await getClass(kv, classId);
    if (!klass) return { ok: false, message: 'Unknown class' };
  }
  return { ok: true, audience: 'classes', class_ids: ids };
}
