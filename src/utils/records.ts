import type { TravelRecord } from '../types';

export const CHINA_COUNTRY_CODE = 'CHN';
export const CHINA_COUNTRY_NAME = '中国';

export function isChinaRecord(record: TravelRecord): boolean {
  return record.scope !== 'world';
}

export function getRecordCountryCode(record: TravelRecord): string {
  return isChinaRecord(record) ? CHINA_COUNTRY_CODE : record.countryCode || '';
}

export function getRecordCountryName(record: TravelRecord): string {
  return isChinaRecord(record) ? CHINA_COUNTRY_NAME : record.countryName || record.provinceName;
}
