import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import * as echarts from 'echarts';
import type {
  CityInfo,
  ColorStrategy,
  SelectedRegion,
  TravelRecord,
  WorldCityInfo,
  WorldCountryInfo,
} from '../types';
import {
  darkenHex,
  getFrequencyColor,
  pickSyncedProvinceColor,
  type CityColorSource,
} from '../constants/colors';
import { formatVisitDateRange, sortRecordsByDateDesc } from '../utils/date';
import {
  CHINA_COUNTRY_CODE,
  getRecordCountryCode,
  isChinaRecord,
} from '../utils/records';
import type { ChinaMapHandle } from './ChinaMap';

interface WorldMapProps {
  colorStrategy: ColorStrategy;
  showLabels: boolean;
  showCityDots: boolean;
  worldGeo: unknown;
  countries: WorldCountryInfo[];
  chinaCities: Map<string, CityInfo>;
  records: TravelRecord[];
  selectedRegion: SelectedRegion | null;
  onSelectRegion: (region: SelectedRegion) => void;
}

interface CountryVisualSummary {
  code: string;
  name: string;
  shortName: string;
  center: [number, number] | null;
  status: 'visited' | 'unvisited';
  directRecords: TravelRecord[];
  syncedCities: CityColorSource[];
  fillColor: string;
  hoverColor: string;
}

const DEFAULT_CENTER: [number, number] = [12, 18];
const DEFAULT_ZOOM = 1.12;

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const WorldMap = forwardRef<ChinaMapHandle, WorldMapProps>(function WorldMap(
  {
    colorStrategy,
    showLabels,
    showCityDots,
    worldGeo,
    countries,
    chinaCities,
    records,
    selectedRegion,
    onSelectRegion,
  },
  ref
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const onSelectRegionRef = useRef(onSelectRegion);
  onSelectRegionRef.current = onSelectRegion;

  const worldCityMap = useMemo(() => {
    const map = new Map<string, WorldCityInfo>();
    for (const country of countries) {
      for (const city of country.cities) {
        map.set(city.code, city);
      }
    }
    return map;
  }, [countries]);

  const summaryMap = useMemo(() => {
    const sorted = sortRecordsByDateDesc(records);
    const byCountry = new Map<string, TravelRecord[]>();
    for (const record of sorted) {
      const code = getRecordCountryCode(record);
      if (!code) continue;
      const list = byCountry.get(code);
      if (list) list.push(record);
      else byCountry.set(code, [record]);
    }

    const map = new Map<string, CountryVisualSummary>();
    for (const country of countries) {
      const countryRecs = byCountry.get(country.code) ?? [];
      const cityByCode = new Map<string, CityColorSource>();
      for (const record of countryRecs) {
        if (!cityByCode.has(record.cityCode)) {
          cityByCode.set(record.cityCode, {
            name: record.cityName,
            color: record.color,
            visitDate: record.visitDate,
          });
        }
      }
      const syncedCities = Array.from(cityByCode.values());
      const visited = countryRecs.length > 0;
      let fillColor = '#ffffff';
      let hoverColor = '#e2e8f0';
      if (visited) {
        const syncedColor = pickSyncedProvinceColor(syncedCities);
        fillColor =
          colorStrategy === 'frequency'
            ? getFrequencyColor(countryRecs.length)
            : syncedColor || countryRecs[0].color;
        hoverColor = darkenHex(fillColor, 0.14);
      }
      map.set(country.code, {
        code: country.code,
        name: country.name,
        shortName: country.shortName,
        center: country.center,
        status: visited ? 'visited' : 'unvisited',
        directRecords: countryRecs,
        syncedCities,
        fillColor,
        hoverColor,
      });
    }
    return map;
  }, [colorStrategy, countries, records]);

  const summaryMapRef = useRef(summaryMap);
  summaryMapRef.current = summaryMap;
  const worldCityMapRef = useRef(worldCityMap);
  worldCityMapRef.current = worldCityMap;
  const chinaCitiesRef = useRef(chinaCities);
  chinaCitiesRef.current = chinaCities;
  const countriesRef = useRef(countries);
  countriesRef.current = countries;

  const cityMarkers = useMemo(() => {
    const sorted = sortRecordsByDateDesc(records);
    const counts = new Map<string, number>();
    for (const record of records) {
      counts.set(record.cityCode, (counts.get(record.cityCode) ?? 0) + 1);
    }
    const seen = new Set<string>();
    const markers: Array<{
      code: string;
      name: string;
      countryCode: string;
      countryName: string;
      color: string;
      count: number;
      center: [number, number];
    }> = [];

    for (const record of sorted) {
      if (seen.has(record.cityCode)) continue;
      seen.add(record.cityCode);
      const count = counts.get(record.cityCode) ?? 1;
      const color = colorStrategy === 'frequency' ? getFrequencyColor(count) : record.color;

      if (isChinaRecord(record)) {
        const city = chinaCities.get(record.cityCode);
        if (!city?.center) continue;
        markers.push({
          code: record.cityCode,
          name: city.name,
          countryCode: CHINA_COUNTRY_CODE,
          countryName: '中国',
          color,
          count,
          center: city.center,
        });
        continue;
      }

      const city = worldCityMap.get(record.cityCode);
      if (!city?.center) continue;
      markers.push({
        code: record.cityCode,
        name: city.name,
        countryCode: city.countryCode,
        countryName: city.countryName,
        color,
        count,
        center: city.center,
      });
    }
    return markers;
  }, [colorStrategy, records, chinaCities, worldCityMap]);

  useEffect(() => {
    if (!containerRef.current || !worldGeo) return;

    if (!echarts.getMap('world_countries')) {
      echarts.registerMap('world_countries', worldGeo as Parameters<typeof echarts.registerMap>[1]);
    }

    const chart = echarts.init(containerRef.current, undefined, { renderer: 'canvas' });
    chartRef.current = chart;

    chart.on('click', (params) => {
      const code = String(params.name ?? '');
      if (!code) return;
      if (params.seriesType === 'scatter') {
        const chinaCity = chinaCitiesRef.current.get(code);
        if (chinaCity) {
          onSelectRegionRef.current({
            level: 'city',
            code: chinaCity.code,
            name: chinaCity.name,
            provinceCode: chinaCity.provinceCode,
            provinceName: chinaCity.provinceName,
            countryCode: CHINA_COUNTRY_CODE,
            countryName: '中国',
            center: chinaCity.center,
          });
          return;
        }
        const worldCity = worldCityMapRef.current.get(code);
        if (!worldCity) return;
        onSelectRegionRef.current({
          level: 'city',
          code: worldCity.code,
          name: worldCity.name,
          provinceCode: worldCity.countryCode,
          provinceName: worldCity.countryName,
          countryCode: worldCity.countryCode,
          countryName: worldCity.countryName,
          center: worldCity.center,
        });
        return;
      }

      const summary = summaryMapRef.current.get(code);
      const country = countriesRef.current.find((item) => item.code === code);
      if (!summary || !country) return;
      onSelectRegionRef.current({
        level: 'country',
        code: country.code,
        name: country.name,
        provinceCode: country.code,
        provinceName: country.name,
        countryCode: country.code,
        countryName: country.name,
        center: country.center,
      });
    });

    const handleResize = () => {
      chart.resize();
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, [worldGeo]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || countries.length === 0) return;

    const selectedCode =
      selectedRegion == null
        ? null
        : selectedRegion.level === 'country'
          ? selectedRegion.code
          : selectedRegion.countryCode ||
            (selectedRegion.level === 'city' && chinaCities.has(selectedRegion.code)
              ? CHINA_COUNTRY_CODE
              : selectedRegion.provinceCode);

    const seriesData: Record<string, unknown>[] = [];
    for (const summary of summaryMap.values()) {
      const isSelected = selectedCode === summary.code;
      const shouldShowLabel = showLabels ? summary.status === 'visited' || isSelected : isSelected;
      seriesData.push({
        name: summary.code,
        value: summary.directRecords.length,
        itemStyle: {
          areaColor: summary.fillColor,
          borderColor: isSelected ? '#0f172a' : summary.status === 'visited' ? '#ffffff' : '#94a3b8',
          borderWidth: isSelected ? 2.1 : 0.8,
          shadowColor: isSelected ? 'rgba(15, 23, 42, 0.25)' : 'transparent',
          shadowBlur: isSelected ? 8 : 0,
        },
        emphasis: {
          itemStyle: {
            areaColor: summary.hoverColor,
            borderColor: '#0f172a',
            borderWidth: 1.4,
          },
          label: {
            show: true,
            formatter: () => summary.shortName,
            color: '#0f172a',
            fontWeight: 600,
            fontSize: 11,
            textBorderColor: '#ffffff',
            textBorderWidth: 2.5,
          },
        },
        label: {
          show: shouldShowLabel,
          formatter: () => summary.shortName,
          color: summary.status === 'visited' ? '#0f172a' : '#475569',
          fontWeight: summary.status === 'visited' || isSelected ? 600 : 400,
          fontSize: 10.5,
          textBorderColor: 'rgba(255,255,255,0.92)',
          textBorderWidth: 2.2,
        },
      });
    }

    const selectedCityCode = selectedRegion?.level === 'city' ? selectedRegion.code : null;
    const option: echarts.EChartsOption = {
      animationDurationUpdate: 280,
      tooltip: {
        trigger: 'item',
        confine: true,
        backgroundColor: 'rgba(255, 255, 255, 0.97)',
        borderColor: '#e2e8f0',
        borderWidth: 1,
        padding: [10, 14],
        textStyle: { color: '#0f172a', fontSize: 12 },
        extraCssText:
          'box-shadow: 0 10px 28px rgba(15, 23, 42, 0.12); border-radius: 10px; max-width: 280px; white-space: normal;',
        formatter: (params: unknown) => {
          const p = params as {
            seriesType?: string;
            name?: string;
            data?: {
              cityName?: string;
              countryName?: string;
              visitCount?: number;
              itemStyle?: { color?: string };
            };
          };
          if (p.seriesType === 'scatter' && p.data?.cityName) {
            const dotColor = p.data.itemStyle?.color ?? '#10b981';
            return `
              <div>
                <div style="font-size:14px;font-weight:700;color:#0f172a;">${escapeHtml(p.data.cityName)}<span style="color:#64748b;font-weight:400;margin-left:6px;">${escapeHtml(p.data.countryName ?? '')}</span></div>
                <div style="display:flex;align-items:center;gap:6px;margin-top:4px;color:#059669;font-size:12px;font-weight:600;">
                  <span style="width:8px;height:8px;border-radius:50%;background:${escapeHtml(dotColor)};"></span>
                  已点亮 ${p.data.visitCount ?? 1} 次
                </div>
              </div>
            `;
          }
          const code = String(p.name ?? '');
          const summary = summaryMapRef.current.get(code);
          if (!summary) return '';
          if (summary.status !== 'visited') {
            return `
              <div>
                <div style="font-size:14px;font-weight:700;color:#0f172a;">${escapeHtml(summary.name)}</div>
                <div style="margin-top:4px;color:#94a3b8;font-size:11px;">尚未点亮 · 点击地图即可录入足迹</div>
              </div>
            `;
          }
          const recent = summary.directRecords.slice(0, 3);
          const dateLines = recent
            .map(
              (record) =>
                `<div style="display:flex;align-items:center;gap:6px;margin-top:4px;color:#334155;">
                  <span style="width:7px;height:7px;border-radius:50%;background:${escapeHtml(record.color)};flex-shrink:0;"></span>
                  <span>${escapeHtml(formatVisitDateRange(record))}</span>
                  <span style="color:#64748b;">· ${escapeHtml(record.cityName)}</span>
                </div>`
            )
            .join('');
          const extraCount =
            summary.directRecords.length > 3
              ? `<div style="margin-top:4px;color:#64748b;font-size:11px;">另有 ${summary.directRecords.length - 3} 条出行记录...</div>`
              : '';
          const cityDots = summary.syncedCities
            .slice(0, 6)
            .map(
              (city) =>
                `<span style="display:inline-flex;align-items:center;gap:4px;margin:3px 8px 0 0;">
                  <span style="width:7px;height:7px;border-radius:50%;background:${escapeHtml(city.color)};"></span>
                  ${escapeHtml(city.name)}
                </span>`
            )
            .join('');
          return `
            <div>
              <div style="font-size:14px;font-weight:700;color:#0f172a;">${escapeHtml(summary.name)}</div>
              <div style="margin-top:4px;font-size:11px;color:#059669;font-weight:600;">已到访 ${summary.directRecords.length} 次</div>
              ${dateLines}
              ${extraCount}
              <div style="margin-top:6px;padding-top:6px;border-top:1px solid #f1f5f9;color:#475569;font-size:11px;">已点亮城市（${summary.syncedCities.length}）${summary.syncedCities.length > 6 ? '，另有更多' : ''}<div>${cityDots}</div></div>
            </div>
          `;
        },
      },
      geo: {
        id: 'travel-geo',
        map: 'world_countries',
        nameProperty: 'code',
        roam: true,
        selectedMode: false,
        scaleLimit: { min: 0.7, max: 16 },
        layoutCenter: ['50%', '53%'],
        layoutSize: '118%',
        center: DEFAULT_CENTER,
        zoom: DEFAULT_ZOOM,
        itemStyle: {
          areaColor: '#ffffff',
          borderColor: '#94a3b8',
          borderWidth: 0.8,
        },
        label: { show: false },
        regions: seriesData as echarts.GeoComponentOption['regions'],
      },
      series: showCityDots
        ? [
            {
              id: 'city-dots',
              name: '已点亮城市',
              type: 'scatter',
              coordinateSystem: 'geo',
              geoIndex: 0,
              z: 10,
              symbol: 'circle',
              cursor: 'pointer',
              data: cityMarkers.map((marker) => ({
                name: marker.code,
                value: marker.center,
                cityName: marker.name,
                countryName: marker.countryName,
                visitCount: marker.count,
                symbolSize: selectedCityCode === marker.code ? 9 : 6,
                itemStyle: {
                  color: marker.color,
                  borderColor: selectedCityCode === marker.code ? '#0f172a' : '#ffffff',
                  borderWidth: selectedCityCode === marker.code ? 1.4 : 1,
                  shadowBlur: 2,
                  shadowColor: 'rgba(15, 23, 42, 0.18)',
                },
              })),
              emphasis: { scale: 1.35 },
            },
          ]
        : [],
    };

    const current = chart.getOption() as { geo?: Array<{ center?: number[]; zoom?: number }> } | undefined;
    const currentZoom = current?.geo?.[0]?.zoom;
    const currentCenter = current?.geo?.[0]?.center;
    if (typeof currentZoom === 'number' && option.geo && !Array.isArray(option.geo)) {
      option.geo.zoom = currentZoom;
      if (Array.isArray(currentCenter)) {
        option.geo.center = currentCenter as [number, number];
      }
    }

    chart.setOption(option, { replaceMerge: ['series'] });
  }, [showLabels, showCityDots, summaryMap, selectedRegion, countries.length, cityMarkers, chinaCities]);

  useImperativeHandle(
    ref,
    () => ({
      zoomIn: () => {
        const chart = chartRef.current;
        if (!chart) return;
        const opt = chart.getOption() as { geo?: Array<{ zoom?: number }> };
        const zoom = Math.min(16, (opt.geo?.[0]?.zoom ?? DEFAULT_ZOOM) * 1.35);
        chart.setOption({ geo: [{ id: 'travel-geo', zoom }] });
      },
      zoomOut: () => {
        const chart = chartRef.current;
        if (!chart) return;
        const opt = chart.getOption() as { geo?: Array<{ zoom?: number }> };
        const zoom = Math.max(0.7, (opt.geo?.[0]?.zoom ?? DEFAULT_ZOOM) / 1.35);
        chart.setOption({ geo: [{ id: 'travel-geo', zoom }] });
      },
      resetView: () => {
        const chart = chartRef.current;
        if (!chart) return;
        chart.setOption({ geo: [{ id: 'travel-geo', zoom: DEFAULT_ZOOM, center: DEFAULT_CENTER }] });
      },
      focusRegion: (center, zoom = 3.2) => {
        const chart = chartRef.current;
        if (!chart) return;
        chart.setOption({ geo: [{ id: 'travel-geo', zoom, center }] });
      },
      exportPng: (fileName) => {
        const chart = chartRef.current;
        if (!chart) return;
        const url = chart.getDataURL({
          type: 'png',
          pixelRatio: 2,
          backgroundColor: '#eef3f8',
        });
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName ?? `world-travel-map-${new Date().toISOString().slice(0, 10)}.png`;
        a.click();
      },
    }),
    []
  );

  return <div ref={containerRef} className="china-map-canvas" />;
});
