export type MapLevel = 'province' | 'city';

export type ColorStrategy = 'custom' | 'frequency';

export type DatePrecision = 'day' | 'month';

export interface CityInfo {
  code: string;
  name: string;
  shortName: string;
  provinceCode: string;
  provinceName: string;
  center: [number, number] | null;
}

export interface ProvinceInfo {
  code: string;
  name: string;
  shortName: string;
  center: [number, number] | null;
  isDirectUnit: boolean;
  cities: CityInfo[];
}

export interface TravelRecord {
  id: string;
  level: 'city';
  provinceCode: string;
  provinceName: string;
  cityCode: string;
  cityName: string;
  visitDate: string; // YYYY-MM-DD or YYYY-MM
  endDate?: string;  // optional YYYY-MM-DD or YYYY-MM
  datePrecision: DatePrecision;
  color: string;
  note?: string;
  createdAt: number;
}

export interface SelectedRegion {
  level: MapLevel;
  code: string;
  name: string;
  provinceCode: string;
  provinceName: string;
  center: [number, number] | null;
}
