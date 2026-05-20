import type { CallCount, UserRecord } from '../types';
import { normalizeKey } from './text';

export function findCallTargetForUser(user: UserRecord, counts: CallCount[]): CallCount | null {
  const uid = Number(user.id);
  if (Number.isFinite(uid) && uid > 0) {
    const byId = counts.find((r) => Number(r.bde_user_id) === uid);
    if (byId) return byId;
  }
  const nameKey = normalizeKey(user.name);
  if (!nameKey) return null;
  return counts.find((r) => normalizeKey(r.bde_name) === nameKey) ?? null;
}
