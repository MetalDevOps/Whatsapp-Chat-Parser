import { useState, useEffect, useCallback } from 'react';
import {
  getChatTimeline,
  type DateFilter,
  type TimelineMonthBucket,
  type TimelineYearBucket,
  type TimelineDayBucket,
} from '../api/client';

interface UseTimelineOptions {
  chatId: number;
  isOpen: boolean;
  loadPeriodFromStart: (id: number, filter: DateFilter) => Promise<boolean>;
  loadInitial: (id: number, search: string, dateFilter: DateFilter | null) => Promise<void>;
  onPanelClose: () => void;
}

export function useTimeline({
  chatId,
  isOpen,
  loadPeriodFromStart,
  loadInitial,
  onPanelClose,
}: UseTimelineOptions) {
  const [months, setMonths] = useState<TimelineMonthBucket[]>([]);
  const [years, setYears] = useState<TimelineYearBucket[]>([]);
  const [days, setDays] = useState<TimelineDayBucket[]>([]);
  const [loading, setLoading] = useState(false);
  const [activePeriodLabel, setActivePeriodLabel] = useState<string | null>(null);

  // Load timeline data when panel opens
  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    setLoading(true);

    getChatTimeline(chatId)
      .then((timeline) => {
        if (cancelled) return;
        setMonths(timeline.months);
        setYears(timeline.years);
        setDays(timeline.days);
      })
      .catch((error) => {
        console.error('Falha ao carregar timeline:', error);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [chatId, isOpen]);

  // Reset on chat change
  useEffect(() => {
    setActivePeriodLabel(null);
    setMonths([]);
    setYears([]);
    setDays([]);
  }, [chatId]);

  const applyPeriodFilter = useCallback(async (filter: DateFilter, label: string) => {
    const ok = await loadPeriodFromStart(chatId, filter);
    if (ok) {
      setActivePeriodLabel(label);
      onPanelClose();
    }
    return ok;
  }, [chatId, loadPeriodFromStart, onPanelClose]);

  const selectMonth = useCallback((monthKey: string) => {
    const [yearStr, monthStr] = monthKey.split('-');
    const year = Number(yearStr);
    const month = Number(monthStr);
    if (!year || !month) return;

    const startDate = `${yearStr}-${monthStr}-01`;
    const lastDay = new Date(year, month, 0).getDate();
    const endDate = `${yearStr}-${monthStr}-${String(lastDay).padStart(2, '0')}`;
    void applyPeriodFilter({ startDate, endDate }, `${monthStr}/${yearStr}`);
  }, [applyPeriodFilter]);

  const selectYear = useCallback((year: string) => {
    void applyPeriodFilter(
      { startDate: `${year}-01-01`, endDate: `${year}-12-31` },
      year,
    );
  }, [applyPeriodFilter]);

  const selectDay = useCallback((day: string) => {
    if (day.includes('|')) {
      const [start, end] = day.split('|');
      void applyPeriodFilter({ startDate: start, endDate: end }, `${start} a ${end}`);
    } else {
      void applyPeriodFilter({ startDate: day, endDate: day }, day);
    }
  }, [applyPeriodFilter]);

  const clearPeriodFilter = useCallback(async () => {
    await loadInitial(chatId, '', null);
    setActivePeriodLabel(null);
    onPanelClose();
  }, [chatId, loadInitial, onPanelClose]);

  return {
    months,
    years,
    days,
    loading,
    activePeriodLabel,
    selectMonth,
    selectYear,
    selectDay,
    clearPeriodFilter,
  };
}
