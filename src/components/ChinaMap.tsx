import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import * as echarts from 'echarts';
import type {
  CityInfo,
  ColorStrategy,
  MapLevel,
  ProvinceInfo,
  SelectedRegion,
  TravelRecord,
} from '../types';
import {
  darkenHex,
  getFrequencyColor,
  pickSyncedProvinceColor,
  type CityColorSource,
} from '../constants/colors';
import { formatVisitDateRange, sortRecordsByDateDesc } from '../utils/date';

export interface ChinaMapHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  resetView: () => void;
  focusRegion: (center: [number, number], zoom?: number) => void;
  exportPng: (fileName?: string) => void;
}

interface ChinaMapProps {
  mapLevel: MapLevel;
  colorStrategy: ColorStrategy;
  showLabels: boolean;
  provincesGeo: unknown;
  citiesGeo: unknown;
  regions: ProvinceInfo[];
  records: TravelRecord[];
  selectedRegion: SelectedRegion | null;
  onSelectRegion: (region: SelectedRegion) => void;
}

interface RegionVisualSummary {
  code: string;
  name: string;
  shortName: string;
  provinceCode: string;
  provinceName: string;
  center: [number, number] | null;
  status: 'visited' | 'unvisited';
  directRecords: TravelRecord[];
  visitedCityNames: string[];
  syncedCities: CityColorSource[];
  fillColor: string;
  hoverColor: string;
}

const DEFAULT_CENTER: [number, number] = [104.2, 35.8];
const DEFAULT_ZOOM = 1.22;

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const ChinaMap = forwardRef<ChinaMapHandle, ChinaMapProps>(function ChinaMap(
  {
    mapLevel,
    colorStrategy,
    showLabels,
    provincesGeo,
    citiesGeo,
    regions,
    records,
    selectedRegion,
    onSelectRegion,
  },
  ref
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const prevMapLevelRef = useRef<MapLevel | null>(null);
  const mapLevelRef = useRef<MapLevel>(mapLevel);
  mapLevelRef.current = mapLevel;
  const onSelectRegionRef = useRef(onSelectRegion);
  onSelectRegionRef.current = onSelectRegion;

  const { cityMap, allCities } = useMemo(() => {
    const cMap = new Map<string, CityInfo>();
    const cities: CityInfo[] = [];
    for (const p of regions) {
      for (const c of p.cities) {
        cMap.set(c.code, c);
        cities.push(c);
      }
    }
    return { cityMap: cMap, allCities: cities };
  }, [regions]);

  const summaryMap = useMemo(() => {
    const sorted = sortRecordsByDateDesc(records);
    const map = new Map<string, RegionVisualSummary>();

    if (mapLevel === 'province') {
      const byProv = new Map<string, TravelRecord[]>();
      for (const r of sorted) {
        const list = byProv.get(r.provinceCode);
        if (list) list.push(r);
        else byProv.set(r.provinceCode, [r]);
      }

      for (const prov of regions) {
        const provRecs = byProv.get(prov.code) ?? [];
        const cityByCode = new Map<string, CityColorSource>();

        // Records are newest-first, so the first city hit is that city's latest color.
        for (const r of provRecs) {
          if (!cityByCode.has(r.cityCode)) {
            cityByCode.set(r.cityCode, {
              name: r.cityName,
              color: r.color,
              visitDate: r.visitDate,
            });
          }
        }

        const syncedCities = Array.from(cityByCode.values());
        const visited = provRecs.length > 0;
        let fillColor = '#ffffff';
        let hoverColor = '#e2e8f0';
        if (visited) {
          const syncedColor = pickSyncedProvinceColor(syncedCities);
          fillColor =
            colorStrategy === 'frequency'
              ? getFrequencyColor(provRecs.length)
              : syncedColor || provRecs[0].color;
          hoverColor = darkenHex(fillColor, 0.14);
        }

        map.set(prov.code, {
          code: prov.code,
          name: prov.name,
          shortName: prov.shortName,
          provinceCode: prov.code,
          provinceName: prov.name,
          center: prov.center,
          status: visited ? 'visited' : 'unvisited',
          directRecords: provRecs,
          visitedCityNames: syncedCities.map((c) => c.name),
          syncedCities,
          fillColor,
          hoverColor,
        });
      }
    } else {
      const byCity = new Map<string, TravelRecord[]>();

      for (const r of sorted) {
        const list = byCity.get(r.cityCode);
        if (list) list.push(r);
        else byCity.set(r.cityCode, [r]);
      }

      for (const city of allCities) {
        const directRecs = byCity.get(city.code) ?? [];
        const visited = directRecs.length > 0;
        let fillColor = '#ffffff';
        let hoverColor = '#e2e8f0';

        if (visited) {
          fillColor =
            colorStrategy === 'frequency'
              ? getFrequencyColor(directRecs.length)
              : directRecs[0].color;
          hoverColor = darkenHex(fillColor, 0.14);
        }

        map.set(city.code, {
          code: city.code,
          name: city.name,
          shortName: city.shortName,
          provinceCode: city.provinceCode,
          provinceName: city.provinceName,
          center: city.center,
          status: visited ? 'visited' : 'unvisited',
          directRecords: directRecs,
          visitedCityNames: [],
          syncedCities: [],
          fillColor,
          hoverColor,
        });
      }
    }

    return map;
  }, [mapLevel, colorStrategy, regions, allCities, records]);

  const summaryMapRef = useRef(summaryMap);
  summaryMapRef.current = summaryMap;

  // Register maps & initialize ECharts instance once
  useEffect(() => {
    if (!containerRef.current || !provincesGeo || !citiesGeo) return;

    if (!echarts.getMap('china_provinces')) {
      echarts.registerMap('china_provinces', provincesGeo as Parameters<typeof echarts.registerMap>[1]);
    }
    if (!echarts.getMap('china_cities')) {
      echarts.registerMap('china_cities', citiesGeo as Parameters<typeof echarts.registerMap>[1]);
    }

    const chart = echarts.init(containerRef.current, undefined, { renderer: 'canvas' });
    chartRef.current = chart;

    chart.on('click', (params) => {
      const code = String(params.name ?? '');
      if (!code || code === '100000_JD') return;
      const summary = summaryMapRef.current.get(code);
      if (!summary) return;
      const isProvMode = mapLevelRef.current === 'province';
      onSelectRegionRef.current({
        level: isProvMode ? 'province' : 'city',
        code: summary.code,
        name: summary.name,
        provinceCode: summary.provinceCode,
        provinceName: summary.provinceName,
        center: summary.center,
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
      prevMapLevelRef.current = null;
    };
  }, [provincesGeo, citiesGeo]);

  // Update map option when data or display mode changes
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || regions.length === 0) return;

    const mapChanged = prevMapLevelRef.current !== mapLevel;
    prevMapLevelRef.current = mapLevel;

    const mapName = mapLevel === 'province' ? 'china_provinces' : 'china_cities';

    const selectedCode =
      selectedRegion == null
        ? null
        : mapLevel === 'province'
          ? selectedRegion.provinceCode
          : selectedRegion.level === 'city'
            ? selectedRegion.code
            : null;

    const seriesData: Record<string, unknown>[] = [];

    for (const summary of summaryMap.values()) {
      const isSelected = selectedCode === summary.code;
      const isCityMode = mapLevel === 'city';

      const shouldShowLabel = showLabels
        ? isCityMode
          ? summary.status === 'visited' || isSelected
          : true
        : isSelected;

      seriesData.push({
        name: summary.code,
        value: summary.directRecords.length,
        itemStyle: {
          areaColor: summary.fillColor,
          borderColor: isSelected
            ? '#0f172a'
            : summary.status === 'visited'
              ? '#ffffff'
              : isCityMode
                ? '#cbd5e1'
                : '#94a3b8',
          borderWidth: isSelected ? 2.1 : isCityMode ? 0.65 : 0.9,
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
            fontSize: isCityMode ? 11 : 12,
            textBorderColor: '#ffffff',
            textBorderWidth: 2.5,
          },
        },
        label: {
          show: shouldShowLabel,
          formatter: () => summary.shortName,
          color: summary.status === 'visited' ? '#0f172a' : '#475569',
          fontWeight: summary.status === 'visited' || isSelected ? 600 : 400,
          fontSize: isCityMode ? 10 : 10.5,
          textBorderColor: 'rgba(255,255,255,0.92)',
          textBorderWidth: 2.2,
        },
      });
    }

    // Auxiliary ten-dash line feature: non-interactive subtle border
    seriesData.push({
      name: '100000_JD',
      value: 0,
      silent: true,
      itemStyle: {
        areaColor: 'transparent',
        borderColor: '#94a3b8',
        borderWidth: 1.1,
      },
      emphasis: {
        disabled: true,
      },
      label: {
        show: false,
      },
      tooltip: {
        show: false,
      },
    });

    const seriesConfig: Record<string, unknown> = {
      id: 'travel-map',
      name: '旅行足迹',
      type: 'map',
      map: mapName,
      nameProperty: 'code',
      roam: true,
      scaleLimit: { min: 0.85, max: 14 },
      selectedMode: false,
      layoutCenter: ['50%', '53%'],
      layoutSize: '96%',
      labelLayout: {
        hideOverlap: true,
      },
      itemStyle: {
        areaColor: '#ffffff',
        borderColor: mapLevel === 'city' ? '#cbd5e1' : '#94a3b8',
        borderWidth: mapLevel === 'city' ? 0.65 : 0.9,
      },
      data: seriesData,
    };

    if (mapChanged) {
      seriesConfig.center = DEFAULT_CENTER;
      seriesConfig.zoom = DEFAULT_ZOOM;
    }

    const option: echarts.EChartsOption = {
      animationDurationUpdate: 280,
      tooltip: {
        trigger: 'item',
        confine: true,
        backgroundColor: 'rgba(255, 255, 255, 0.97)',
        borderColor: '#e2e8f0',
        borderWidth: 1,
        padding: [10, 14],
        textStyle: {
          color: '#0f172a',
          fontSize: 12,
        },
        extraCssText:
          'box-shadow: 0 10px 28px rgba(15, 23, 42, 0.12); border-radius: 10px; max-width: 280px; white-space: normal;',
        formatter: (params: unknown) => {
          const p = params as { name?: string };
          const code = String(p.name ?? '');
          if (!code || code === '100000_JD') return '';
          const s = summaryMapRef.current.get(code);
          if (!s) return '';

          const subtitle =
            mapLevel === 'city' && s.provinceName !== s.name
              ? `<span style="color:#64748b;font-weight:400;margin-left:6px;">${escapeHtml(s.provinceName)}</span>`
              : '';

          let body = '';
          if (s.status === 'visited') {
            const recent = s.directRecords.slice(0, 3);
            const dateLines = recent
              .map(
                (r) =>
                  `<div style="display:flex;align-items:center;gap:6px;margin-top:4px;color:#334155;">
                    <span style="width:7px;height:7px;border-radius:50%;background:${escapeHtml(r.color)};flex-shrink:0;"></span>
                    <span>${escapeHtml(formatVisitDateRange(r))}</span>
                    ${
                      mapLevel === 'province' && r.cityName
                        ? `<span style="color:#64748b;">· ${escapeHtml(r.cityName)}</span>`
                        : ''
                    }
                  </div>`
              )
              .join('');

            const extraCount =
              s.directRecords.length > 3
                ? `<div style="margin-top:4px;color:#64748b;font-size:11px;">另有 ${s.directRecords.length - 3} 条出行记录...</div>`
                : '';

            const cityDots = s.syncedCities
              .slice(0, 6)
              .map(
                (c) =>
                  `<span style="display:inline-flex;align-items:center;gap:4px;margin:3px 8px 0 0;">
                    <span style="width:7px;height:7px;border-radius:50%;background:${escapeHtml(c.color)};"></span>
                    ${escapeHtml(c.name)}
                  </span>`
              )
              .join('');
            const citiesSummary =
              mapLevel === 'province' && s.syncedCities.length > 0
                ? `<div style="margin-top:6px;padding-top:6px;border-top:1px solid #f1f5f9;color:#475569;font-size:11px;">已按所属城市同步标色（${s.syncedCities.length}）${s.syncedCities.length > 6 ? '，另有更多' : ''}<div>${cityDots}</div></div>`
                : '';

            body = `
              <div style="margin-top:4px;font-size:11px;color:#059669;font-weight:600;">已到访 ${s.directRecords.length} 次</div>
              ${dateLines}
              ${extraCount}
              ${citiesSummary}
            `;
          } else {
            body = `<div style="margin-top:4px;color:#94a3b8;font-size:11px;">尚未点亮 · 点击地图即可录入足迹</div>`;
          }

          return `
            <div>
              <div style="font-size:14px;font-weight:700;color:#0f172a;">${escapeHtml(s.name)}${subtitle}</div>
              ${body}
            </div>
          `;
        },
      },
      series: [seriesConfig as echarts.SeriesOption],
    };

    chart.setOption(option, mapChanged);
  }, [mapLevel, showLabels, summaryMap, selectedRegion, regions.length, cityMap]);

  useImperativeHandle(
    ref,
    () => ({
      zoomIn: () => {
        const chart = chartRef.current;
        if (!chart) return;
        const opt = chart.getOption() as { series?: Array<{ zoom?: number }> };
        const currentZoom = opt.series?.[0]?.zoom ?? DEFAULT_ZOOM;
        chart.setOption({
          series: [{ id: 'travel-map', zoom: Math.min(12, currentZoom * 1.35) }],
        });
      },
      zoomOut: () => {
        const chart = chartRef.current;
        if (!chart) return;
        const opt = chart.getOption() as { series?: Array<{ zoom?: number }> };
        const currentZoom = opt.series?.[0]?.zoom ?? DEFAULT_ZOOM;
        chart.setOption({
          series: [{ id: 'travel-map', zoom: Math.max(0.85, currentZoom / 1.35) }],
        });
      },
      resetView: () => {
        const chart = chartRef.current;
        if (!chart) return;
        chart.setOption({
          series: [{ id: 'travel-map', center: DEFAULT_CENTER, zoom: DEFAULT_ZOOM }],
        });
      },
      focusRegion: (center: [number, number], zoom = 3.2) => {
        const chart = chartRef.current;
        if (!chart) return;
        chart.setOption({
          series: [{ id: 'travel-map', center, zoom }],
        });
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
        a.download = fileName ?? `china-travel-map-${new Date().toISOString().slice(0, 10)}.png`;
        a.click();
      },
    }),
    []
  );

  return <div ref={containerRef} className="china-map-canvas" />;
});
