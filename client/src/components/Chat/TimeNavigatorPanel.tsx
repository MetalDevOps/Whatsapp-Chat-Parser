import { useState } from 'react';
import type { TimelineMonthBucket, TimelineYearBucket } from '../../api/client';
import { CloseIcon } from '../Icons';

interface Props {
  activeLabel: string | null;
  loading: boolean;
  months: TimelineMonthBucket[];
  years: TimelineYearBucket[];
  days: unknown[];
  onClose: () => void;
  onSelectMonth: (month: string) => void;
  onSelectYear: (year: string) => void;
  onSelectDay: (day: string) => void;
  onClearFilter: () => void;
}

const MONTH_NAMES = [
  'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
  'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez',
];

function formatMonthShort(monthKey: string): string {
  const parts = monthKey.split('-');
  const monthIdx = Number(parts[1]) - 1;
  return MONTH_NAMES[monthIdx] || monthKey;
}

export function TimeNavigatorPanel({
  activeLabel,
  loading,
  months,
  years,
  onClose,
  onSelectMonth,
  onSelectDay,
  onClearFilter,
}: Props) {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const handleCustomRange = () => {
    if (!startDate || !endDate) return;
    // Use onSelectDay with startDate; parent's ChatView will need a custom range handler
    // For now we pass the range as "startDate|endDate" and handle in parent
    onSelectDay(`${startDate}|${endDate}`);
  };

  return (
    <aside className="time-nav-panel">
      <div className="time-nav-header">
        <button onClick={onClose} title="Fechar"><CloseIcon size={20} /></button>
        <h3>Timeline da conversa</h3>
      </div>

      <div className="time-nav-content">
        {/* Custom date range */}
        <section className="time-nav-section">
          <h4>Filtro por periodo</h4>
          <div className="time-nav-date-range">
            <label>
              De
              <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} />
            </label>
            <label>
              Ate
              <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} />
            </label>
          </div>
          {startDate && endDate && (
            <button
              className="time-nav-btn primary"
              onClick={handleCustomRange}
              disabled={!startDate || !endDate}
            >
              Aplicar periodo
            </button>
          )}
        </section>

        {activeLabel && (
          <button className="time-nav-btn danger" onClick={onClearFilter}>
            Limpar filtro: {activeLabel}
          </button>
        )}

        <section className="time-nav-section timeline-section">
          <h4>Linha do tempo</h4>
          {loading && <div className="time-nav-empty">Carregando timeline...</div>}
          {!loading && months.length === 0 && (
            <div className="time-nav-empty">Nao ha mensagens para montar timeline</div>
          )}

          {!loading && years.length > 0 && (
            <div className="timeline-list">
              {[...years].reverse().map((yearBucket) => {
                const yearMonths = months
                  .filter((bucket) => bucket.month.startsWith(`${yearBucket.year}-`))
                  .sort((a, b) => a.month.localeCompare(b.month));

                return (
                  <div className="timeline-year" key={yearBucket.year}>
                    <div className="timeline-year-divider">
                      <span>{yearBucket.year}</span>
                      <small>{Number(yearBucket.count).toLocaleString()} msgs</small>
                    </div>

                    <div className="timeline-months-pills">
                      {yearMonths.map((monthBucket) => (
                        <button
                          key={monthBucket.month}
                          className="timeline-pill"
                          onClick={() => onSelectMonth(monthBucket.month)}
                        >
                          <span>{formatMonthShort(monthBucket.month)}</span>
                          <small>{Number(monthBucket.count).toLocaleString()}</small>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </aside>
  );
}
