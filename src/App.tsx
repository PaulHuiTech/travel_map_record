import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Download,
  Flame,
  History,
  Layers,
  Map as MapIcon,
  Minus,
  Palette,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  PlusCircle,
  RotateCcw,
  Sparkles,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  CityInfo,
  ColorStrategy,
  MapLevel,
  ProvinceInfo,
  SelectedRegion,
  TravelRecord,
} from './types';
import { ChinaMap, type ChinaMapHandle } from './components/ChinaMap';
import { RecordForm } from './components/RecordForm';
import { RegionDetail } from './components/RegionDetail';
import { RecordList } from './components/RecordList';
import { FREQUENCY_STEPS } from './constants/colors';
import { getRecordYear } from './utils/date';
import { AuthScreen } from './components/AuthScreen';
import {
  ApiError,
  fetchMe,
  fetchRecords,
  logoutAccount,
  saveRecordsRemote,
  type AuthUser,
} from './utils/api';
import {
  clearLegacyRecords,
  createSampleRecords,
  dismissLegacyFor,
  exportRecordsToJson,
  isLegacyDismissed,
  loadRecords,
  parseImportedRecords,
} from './utils/storage';

type SidebarTab = 'record' | 'timeline';

export function App() {
  const mapRef = useRef<ChinaMapHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const skipNextSave = useRef(true);

  // GeoJSON & region catalog
  const [provincesGeo, setProvincesGeo] = useState<unknown>(null);
  const [citiesGeo, setCitiesGeo] = useState<unknown>(null);
  const [regions, setRegions] = useState<ProvinceInfo[]>([]);
  const [loadingMap, setLoadingMap] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [authState, setAuthState] = useState<'loading' | 'guest' | 'ready'>('loading');
  const [bootError, setBootError] = useState<string | null>(null);
  const [recordsReady, setRecordsReady] = useState(false);
  const [legacyCount, setLegacyCount] = useState(0);
  const [records, setRecords] = useState<TravelRecord[]>([]);

  // Map view settings
  const [mapLevel, setMapLevel] = useState<MapLevel>('province');
  const [colorStrategy, setColorStrategy] = useState<ColorStrategy>('custom');
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [yearFilter, setYearFilter] = useState<string>('all');

  // UI state
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<SidebarTab>('record');
  const [selectedRegion, setSelectedRegion] = useState<SelectedRegion | null>(null);
  const [editingRecord, setEditingRecord] = useState<TravelRecord | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const enterAccount = useCallback(async (nextUser: AuthUser) => {
    skipNextSave.current = true;
    setRecordsReady(false);
    setUser(nextUser);
    const nextRecords = await fetchRecords();
    setRecords(nextRecords);
    setSelectedRegion(null);
    setEditingRecord(null);
    setYearFilter('all');
    const legacy = loadRecords();
    setLegacyCount(!isLegacyDismissed(nextUser.id) && legacy.length > 0 ? legacy.length : 0);
    setAuthState('ready');
    setRecordsReady(true);
  }, []);

  const refreshSession = useCallback(async () => {
    setAuthState('loading');
    setBootError(null);
    try {
      const me = await fetchMe();
      if (!me) {
        setUser(null);
        setRecords([]);
        setRecordsReady(false);
        setAuthState('guest');
        return;
      }
      await enterAccount(me);
    } catch (err) {
      setUser(null);
      setRecordsReady(false);
      setBootError(
        err instanceof ApiError && err.status === 0
          ? err.message
          : '账号服务没有响应，请重新运行「一键启动」。'
      );
      setAuthState('guest');
    }
  }, [enterAccount]);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  useEffect(() => {
    if (!recordsReady || !user) return;
    if (skipNextSave.current) {
      skipNextSave.current = false;
      return;
    }
    const timer = setTimeout(() => {
      saveRecordsRemote(records).catch((err) => {
        const message = err instanceof Error ? err.message : '足迹保存失败';
        showToast(message);
        if (err instanceof ApiError && err.status === 401) {
          setRecordsReady(false);
          setUser(null);
          setAuthState('guest');
        }
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [records, recordsReady, user, showToast]);

  // Load local bundled GeoJSON & region metadata
  useEffect(() => {
    let cancelled = false;
    async function loadAll() {
      try {
        const [pRes, cRes, rRes] = await Promise.all([
          fetch('/data/china-provinces.json'),
          fetch('/data/china-cities.json'),
          fetch('/data/regions.json'),
        ]);
        if (!pRes.ok || !cRes.ok || !rRes.ok) {
          throw new Error('地图数据加载失败，请确认 public/data 文件完整');
        }
        const [pJson, cJson, rJson] = await Promise.all([
          pRes.json(),
          cRes.json(),
          rRes.json(),
        ]);
        if (!cancelled) {
          setProvincesGeo(pJson);
          setCitiesGeo(cJson);
          setRegions(rJson);
          setLoadingMap(false);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : '地图数据加载失败');
          setLoadingMap(false);
        }
      }
    }
    loadAll();
    return () => {
      cancelled = true;
    };
  }, []);

  const { provinceMap, cityMap, totalCities } = useMemo(() => {
    const pMap = new Map<string, ProvinceInfo>();
    const cMap = new Map<string, CityInfo>();
    let count = 0;
    for (const p of regions) {
      pMap.set(p.code, p);
      for (const c of p.cities) {
        cMap.set(c.code, c);
        count += 1;
      }
    }
    return { provinceMap: pMap, cityMap: cMap, totalCities: count };
  }, [regions]);

  const availableYears = useMemo(() => {
    const set = new Set<string>();
    for (const r of records) {
      const y = getRecordYear(r);
      if (/^\d{4}$/.test(y)) set.add(y);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [records]);

  // Reset year filter if selected year no longer exists
  useEffect(() => {
    if (yearFilter !== 'all' && !availableYears.includes(yearFilter)) {
      setYearFilter('all');
    }
  }, [yearFilter, availableYears]);

  const filteredRecords = useMemo(() => {
    if (yearFilter === 'all') return records;
    return records.filter((r) => getRecordYear(r) === yearFilter);
  }, [records, yearFilter]);

  const stats = useMemo(() => {
    const provSet = new Set<string>();
    const citySet = new Set<string>();
    for (const r of filteredRecords) {
      provSet.add(r.provinceCode);
      citySet.add(r.cityCode);
    }
    return {
      visitedProvinces: provSet.size,
      totalProvinces: regions.length || 34,
      visitedCities: citySet.size,
      totalCities: totalCities || 370,
      tripCount: filteredRecords.length,
    };
  }, [filteredRecords, regions.length, totalCities]);

  const handleSelectRegion = useCallback((region: SelectedRegion) => {
    setSelectedRegion(region);
    setEditingRecord(null);
    setActiveTab('record');
    setSidebarOpen(true);
  }, []);

  const handleSaveRecord = useCallback(
    (payload: Omit<TravelRecord, 'id' | 'createdAt'>, editingId?: string) => {
      if (editingId) {
        setRecords((prev) =>
          prev.map((r) => (r.id === editingId ? { ...r, ...payload } : r))
        );
        setEditingRecord(null);
        showToast(`已更新 ${payload.cityName || payload.provinceName} 的出行记录`);
      } else {
        const newRec: TravelRecord = {
          ...payload,
          id:
            typeof crypto !== 'undefined' && 'randomUUID' in crypto
              ? crypto.randomUUID()
              : `rec-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          createdAt: Date.now(),
        };
        setRecords((prev) => [newRec, ...prev]);
        showToast(`已点亮 ${payload.cityName || payload.provinceName}`);

        const prov = provinceMap.get(payload.provinceCode);
        const city = cityMap.get(payload.cityCode);
        if (mapLevel === 'province') {
          setSelectedRegion({
            level: 'province',
            code: payload.provinceCode,
            name: payload.provinceName,
            provinceCode: payload.provinceCode,
            provinceName: payload.provinceName,
            center: prov?.center ?? null,
          });
        } else {
          setSelectedRegion({
            level: 'city',
            code: city?.code ?? payload.cityCode,
            name: city?.name ?? payload.cityName,
            provinceCode: payload.provinceCode,
            provinceName: payload.provinceName,
            center: city?.center ?? prov?.center ?? null,
          });
        }
      }
    },
    [mapLevel, provinceMap, cityMap, showToast]
  );

  const handleDeleteRecord = useCallback(
    (id: string) => {
      setRecords((prev) => prev.filter((r) => r.id !== id));
      if (editingRecord?.id === id) {
        setEditingRecord(null);
      }
      showToast('已删除该条出行记录');
    },
    [editingRecord, showToast]
  );

  const handleEditRecord = useCallback((record: TravelRecord) => {
    setEditingRecord(record);
    setActiveTab('record');
    setSidebarOpen(true);
  }, []);

  const handleLocateRecord = useCallback(
    (record: TravelRecord) => {
      const prov = provinceMap.get(record.provinceCode);
      const city = cityMap.get(record.cityCode);
      const center = city?.center ?? prov?.center ?? null;

      const levelChanged = mapLevel !== 'city';
      if (levelChanged) {
        setMapLevel('city');
      }

      setSelectedRegion({
        level: 'city',
        code: city?.code ?? record.cityCode,
        name: city?.name ?? record.cityName,
        provinceCode: record.provinceCode,
        provinceName: record.provinceName,
        center,
      });

      if (center) {
        const focusZoom = 4.2;
        if (levelChanged) {
          setTimeout(() => mapRef.current?.focusRegion(center, focusZoom), 120);
        } else {
          mapRef.current?.focusRegion(center, focusZoom);
        }
      }
    },
    [mapLevel, provinceMap, cityMap]
  );

  const handleSwitchToCityForSelectedProvince = useCallback(() => {
    if (!selectedRegion) return;
    const prov = provinceMap.get(selectedRegion.provinceCode);
    setMapLevel('city');
    if (prov?.center) {
      setTimeout(() => mapRef.current?.focusRegion(prov.center!, 3.2), 120);
    }
  }, [selectedRegion, provinceMap]);

  const handleLoadSamples = useCallback(() => {
    const samples = createSampleRecords();
    setRecords(samples);
    setYearFilter('all');
    showToast(`已加载 ${samples.length} 条示例足迹`);
  }, [showToast]);

  const handleImportFile = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const imported = parseImportedRecords(text);
        setRecords((prev) => {
          const existingIds = new Set(prev.map((r) => r.id));
          const merged = [...prev];
          for (const rec of imported) {
            if (!existingIds.has(rec.id)) {
              merged.push(rec);
            }
          }
          return merged;
        });
        showToast(`成功导入 ${imported.length} 条足迹记录`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : '导入失败，请检查 JSON 文件');
      } finally {
        e.target.value = '';
      }
    },
    [showToast]
  );

  const handleLogout = useCallback(async () => {
    setRecordsReady(false);
    setLegacyCount(0);
    setSelectedRegion(null);
    setEditingRecord(null);
    try {
      await logoutAccount();
    } catch {
      // Clearing the local session is enough if the request fails.
    }
    setUser(null);
    setRecords([]);
    setAuthState('guest');
  }, []);

  const handleImportLegacy = useCallback(() => {
    const legacy = loadRecords();
    if (legacy.length === 0) {
      setLegacyCount(0);
      return;
    }
    setRecords((prev) => {
      const ids = new Set(prev.map((record) => record.id));
      return [...prev, ...legacy.filter((record) => !ids.has(record.id))];
    });
    clearLegacyRecords();
    setLegacyCount(0);
    showToast(`已导入 ${legacy.length} 条足迹到当前账号`);
  }, [showToast]);

  const handleDismissLegacy = useCallback(() => {
    if (user) dismissLegacyFor(user.id);
    setLegacyCount(0);
  }, [user]);

  const handleClearAll = useCallback(() => {
    if (records.length === 0) return;
    if (window.confirm(`确定要清空全部 ${records.length} 条旅行足迹记录吗？此操作无法撤销。`)) {
      setRecords([]);
      setSelectedRegion(null);
      setEditingRecord(null);
      showToast('已清空全部记录');
    }
  }, [records.length, showToast]);

  if (authState === 'loading') {
    return (
      <div className="auth-screen">
        <div className="auth-card auth-card-status">
          <div className="spinner" />
          <p>正在确认登录状态...</p>
        </div>
      </div>
    );
  }

  if (authState !== 'ready' || !user) {
    return (
      <AuthScreen
        bootError={bootError}
        onRetry={() => {
          void refreshSession();
        }}
        onAuthed={async (nextUser) => {
          setBootError(null);
          await enterAccount(nextUser);
        }}
      />
    );
  }

  return (
    <div className="app-shell">
      {/* Main Map Area */}
      <main className="map-stage">
        {/* Top Floating Header */}
        <header className="floating-topbar">
          <div className="brand-block">
            <div className="brand-logo">
              <MapIcon size={18} />
            </div>
            <div>
              <h1 className="brand-title">行迹</h1>
              <span className="brand-subtitle">中国旅行足迹地图</span>
            </div>
          </div>

          <div className="mode-switcher" role="tablist" aria-label="标色级别切换">
            <button
              type="button"
              role="tab"
              aria-selected={mapLevel === 'province'}
              className={`mode-btn ${mapLevel === 'province' ? 'active' : ''}`}
              onClick={() => {
                setMapLevel('province');
                if (selectedRegion?.level === 'city') {
                  const p = provinceMap.get(selectedRegion.provinceCode);
                  if (p) {
                    setSelectedRegion({
                      level: 'province',
                      code: p.code,
                      name: p.name,
                      provinceCode: p.code,
                      provinceName: p.name,
                      center: p.center,
                    });
                  }
                }
              }}
            >
              <Layers size={14} />
              <span>按省标色</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mapLevel === 'city'}
              className={`mode-btn ${mapLevel === 'city' ? 'active' : ''}`}
              onClick={() => setMapLevel('city')}
            >
              <Layers size={14} />
              <span>按市标色</span>
            </button>
          </div>

          <div className="stats-group">
            <div className="stat-pill">
              <span className="stat-label">已点亮省</span>
              <span className="stat-value">
                {stats.visitedProvinces}
                <small>/{stats.totalProvinces}</small>
              </span>
            </div>
            <div className="stat-pill">
              <span className="stat-label">已点亮市</span>
              <span className="stat-value">
                {stats.visitedCities}
                <small>/{stats.totalCities}</small>
              </span>
            </div>
            <div className="stat-pill">
              <span className="stat-label">行程</span>
              <span className="stat-value">
                {stats.tripCount}
                <small>次</small>
              </span>
            </div>
          </div>

          <div className="user-chip" title={user.username}>
            <span className="user-avatar">{user.displayName.slice(0, 1)}</span>
            <span className="user-name">{user.displayName}</span>
            <button type="button" className="user-logout" onClick={() => void handleLogout()}>
              退出
            </button>
          </div>

          <button
            type="button"
            className="sidebar-toggle-btn"
            onClick={() => setSidebarOpen((v) => !v)}
            title={sidebarOpen ? '收起侧边栏' : '展开侧边栏'}
          >
            {sidebarOpen ? <PanelRightClose size={18} /> : <PanelRightOpen size={18} />}
          </button>
        </header>

        {/* Toast Notification */}
        {toast && <div className="floating-toast">{toast}</div>}

        {legacyCount > 0 && (
          <div className="legacy-banner">
            <p>发现分账号前保存在本机的 {legacyCount} 条足迹，可以导入到「{user.displayName}」。</p>
            <div className="legacy-actions">
              <button type="button" className="btn-primary" onClick={handleImportLegacy}>
                导入到当前账号
              </button>
              <button type="button" className="btn-secondary" onClick={handleDismissLegacy}>
                暂不导入
              </button>
            </div>
          </div>
        )}

        {/* Interactive China Map Canvas */}
        {loadingMap ? (
          <div className="map-status-overlay">
            <div className="spinner" />
            <p>正在加载中国省市地图数据...</p>
          </div>
        ) : loadError ? (
          <div className="map-status-overlay error">
            <p>{loadError}</p>
          </div>
        ) : (
          <ChinaMap
            ref={mapRef}
            mapLevel={mapLevel}
            colorStrategy={colorStrategy}
            showLabels={showLabels}
            provincesGeo={provincesGeo}
            citiesGeo={citiesGeo}
            regions={regions}
            records={filteredRecords}
            selectedRegion={selectedRegion}
            onSelectRegion={handleSelectRegion}
          />
        )}

        {/* Bottom-Left Floating Legend & Year Filter */}
        <div className="floating-legend">
          {availableYears.length > 0 && (
            <div className="legend-row year-filter-row">
              <span className="legend-title">年份</span>
              <div className="year-chips">
                <button
                  type="button"
                  className={`year-chip ${yearFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setYearFilter('all')}
                >
                  全部
                </button>
                {availableYears.map((y) => (
                  <button
                    key={y}
                    type="button"
                    className={`year-chip ${yearFilter === y ? 'active' : ''}`}
                    onClick={() => setYearFilter(y)}
                  >
                    {y}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="legend-row strategy-row">
            <span className="legend-title">着色</span>
            <div className="strategy-pills">
              <button
                type="button"
                className={`strategy-pill ${colorStrategy === 'custom' ? 'active' : ''}`}
                onClick={() => setColorStrategy('custom')}
              >
                <Palette size={12} />
                <span>自选标色</span>
              </button>
              <button
                type="button"
                className={`strategy-pill ${colorStrategy === 'frequency' ? 'active' : ''}`}
                onClick={() => setColorStrategy('frequency')}
              >
                <Flame size={12} />
                <span>到访频次</span>
              </button>
            </div>
          </div>

          {colorStrategy === 'frequency' ? (
            <div className="freq-legend">
              {FREQUENCY_STEPS.map((step) => (
                <span key={step.label} className="freq-item">
                  <i style={{ backgroundColor: step.color }} />
                  {step.label}
                </span>
              ))}
            </div>
          ) : (
            <div className="legend-desc">
              <span className="legend-dot-item">
                <i style={{ backgroundColor: '#10b981' }} />
                已点亮地点
              </span>
              <span className="legend-dot-item">
                <i style={{ backgroundColor: '#ffffff', border: '1px solid #cbd5e1' }} />
                未到访
              </span>
            </div>
          )}

          {mapLevel === 'province' && colorStrategy === 'custom' && (
            <div className="legend-sync-note">省的颜色会按下属已点亮城市自动同步</div>
          )}
        </div>

        {/* Bottom-Right Map Toolbar */}
        <div className="floating-map-controls">
          <button
            type="button"
            className="map-ctrl-btn"
            onClick={() => mapRef.current?.zoomIn()}
            title="放大地图"
          >
            <Plus size={16} />
          </button>
          <button
            type="button"
            className="map-ctrl-btn"
            onClick={() => mapRef.current?.zoomOut()}
            title="缩小地图"
          >
            <Minus size={16} />
          </button>
          <button
            type="button"
            className="map-ctrl-btn"
            onClick={() => mapRef.current?.resetView()}
            title="重置全国视角"
          >
            <RotateCcw size={15} />
          </button>
          <div className="ctrl-divider" />
          <button
            type="button"
            className={`map-ctrl-btn ${showLabels ? 'active' : ''}`}
            onClick={() => setShowLabels((v) => !v)}
            title={showLabels ? '隐藏地名标签' : '显示地名标签'}
          >
            <Tag size={15} />
          </button>
          <button
            type="button"
            className="map-ctrl-btn"
            onClick={() => {
              mapRef.current?.exportPng(
                `行迹足迹-${mapLevel === 'province' ? '省级' : '市级'}-${new Date().toISOString().slice(0, 10)}.png`
              );
              showToast('足迹地图已导出为 PNG 图片');
            }}
            title="导出足迹图为 PNG"
          >
            <Camera size={15} />
          </button>
        </div>
      </main>

      {/* Collapsible Right Side Panel */}
      <aside className={`side-panel ${sidebarOpen ? 'open' : 'closed'}`}>
        <div className="panel-tabs">
          <button
            type="button"
            className={`panel-tab ${activeTab === 'record' ? 'active' : ''}`}
            onClick={() => setActiveTab('record')}
          >
            <PlusCircle size={15} />
            <span>录入与详情</span>
          </button>
          <button
            type="button"
            className={`panel-tab ${activeTab === 'timeline' ? 'active' : ''}`}
            onClick={() => setActiveTab('timeline')}
          >
            <History size={15} />
            <span>足迹时间轴</span>
            {records.length > 0 && <span className="tab-count">{records.length}</span>}
          </button>
        </div>

        <div className="panel-scroll-body">
          {activeTab === 'record' ? (
            <div className="record-tab-content">
              {records.length === 0 && !selectedRegion && !editingRecord && (
                <div className="welcome-tip">
                  <p>
                    点击左侧地图上的任意地区即可按<strong>城市</strong>录入足迹，显示标色时可随时切换按省或按市查看：
                  </p>
                  <button
                    type="button"
                    className="btn-sample-inline"
                    onClick={handleLoadSamples}
                  >
                    <Sparkles size={13} />
                    <span>一键加载示例足迹</span>
                  </button>
                </div>
              )}

              {selectedRegion && !editingRecord && (
                <RegionDetail
                  region={selectedRegion}
                  mapLevel={mapLevel}
                  records={filteredRecords}
                  onClose={() => setSelectedRegion(null)}
                  onEditRecord={handleEditRecord}
                  onDeleteRecord={handleDeleteRecord}
                  onSwitchToCityView={handleSwitchToCityForSelectedProvince}
                />
              )}

              <RecordForm
                regions={regions}
                prefillRegion={selectedRegion}
                editingRecord={editingRecord}
                onSave={handleSaveRecord}
                onCancelEdit={() => setEditingRecord(null)}
              />
            </div>
          ) : (
            <RecordList
              records={records}
              onLocate={handleLocateRecord}
              onEdit={handleEditRecord}
              onDelete={handleDeleteRecord}
              onLoadSamples={handleLoadSamples}
            />
          )}
        </div>

        {/* Footer Data Tools */}
        <footer className="panel-footer">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            style={{ display: 'none' }}
            onChange={handleImportFile}
          />
          <button
            type="button"
            className="footer-tool-btn"
            onClick={() => {
              if (records.length === 0) {
                showToast('暂无足迹可导出');
                return;
              }
              exportRecordsToJson(records, user.username);
              showToast('已导出 JSON 备份文件');
            }}
          >
            <Download size={13} />
            <span>导出备份</span>
          </button>
          <button
            type="button"
            className="footer-tool-btn"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={13} />
            <span>导入备份</span>
          </button>
          <button
            type="button"
            className="footer-tool-btn danger"
            disabled={records.length === 0}
            onClick={handleClearAll}
          >
            <Trash2 size={13} />
            <span>清空</span>
          </button>
        </footer>
      </aside>
    </div>
  );
}
export default App;
