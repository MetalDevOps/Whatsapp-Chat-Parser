import { useEffect, useState, useCallback, useMemo } from 'react';
import { useMessages } from '../../hooks/useMessages';
import type { DateFilter } from '../../api/client';
import {
  deleteChat,
  getChatTimeline,
  setMessageStar,
  setChatPin,
  mediaUrl,
  type ChatSummary,
  type TimelineDayBucket,
  type TimelineMonthBucket,
  type TimelineYearBucket,
} from '../../api/client';
import { MessageList } from './MessageList';
import { MediaPanel } from './MediaPanel';
import { StarredPanel } from './StarredPanel';
import { TimeNavigatorPanel } from './TimeNavigatorPanel';
import { Lightbox } from '../Media/MediaRenderers';
import { Avatar } from '../Avatar';
import {
  MediaIcon,
  SearchIcon,
  JumpTopIcon,
  TimelineIcon,
  MenuIcon,
  HamburgerIcon,
  BackIcon,
  StarFilledIcon,
  TrashIcon,
  PinIcon,
} from '../Icons';

interface Props {
  chat: ChatSummary;
  onToggleSidebar: () => void;
  onDeleted: () => void;
  onChatUpdated?: () => void;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Erro inesperado';
}

export function ChatView({ chat, onToggleSidebar, onDeleted, onChatUpdated }: Props) {
  const {
    messages,
    total,
    loading,
    hasOlder,
    loadInitial,
    loadOlder,
    updateStarState,
    jumpToConversationStart,
    loadPeriodFromStart,
    jumpToSortOrder,
  } = useMessages(chat.id);
  const [search, setSearch] = useState('');
  const [searchActive, setSearchActive] = useState(false);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mediaPanelOpen, setMediaPanelOpen] = useState(false);
  const [starredPanelOpen, setStarredPanelOpen] = useState(false);
  const [timePanelOpen, setTimePanelOpen] = useState(false);
  const [starredRefreshKey, setStarredRefreshKey] = useState(0);
  const [jumpToTopSignal, setJumpToTopSignal] = useState(0);
  const [highlightSortOrder, setHighlightSortOrder] = useState<number | null>(null);
  const [activePeriodLabel, setActivePeriodLabel] = useState<string | null>(null);
  const [timelineMonths, setTimelineMonths] = useState<TimelineMonthBucket[]>([]);
  const [timelineYears, setTimelineYears] = useState<TimelineYearBucket[]>([]);
  const [timelineDays, setTimelineDays] = useState<TimelineDayBucket[]>([]);
  const [timelineLoading, setTimelineLoading] = useState(false);

  // Collect all image URLs from loaded messages for lightbox navigation
  const chatImageUrls = useMemo(() => {
    return messages
      .filter(m => m.media_filename && (m.media_type === 'photo' || m.media_type === 'gif'))
      .map(m => mediaUrl(chat.id, m.media_filename!));
  }, [messages, chat.id]);

  useEffect(() => {
    loadInitial(chat.id, '', null);
    setActivePeriodLabel(null);
    setTimePanelOpen(false);
    setTimelineMonths([]);
    setTimelineYears([]);
    setTimelineDays([]);
  }, [chat.id, loadInitial]);

  const handleSearch = useCallback((q: string) => {
    setSearch(q);
    if (q.length >= 2) {
      loadInitial(chat.id, q);
    } else if (q.length === 0) {
      loadInitial(chat.id);
    }
  }, [chat.id, loadInitial]);

  const handleTogglePin = async () => {
    try {
      await setChatPin(chat.id, !chat.is_pinned);
      onChatUpdated?.();
    } catch (error: unknown) {
      alert(getErrorMessage(error));
    }
  };

  const handleGoToMessage = useCallback(async (sortOrder: number) => {
    setMediaPanelOpen(false);
    setStarredPanelOpen(false);
    setTimePanelOpen(false);
    setActivePeriodLabel(null);

    const ok = await jumpToSortOrder(chat.id, sortOrder);
    if (ok) {
      setHighlightSortOrder(sortOrder);
      // Clear highlight after animation
      setTimeout(() => setHighlightSortOrder(null), 3000);
    }
  }, [chat.id, jumpToSortOrder]);

  const handleDelete = async () => {
    if (!confirm(`Deletar chat "${chat.name}"? Esta acao nao pode ser desfeita.`)) return;
    try {
      await deleteChat(chat.id);
      onDeleted();
    } catch (error: unknown) {
      alert(getErrorMessage(error));
    }
  };

  const handleToggleStar = useCallback(async (messageId: number, nextStarred: boolean) => {
    try {
      const updated = await setMessageStar(chat.id, messageId, nextStarred);
      updateStarState(updated.messageId, !!updated.is_starred, updated.starred_at);
      setStarredRefreshKey((prev) => prev + 1);
      return true;
    } catch (error: unknown) {
      alert(getErrorMessage(error));
      return false;
    }
  }, [chat.id, updateStarState]);

  const handleToggleMediaPanel = useCallback(() => {
    setMediaPanelOpen((prev) => {
      const next = !prev;
      if (next) {
        setStarredPanelOpen(false);
        setTimePanelOpen(false);
      }
      return next;
    });
  }, []);

  const handleOpenStarredPanel = useCallback(() => {
    setStarredPanelOpen(true);
    setMediaPanelOpen(false);
    setTimePanelOpen(false);
  }, []);

  const handleOpenTimePanel = useCallback(() => {
    setTimePanelOpen(true);
    setMediaPanelOpen(false);
    setStarredPanelOpen(false);
  }, []);

  useEffect(() => {
    if (!timePanelOpen) return;

    let cancelled = false;
    setTimelineLoading(true);

    getChatTimeline(chat.id)
      .then((timeline) => {
        if (cancelled) return;
        setTimelineMonths(timeline.months);
        setTimelineYears(timeline.years);
        setTimelineDays(timeline.days);
      })
      .catch((error) => {
        console.error('Falha ao carregar timeline:', error);
      })
      .finally(() => {
        if (!cancelled) {
          setTimelineLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [chat.id, timePanelOpen]);

  const handleGoToBeginning = useCallback(async () => {
    const ok = await jumpToConversationStart(search);
    if (ok) {
      setJumpToTopSignal((prev) => prev + 1);
    }
  }, [jumpToConversationStart, search]);

  const applyPeriodFilter = useCallback(async (filter: DateFilter, label: string) => {
    const ok = await loadPeriodFromStart(chat.id, filter);
    if (ok) {
      setSearch('');
      setSearchActive(false);
      setActivePeriodLabel(label);
      setJumpToTopSignal((prev) => prev + 1);
      setTimePanelOpen(false);
    }
  }, [chat.id, loadPeriodFromStart]);

  const handleSelectMonthFromTimeline = useCallback((monthKey: string) => {
    const [yearStr, monthStr] = monthKey.split('-');
    const year = Number(yearStr);
    const month = Number(monthStr);
    if (!year || !month) return;

    const startDate = `${yearStr}-${monthStr}-01`;
    const lastDay = new Date(year, month, 0).getDate();
    const endDate = `${yearStr}-${monthStr}-${String(lastDay).padStart(2, '0')}`;
    void applyPeriodFilter({ startDate, endDate }, `${monthStr}/${yearStr}`);
  }, [applyPeriodFilter]);

  const handleSelectYearFromTimeline = useCallback((year: string) => {
    void applyPeriodFilter(
      { startDate: `${year}-01-01`, endDate: `${year}-12-31` },
      year,
    );
  }, [applyPeriodFilter]);

  const handleSelectDayFromTimeline = useCallback((day: string) => {
    if (day.includes('|')) {
      const [start, end] = day.split('|');
      void applyPeriodFilter({ startDate: start, endDate: end }, `${start} a ${end}`);
    } else {
      void applyPeriodFilter({ startDate: day, endDate: day }, day);
    }
  }, [applyPeriodFilter]);

  const handleClearPeriodFilter = useCallback(async () => {
    await loadInitial(chat.id, '', null);
    setSearch('');
    setSearchActive(false);
    setActivePeriodLabel(null);
    setTimePanelOpen(false);
    setJumpToTopSignal((prev) => prev + 1);
  }, [chat.id, loadInitial]);

  return (
    <div className="chat-area-wrapper">
      <main className="chat-interface">
        <div className="chat-bg" />

        <header className="chat-header">
          <button className="mobile-menu" onClick={onToggleSidebar}><HamburgerIcon size={22} /></button>
          <div className="header-profile">
            <Avatar name={chat.contact_name} size={40} />
            <div className="header-info">
              <h3>{chat.contact_name}</h3>
              <p>{total.toLocaleString()} mensagens</p>
            </div>
          </div>
          <div className="header-tools">
            <button onClick={handleToggleMediaPanel} title="Midias"><MediaIcon size={20} /></button>
            <button onClick={() => setSearchActive(!searchActive)} title="Buscar"><SearchIcon size={20} /></button>
            <button onClick={handleGoToBeginning} title="Ir para o começo"><JumpTopIcon size={20} /></button>
            <button onClick={handleOpenTimePanel} title="Navegar por período"><TimelineIcon size={20} /></button>
            <div className="menu-container">
              <button onClick={() => setMenuOpen(!menuOpen)} title="Menu"><MenuIcon size={20} /></button>
              {menuOpen && (
                <div className="dropdown-menu show">
                  <button className="menu-item" onClick={() => { setMenuOpen(false); handleTogglePin(); }}>
                    <PinIcon size={16} /> {chat.is_pinned ? 'Desfixar chat' : 'Fixar chat'}
                  </button>
                  <button className="menu-item" onClick={() => { setMenuOpen(false); handleOpenTimePanel(); }}>
                    <TimelineIcon size={16} /> Navegar por período
                  </button>
                  <button className="menu-item" onClick={() => { setMenuOpen(false); handleOpenStarredPanel(); }}>
                    <StarFilledIcon size={16} /> Mensagens favoritas
                  </button>
                  <button className="menu-item" onClick={() => { setMenuOpen(false); handleDelete(); }}>
                    <TrashIcon size={16} /> Deletar chat
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {searchActive && (
          <div className="search-toolbar active">
            <div className="search-input-group">
              <button onClick={() => { setSearchActive(false); setSearch(''); loadInitial(chat.id); }}><BackIcon size={18} /></button>
              <input
                type="text"
                placeholder="Buscar mensagens..."
                value={search}
                onChange={e => handleSearch(e.target.value)}
                autoFocus
              />
            </div>
          </div>
        )}

        {activePeriodLabel && (
          <div className="period-filter-banner">
            <span>Periodo: {activePeriodLabel}</span>
            <button onClick={handleClearPeriodFilter}>Limpar</button>
          </div>
        )}

        <MessageList
          messages={messages}
          chatId={chat.id}
          hasOlder={hasOlder}
          loading={loading}
          onLoadOlder={() => loadOlder(search)}
          onImageClick={setLightboxSrc}
          onToggleStar={handleToggleStar}
          jumpToTopSignal={jumpToTopSignal}
          searchQuery={search.length >= 2 ? search : undefined}
          highlightSortOrder={highlightSortOrder}
        />

        {lightboxSrc && (
          <Lightbox
            src={lightboxSrc}
            onClose={() => setLightboxSrc(null)}
            images={chatImageUrls}
            onNavigate={setLightboxSrc}
          />
        )}
      </main>

      {mediaPanelOpen && (
        <MediaPanel
          chatId={chat.id}
          onClose={() => setMediaPanelOpen(false)}
          onImageClick={setLightboxSrc}
          onGoToMessage={handleGoToMessage}
        />
      )}

      {starredPanelOpen && (
        <StarredPanel
          chatId={chat.id}
          refreshKey={starredRefreshKey}
          onClose={() => setStarredPanelOpen(false)}
          onImageClick={setLightboxSrc}
          onToggleStar={handleToggleStar}
        />
      )}

      {timePanelOpen && (
        <TimeNavigatorPanel
          activeLabel={activePeriodLabel}
          loading={timelineLoading}
          months={timelineMonths}
          years={timelineYears}
          days={timelineDays}
          onClose={() => setTimePanelOpen(false)}
          onSelectMonth={handleSelectMonthFromTimeline}
          onSelectYear={handleSelectYearFromTimeline}
          onSelectDay={handleSelectDayFromTimeline}
          onClearFilter={handleClearPeriodFilter}
        />
      )}
    </div>
  );
}
