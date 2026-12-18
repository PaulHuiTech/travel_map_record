import type { TravelRecord } from '../types';

export function getRecordYear(record: TravelRecord): string {
  if (!record.visitDate) return '未知';
  return record.visitDate.slice(0, 4);
}

export function formatSingleDate(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length === 2) {
    return `${parts[0]}年${Number(parts[1])}月`;
  }
  if (parts.length === 3) {
    return `${parts[0]}.${parts[1]}.${parts[2]}`;
  }
  return dateStr;
}

export function formatVisitDateRange(record: TravelRecord): string {
  const start = formatSingleDate(record.visitDate);
  if (record.endDate && record.endDate !== record.visitDate) {
    return `${start} – ${formatSingleDate(record.endDate)}`;
  }
  return start;
}

export function sortRecordsByDateDesc(records: TravelRecord[]): TravelRecord[] {
  return [...records].sort((a, b) => {
    const cmp = b.visitDate.localeCompare(a.visitDate);
    if (cmp !== 0) return cmp;
    return b.createdAt - a.createdAt;
  });
}

export function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}
