export type MapScope = 'china' | 'world';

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

export interface WorldCityInfo {
  code: string;
  name: string;
  shortName: string;
  nameEn: string;
  countryCode: string;
  countryName: string;
  center: [number, number] | null;
}

export interface WorldCountryInfo {
  code: string;
  name: string;
  shortName: string;
  nameEn: string;
  iso2: string;
  center: [number, number] | null;
  cities: WorldCityInfo[];
}

export interface TravelRecord {
  id: string;
  level: 'city';
  scope?: 'china' | 'world';
  countryCode?: string;
  countryName?: string;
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
  level: MapLevel | 'country';
  code: string;
  name: string;
  provinceCode: string;
  provinceName: string;
  countryCode?: string;
  countryName?: string;
  center: [number, number] | null;
}
