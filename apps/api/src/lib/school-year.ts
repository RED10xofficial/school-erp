import { todayIst } from '../modules/fees/fees-store';

/** 1 June, when the school year starts in Kerala. */
export function schoolYearStart(today = todayIst()): string {
  const year = Number(today.slice(0, 4));
  return `${today.slice(5, 7) >= '06' ? year : year - 1}-06-01`;
}
