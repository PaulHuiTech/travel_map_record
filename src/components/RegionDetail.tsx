import { Calendar, Edit3, Layers, MapPin, Trash2, X } from 'lucide-react';
import type { MapLevel, MapScope, SelectedRegion, TravelRecord } from '../types';
import { formatVisitDateRange, sortRecordsByDateDesc } from '../utils/date';
import { CHINA_COUNTRY_CODE, getRecordCountryCode, isChinaRecord } from '../utils/records';

interface RegionDetailProps {
  region: SelectedRegion;
  mapScope: MapScope;
  mapLevel: MapLevel;
  records: TravelRecord[];
  onClose: () => void;
  onEditRecord: (record: TravelRecord) => void;
  onDeleteRecord: (id: string) => void;
  onSwitchToCityView: () => void;
}

export function RegionDetail({
  region,
  mapScope,
  mapLevel,
  records,
  onClose,
  onEditRecord,
  onDeleteRecord,
  onSwitchToCityView,
}: RegionDetailProps) {
  const matched = sortRecordsByDateDesc(
    records.filter((r) => {
      if (region.level === 'country') {
        return getRecordCountryCode(r) === (region.countryCode || region.code);
      }
      if (region.level === 'province') {
        return isChinaRecord(r) && r.provinceCode === region.provinceCode;
      }
      return r.cityCode === region.code;
    })
  );

  const visitedCities = Array.from(new Set(matched.map((r) => r.cityName)));
  const badge =
    region.level === 'city' ? '市级' : region.level === 'country' ? '国家/地区' : '省级';

  return (
    <div className="region-detail-card">
      <div className="region-detail-header">
        <div>
          <div className="region-detail-title-row">
            <MapPin size={16} className="accent-icon" />
            <h3>{region.name}</h3>
            <span className={`mini-badge ${region.level}`}>
              {badge}
            </span>
          </div>
          {region.level === 'city' && region.provinceName !== region.name && (
            <div className="region-detail-sub">{region.countryName || region.provinceName}</div>
          )}
        </div>
        <button type="button" className="icon-btn-subtle" onClick={onClose} title="取消选中">
          <X size={16} />
        </button>
      </div>

      {(region.level === 'province' || region.level === 'country') && visitedCities.length > 0 && (
        <div className="visited-cities-chips">
          <span className="chips-label">
            {region.level === 'country' ? '境内已点亮城市' : '省内已点亮城市'}（{visitedCities.length}）：
          </span>
          <div className="chips-wrap">
            {visitedCities.map((name) => (
              <span key={name} className="city-chip">
                {name}
              </span>
            ))}
          </div>
        </div>
      )}

      {mapScope === 'china' && mapLevel === 'province' && (
        <button
          type="button"
          className="drilldown-link"
          onClick={onSwitchToCityView}
        >
          <Layers size={13} />
          <span>切换到市级地图查看该省各市</span>
        </button>
      )}

      {mapScope === 'world' && region.level === 'country' && region.code === CHINA_COUNTRY_CODE && (
        <button
          type="button"
          className="drilldown-link"
          onClick={onSwitchToCityView}
        >
          <Layers size={13} />
          <span>切换到中国地图查看各省市</span>
        </button>
      )}

      <div className="region-records-section">
        <div className="section-mini-title">
          该地区出行记录（{matched.length}）
        </div>
        {matched.length === 0 ? (
          <div className="region-empty-hint">
            尚未录入此地足迹，可在下方表单选择具体城市并点亮。
          </div>
        ) : (
          <div className="mini-record-list">
            {matched.map((rec) => (
              <div key={rec.id} className="mini-record-item">
                <span
                  className="color-dot"
                  style={{ backgroundColor: rec.color }}
                />
                <div className="mini-record-body">
                  <div className="mini-record-top">
                    <span className="record-date">
                      <Calendar size={12} />
                      {formatVisitDateRange(rec)}
                    </span>
                    {(region.level === 'province' || region.level === 'country') && rec.cityName && (
                      <span className="record-subplace">{rec.cityName}</span>
                    )}
                  </div>
                  {rec.note && <div className="mini-record-note">{rec.note}</div>}
                </div>
                <div className="record-item-actions">
                  <button
                    type="button"
                    className="icon-btn-subtle"
                    title="编辑"
                    onClick={() => onEditRecord(rec)}
                  >
                    <Edit3 size={13} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn-subtle danger"
                    title="删除"
                    onClick={() => onDeleteRecord(rec.id)}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
