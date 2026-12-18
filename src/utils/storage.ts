import type { TravelRecord } from '../types';

const STORAGE_KEY = 'travel_map_records_v1';

export function loadRecords(): TravelRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidRecord);
  } catch {
    return [];
  }
}

export function clearLegacyRecords(): void {
  localStorage.removeItem(STORAGE_KEY);
}

export function isLegacyDismissed(userId: string): boolean {
  return localStorage.getItem(`travel_legacy_dismissed_${userId}`) === '1';
}

export function dismissLegacyFor(userId: string): void {
  localStorage.setItem(`travel_legacy_dismissed_${userId}`, '1');
}

export function isValidRecord(item: unknown): item is TravelRecord {
  if (!item || typeof item !== 'object') return false;
  const r = item as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    r.level === 'city' &&
    typeof r.provinceCode === 'string' &&
    typeof r.provinceName === 'string' &&
    typeof r.cityCode === 'string' &&
    r.cityCode.length > 0 &&
    typeof r.cityName === 'string' &&
    r.cityName.length > 0 &&
    typeof r.visitDate === 'string' &&
    typeof r.color === 'string'
  );
}

export function exportRecordsToJson(records: TravelRecord[], ownerName?: string): void {
  const safeOwner = (ownerName || 'guest').replace(/[^\u4e00-\u9fa5A-Za-z0-9_-]+/g, '');
  const payload = {
    app: 'travel-map-record',
    version: 1,
    exportedAt: new Date().toISOString(),
    records,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `travel-footprints-${safeOwner}-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function parseImportedRecords(text: string): TravelRecord[] {
  const data = JSON.parse(text);
  const list = Array.isArray(data) ? data : data?.records;
  if (!Array.isArray(list)) {
    throw new Error('文件格式不正确，未找到足迹记录数组');
  }
  const valid = list.filter(isValidRecord).map((r) => ({
    ...r,
    datePrecision: r.datePrecision ?? (r.visitDate.length === 7 ? 'month' : 'day'),
    createdAt: typeof r.createdAt === 'number' ? r.createdAt : Date.now(),
  }));
  if (valid.length === 0 && list.length > 0) {
    throw new Error('导入的记录格式无效（仅支持市级足迹记录）');
  }
  return valid;
}

export function createSampleRecords(): TravelRecord[] {
  const now = Date.now();
  return [
    {
      id: 'sample-1',
      level: 'city',
      provinceCode: '330000',
      provinceName: '浙江省',
      cityCode: '330100',
      cityName: '杭州市',
      visitDate: '2026-04-04',
      endDate: '2026-04-06',
      datePrecision: 'day',
      color: '#10b981',
      note: '清明踏青，西湖苏堤漫步、龙井村喝明前茶',
      createdAt: now - 1000,
    },
    {
      id: 'sample-2',
      level: 'city',
      provinceCode: '510000',
      provinceName: '四川省',
      cityCode: '510100',
      cityName: '成都市',
      visitDate: '2025-10-01',
      endDate: '2025-10-05',
      datePrecision: 'day',
      color: '#f97316',
      note: '国庆川西之行起点，宽窄巷子与熊猫基地',
      createdAt: now - 2000,
    },
    {
      id: 'sample-3',
      level: 'city',
      provinceCode: '510000',
      provinceName: '四川省',
      cityCode: '513300',
      cityName: '甘孜藏族自治州',
      visitDate: '2025-10-03',
      endDate: '2025-10-05',
      datePrecision: 'day',
      color: '#0ea5e9',
      note: '康定翻越折多山，新都桥秋景绝美',
      createdAt: now - 3000,
    },
    {
      id: 'sample-4',
      level: 'city',
      provinceCode: '530000',
      provinceName: '云南省',
      cityCode: '532900',
      cityName: '大理白族自治州',
      visitDate: '2025-05-01',
      endDate: '2025-05-04',
      datePrecision: 'day',
      color: '#3b82f6',
      note: '洱海生态廊道骑行，喜洲古镇看麦田',
      createdAt: now - 4000,
    },
    {
      id: 'sample-5',
      level: 'city',
      provinceCode: '610000',
      provinceName: '陕西省',
      cityCode: '610100',
      cityName: '西安市',
      visitDate: '2024-08',
      datePrecision: 'month',
      color: '#eab308',
      note: '暑期关中之旅，兵马俑与大唐不夜城',
      createdAt: now - 5000,
    },
    {
      id: 'sample-6',
      level: 'city',
      provinceCode: '110000',
      provinceName: '北京市',
      cityCode: '110000',
      cityName: '北京市',
      visitDate: '2024-11-09',
      endDate: '2024-11-11',
      datePrecision: 'day',
      color: '#ef4444',
      note: '深秋故宫银杏与颐和园日落',
      createdAt: now - 6000,
    },
    {
      id: 'sample-7',
      level: 'city',
      provinceCode: '350000',
      provinceName: '福建省',
      cityCode: '350200',
      cityName: '厦门市',
      visitDate: '2023-12-22',
      endDate: '2023-12-25',
      datePrecision: 'day',
      color: '#8b5cf6',
      note: '冬日避寒，鼓浪屿与环岛路吹海风',
      createdAt: now - 7000,
    },
  ];
}
