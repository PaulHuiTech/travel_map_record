import { useMemo, useState } from 'react';
import {
  Calendar,
  Compass,
  Edit3,
  Navigation,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { TravelRecord } from '../types';
import {
  formatVisitDateRange,
  getRecordYear,
  sortRecordsByDateDesc,
} from '../utils/date';

interface RecordListProps {
  records: TravelRecord[];
  onLocate: (record: TravelRecord) => void;
  onEdit: (record: TravelRecord) => void;
  onDelete: (id: string) => void;
  onLoadSamples: () => void;
}

export function RecordList({
  records,
  onLocate,
  onEdit,
  onDelete,
  onLoadSamples,
}: RecordListProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sortRecordsByDateDesc(records).filter((r) => {
      if (!q) return true;
      return (
        r.provinceName.toLowerCase().includes(q) ||
        r.cityName.toLowerCase().includes(q) ||
        (r.countryName?.toLowerCase().includes(q) ?? false) ||
        (r.note?.toLowerCase().includes(q) ?? false) ||
        r.visitDate.includes(q)
      );
    });
  }, [records, query]);

  const groupedByYear = useMemo(() => {
    const groups = new Map<string, TravelRecord[]>();
    for (const r of filtered) {
      const y = getRecordYear(r);
      const list = groups.get(y);
      if (list) list.push(r);
      else groups.set(y, [r]);
    }
    return Array.from(groups.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filtered]);

  if (records.length === 0) {
    return (
      <div className="empty-timeline">
        <div className="empty-icon-wrap">
          <Compass size={28} />
        </div>
        <h4>还没有旅行足迹</h4>
        <p>点击地图上的任意地区，或切到“录入与详情”按城市记录去过的地方与时间。</p>
        <button type="button" className="btn-sample" onClick={onLoadSamples}>
          <Sparkles size={14} />
          <span>加载示例足迹体验效果</span>
        </button>
      </div>
    );
  }

  return (
    <div className="timeline-container">
      <div className="timeline-filters">
        <div className="input-with-icon">
          <Search size={14} className="input-icon" />
          <input
            type="text"
            className="text-input"
            placeholder="搜索城市、省份、国家、年份或备注..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button
              type="button"
              className="clear-input-btn"
              onClick={() => setQuery('')}
              aria-label="清空"
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {groupedByYear.length === 0 ? (
        <div className="region-empty-hint" style={{ marginTop: 16 }}>
          没有找到匹配的出行记录
        </div>
      ) : (
        <div className="timeline-groups">
          {groupedByYear.map(([year, list]) => (
            <div key={year} className="timeline-year-group">
              <div className="timeline-year-header">
                <span className="year-label">{year} 年</span>
                <span className="year-count">{list.length} 次</span>
              </div>
              <div className="timeline-cards">
                {list.map((rec) => {
                  const title = rec.cityName;
                  const sub =
                    rec.scope === 'world'
                      ? rec.countryName || rec.provinceName
                      : rec.cityName !== rec.provinceName
                        ? rec.provinceName
                        : null;

                  return (
                    <div
                      key={rec.id}
                      className="timeline-card"
                      onClick={() => onLocate(rec)}
                    >
                      <div
                        className="timeline-color-bar"
                        style={{ backgroundColor: rec.color }}
                      />
                      <div className="timeline-card-content">
                        <div className="timeline-card-top">
                          <div className="timeline-place">
                            <span className="place-name">{title}</span>
                            {sub && <span className="place-sub">{sub}</span>}
                          </div>
                          <div
                            className="record-item-actions"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              className="icon-btn-subtle"
                              title="定位到地图"
                              onClick={() => onLocate(rec)}
                            >
                              <Navigation size={13} />
                            </button>
                            <button
                              type="button"
                              className="icon-btn-subtle"
                              title="编辑"
                              onClick={() => onEdit(rec)}
                            >
                              <Edit3 size={13} />
                            </button>
                            <button
                              type="button"
                              className="icon-btn-subtle danger"
                              title="删除"
                              onClick={() => onDelete(rec.id)}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>

                        <div className="timeline-date">
                          <Calendar size={12} />
                          <span>{formatVisitDateRange(rec)}</span>
                        </div>

                        {rec.note && <div className="timeline-note">{rec.note}</div>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
