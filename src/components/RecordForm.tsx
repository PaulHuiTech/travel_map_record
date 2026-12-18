import { useEffect, useMemo, useState } from 'react';
import { Calendar, Check, MapPin, Palette, Search, X } from 'lucide-react';
import type {
  DatePrecision,
  ProvinceInfo,
  SelectedRegion,
  TravelRecord,
} from '../types';
import { COLOR_PRESETS, DEFAULT_COLOR } from '../constants/colors';
import { getCurrentMonthString, getTodayDateString } from '../utils/date';

interface RecordFormProps {
  regions: ProvinceInfo[];
  prefillRegion: SelectedRegion | null;
  editingRecord: TravelRecord | null;
  onSave: (record: Omit<TravelRecord, 'id' | 'createdAt'>, editingId?: string) => void;
  onCancelEdit?: () => void;
}

interface SearchItem {
  provinceCode: string;
  provinceName: string;
  cityCode: string;
  cityName: string;
  label: string;
  sublabel: string;
}

export function RecordForm({
  regions,
  prefillRegion,
  editingRecord,
  onSave,
  onCancelEdit,
}: RecordFormProps) {
  const [provinceCode, setProvinceCode] = useState<string>(regions[0]?.code ?? '');
  const [cityCode, setCityCode] = useState<string>('');
  const [datePrecision, setDatePrecision] = useState<DatePrecision>('day');
  const [visitDate, setVisitDate] = useState<string>(getTodayDateString());
  const [hasEndDate, setHasEndDate] = useState<boolean>(false);
  const [endDate, setEndDate] = useState<string>('');
  const [color, setColor] = useState<string>(DEFAULT_COLOR);
  const [note, setNote] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  const provinceMap = useMemo(() => {
    const m = new Map<string, ProvinceInfo>();
    for (const p of regions) m.set(p.code, p);
    return m;
  }, [regions]);

  const currentProvince = provinceMap.get(provinceCode) ?? regions[0];

  // Build search index across all cities (including direct municipalities / SARs)
  const searchIndex = useMemo<SearchItem[]>(() => {
    const items: SearchItem[] = [];
    for (const p of regions) {
      for (const c of p.cities) {
        items.push({
          provinceCode: p.code,
          provinceName: p.name,
          cityCode: c.code,
          cityName: c.name,
          label: c.name,
          sublabel: p.isDirectUnit ? '直辖市 / 地区' : p.name,
        });
      }
    }
    return items;
  }, [regions]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return searchIndex
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.provinceName.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [searchQuery, searchIndex]);

  // Sync when editingRecord changes
  useEffect(() => {
    if (editingRecord) {
      setProvinceCode(editingRecord.provinceCode);
      setCityCode(editingRecord.cityCode);
      const prec =
        editingRecord.datePrecision ??
        (editingRecord.visitDate.length === 7 ? 'month' : 'day');
      setDatePrecision(prec);
      setVisitDate(editingRecord.visitDate);
      setHasEndDate(Boolean(editingRecord.endDate));
      setEndDate(editingRecord.endDate ?? '');
      setColor(editingRecord.color || DEFAULT_COLOR);
      setNote(editingRecord.note ?? '');
      setError('');
    }
  }, [editingRecord]);

  // Sync when user clicks a region on the map (and is not currently editing)
  useEffect(() => {
    if (!editingRecord && prefillRegion) {
      setProvinceCode(prefillRegion.provinceCode);
      if (prefillRegion.level === 'city') {
        setCityCode(prefillRegion.code);
      } else {
        const p = provinceMap.get(prefillRegion.provinceCode);
        setCityCode(p?.cities[0]?.code ?? '');
      }
      setError('');
    }
  }, [prefillRegion, editingRecord, provinceMap]);

  // Keep valid provinceCode & cityCode when regions finish loading or province changes
  useEffect(() => {
    if (!regions.length) return;
    const prov = provinceMap.get(provinceCode) ?? regions[0];
    if (prov.code !== provinceCode) {
      setProvinceCode(prov.code);
    }
    const validCity = prov.cities.some((c) => c.code === cityCode);
    if (!validCity && prov.cities[0]) {
      setCityCode(prov.cities[0].code);
    }
  }, [regions, provinceCode, cityCode, provinceMap]);

  const handlePrecisionChange = (next: DatePrecision) => {
    if (next === datePrecision) return;
    setDatePrecision(next);
    if (next === 'month') {
      setVisitDate(visitDate ? visitDate.slice(0, 7) : getCurrentMonthString());
      if (endDate) setEndDate(endDate.slice(0, 7));
    } else {
      setVisitDate(
        visitDate.length === 7 ? `${visitDate}-01` : visitDate || getTodayDateString()
      );
      if (endDate && endDate.length === 7) setEndDate(`${endDate}-01`);
    }
  };

  const handlePickSearchResult = (item: SearchItem) => {
    setProvinceCode(item.provinceCode);
    setCityCode(item.cityCode);
    setSearchQuery('');
    setSearchOpen(false);
    setError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentProvince) {
      setError('请选择省份');
      return;
    }
    const city =
      currentProvince.cities.find((c) => c.code === cityCode) ?? currentProvince.cities[0];
    if (!city) {
      setError('请选择城市');
      return;
    }
    if (!visitDate) {
      setError('请选择到访时间');
      return;
    }
    if (hasEndDate && endDate && endDate < visitDate) {
      setError('结束时间不能早于开始时间');
      return;
    }

    onSave(
      {
        level: 'city',
        provinceCode: currentProvince.code,
        provinceName: currentProvince.name,
        cityCode: city.code,
        cityName: city.name,
        visitDate,
        endDate: hasEndDate && endDate ? endDate : undefined,
        datePrecision,
        color,
        note: note.trim() || undefined,
      },
      editingRecord?.id
    );

    if (!editingRecord) {
      setNote('');
      setHasEndDate(false);
      setEndDate('');
    }
    setError('');
  };

  return (
    <form className="record-form" onSubmit={handleSubmit}>
      <div className="form-header">
        <div className="form-title">
          <MapPin size={16} />
          <span>{editingRecord ? '编辑足迹记录' : '录入城市足迹'}</span>
        </div>
        {editingRecord && onCancelEdit && (
          <button type="button" className="icon-btn-subtle" onClick={onCancelEdit} title="取消编辑">
            <X size={15} />
          </button>
        )}
      </div>

      {/* Quick Omnibox Search */}
      <div className="form-field search-field">
        <div className="input-with-icon">
          <Search size={14} className="input-icon" />
          <input
            type="text"
            className="text-input"
            placeholder="快捷搜索城市，如：大理、成都、西安..."
            value={searchQuery}
            onFocus={() => setSearchOpen(true)}
            onBlur={() => setTimeout(() => setSearchOpen(false), 160)}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSearchOpen(true);
            }}
          />
          {searchQuery && (
            <button
              type="button"
              className="clear-input-btn"
              onClick={() => setSearchQuery('')}
              aria-label="清空搜索"
            >
              <X size={13} />
            </button>
          )}
        </div>
        {searchOpen && searchResults.length > 0 && (
          <div className="search-dropdown">
            {searchResults.map((item) => (
              <button
                key={`${item.provinceCode}-${item.cityCode}`}
                type="button"
                className="search-option"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handlePickSearchResult(item);
                }}
              >
                <span className="search-option-name">{item.label}</span>
                <span className="search-option-sub">{item.sublabel}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Province & City selectors (always city-level recording) */}
      <div className="form-row two-col">
        <div className="form-field">
          <label className="field-label" htmlFor="select-province">
            省份 / 地区
          </label>
          <select
            id="select-province"
            className="select-input"
            value={provinceCode}
            onChange={(e) => {
              const nextCode = e.target.value;
              setProvinceCode(nextCode);
              const nextProv = provinceMap.get(nextCode);
              if (nextProv?.cities[0]) {
                setCityCode(nextProv.cities[0].code);
              }
            }}
          >
            {regions.map((p) => (
              <option key={p.code} value={p.code}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        {currentProvince && (
          <div className="form-field">
            <label className="field-label" htmlFor="select-city">
              城市 / 州盟
            </label>
            <select
              id="select-city"
              className="select-input"
              value={cityCode}
              onChange={(e) => setCityCode(e.target.value)}
            >
              {currentProvince.cities.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Visit Date */}
      <div className="form-field">
        <div className="field-label-row">
          <label className="field-label">
            <Calendar size={13} />
            <span>出行时间</span>
          </label>
          <div className="precision-toggle">
            <button
              type="button"
              className={datePrecision === 'day' ? 'active' : ''}
              onClick={() => handlePrecisionChange('day')}
            >
              按日
            </button>
            <button
              type="button"
              className={datePrecision === 'month' ? 'active' : ''}
              onClick={() => handlePrecisionChange('month')}
            >
              按月
            </button>
          </div>
        </div>

        <div className={hasEndDate ? 'form-row two-col' : ''}>
          <input
            type={datePrecision === 'day' ? 'date' : 'month'}
            className="text-input"
            value={visitDate}
            onChange={(e) => setVisitDate(e.target.value)}
            required
          />
          {hasEndDate && (
            <input
              type={datePrecision === 'day' ? 'date' : 'month'}
              className="text-input"
              value={endDate}
              min={visitDate}
              onChange={(e) => setEndDate(e.target.value)}
              placeholder="结束时间"
            />
          )}
        </div>

        <label className="checkbox-inline">
          <input
            type="checkbox"
            checked={hasEndDate}
            onChange={(e) => {
              const checked = e.target.checked;
              setHasEndDate(checked);
              if (checked && !endDate) {
                setEndDate(visitDate);
              }
            }}
          />
          <span>记录起止日期区间</span>
        </label>
      </div>

      {/* Color Swatches */}
      <div className="form-field">
        <label className="field-label">
          <Palette size={13} />
          <span>标色主题</span>
        </label>
        <div className="color-swatches">
          {COLOR_PRESETS.map((preset) => (
            <button
              key={preset.hex}
              type="button"
              className={`swatch-btn ${color.toLowerCase() === preset.hex.toLowerCase() ? 'selected' : ''}`}
              style={{ backgroundColor: preset.hex }}
              title={preset.name}
              onClick={() => setColor(preset.hex)}
            >
              {color.toLowerCase() === preset.hex.toLowerCase() && (
                <Check size={12} strokeWidth={3} color="#ffffff" />
              )}
            </button>
          ))}
          <label className="custom-color-picker" title="自定义颜色">
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
            />
            <span className="custom-color-ring" style={{ borderColor: color }}>
              +
            </span>
          </label>
        </div>
      </div>

      {/* Note */}
      <div className="form-field">
        <label className="field-label" htmlFor="visit-note">
          行程备注（可选）
        </label>
        <textarea
          id="visit-note"
          className="textarea-input"
          rows={2}
          maxLength={200}
          placeholder="记录同行人、必打卡景点或难忘回忆..."
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      {error && <div className="form-error">{error}</div>}

      <div className="form-actions">
        <button type="submit" className="btn-primary">
          {editingRecord ? '保存修改' : '点亮该城市'}
        </button>
        {editingRecord && onCancelEdit && (
          <button type="button" className="btn-secondary" onClick={onCancelEdit}>
            取消
          </button>
        )}
      </div>
    </form>
  );
}
