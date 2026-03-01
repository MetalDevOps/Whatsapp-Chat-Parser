import { useEffect, useState, useCallback, useRef } from 'react';
import toast from 'react-hot-toast';
import { useMessages } from '../../hooks/useMessages';
import { usePanelState } from '../../hooks/usePanelState';
import { useTimeline } from '../../hooks/useTimeline';
import { useLightbox } from '../../hooks/useLightbox';
import {
  deleteChat,
  setMessageStar,
  setChatPin,
  setChatMyName,
  type ChatSummary,
} from '../../api/client';
import { MessageList } from './MessageList';
import { MediaPanel } from './MediaPanel';
import { StarredPanel } from './StarredPanel';
import { TimeNavigatorPanel } from './TimeNavigatorPanel';
import { Lightbox, VideoLightbox } from '../Media/MediaRenderers';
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
  EditIcon,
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

  const { activePanel, openPanel, closePanel, togglePanel } = usePanelState();
  const { lightboxSrc, allImageUrls, openLightbox, closeLightbox } = useLightbox(chat.id, messages);

  const [search, setSearch] = useState('');
  const [searchActive, setSearchActive] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [starredRefreshKey, setStarredRefreshKey] = useState(0);
  const [jumpToTopSignal, setJumpToTopSignal] = useState(0);
  const [highlightSortOrder, setHighlightSortOrder] = useState<number | null>(null);
  const [videoLightboxSrc, setVideoLightboxSrc] = useState<string | null>(null);

  const timeline = useTimeline({
    chatId: chat.id,
    isOpen: activePanel === 'timeline',
    loadPeriodFromStart,
    loadInitial,
    onPanelClose: closePanel,
  });

  useEffect(() => {
    loadInitial(chat.id, '', null);
    closePanel();
  }, [chat.id, loadInitial, closePanel]);

  const searchTimerRef = useRef<ReturnType<typeof setTimeout>>();
  const handleSearch = useCallback((q: string) => {
    setSearch(q);
    clearTimeout(searchTimerRef.current);
    searchTimerRef.current = setTimeout(() => {
      if (q.length >= 2) {
        loadInitial(chat.id, q);
      } else if (q.length === 0) {
        loadInitial(chat.id);
      }
    }, 300);
  }, [chat.id, loadInitial]);

  const handleTogglePin = async () => {
    try {
      await setChatPin(chat.id, !chat.is_pinned);
      onChatUpdated?.();
    } catch (error: unknown) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleGoToMessage = useCallback(async (sortOrder: number) => {
    closePanel();

    const ok = await jumpToSortOrder(chat.id, sortOrder);
    if (ok) {
      setHighlightSortOrder(sortOrder);
      setTimeout(() => setHighlightSortOrder(null), 3000);
    }
  }, [chat.id, jumpToSortOrder, closePanel]);

  const handleEditMyName = async () => {
    const current = chat.my_name || '';
    const newName = prompt('Seu nome exato no chat:', current);
    if (newName === null || newName.trim() === '' || newName.trim() === current) return;
    try {
      await setChatMyName(chat.id, newName.trim());
      toast.success('Nome atualizado. Recarregando mensagens...');
      onChatUpdated?.();
      loadInitial(chat.id, search.length >= 2 ? search : '');
    } catch (error: unknown) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleDelete = async () => {
    if (!confirm(`Deletar chat "${chat.name}"? Esta acao nao pode ser desfeita.`)) return;
    try {
      await deleteChat(chat.id);
      onDeleted();
    } catch (error: unknown) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleToggleStar = useCallback(async (messageId: number, nextStarred: boolean) => {
    try {
      const updated = await setMessageStar(chat.id, messageId, nextStarred);
      updateStarState(updated.messageId, !!updated.is_starred, updated.starred_at);
      setStarredRefreshKey((prev) => prev + 1);
      return true;
    } catch (error: unknown) {
      toast.error(getErrorMessage(error));
      return false;
    }
  }, [chat.id, updateStarState]);

  const handleGoToBeginning = useCallback(async () => {
    const ok = await jumpToConversationStart(search);
    if (ok) {
      setJumpToTopSignal((prev) => prev + 1);
    }
  }, [jumpToConversationStart, search]);

  const handleClearSearch = useCallback(() => {
    setSearchActive(false);
    setSearch('');
    loadInitial(chat.id);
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
            <button onClick={() => togglePanel('media')} title="Midias"><MediaIcon size={20} /></button>
            <button onClick={() => setSearchActive(!searchActive)} title="Buscar"><SearchIcon size={20} /></button>
            <button onClick={handleGoToBeginning} title="Ir para o começo"><JumpTopIcon size={20} /></button>
            <button onClick={() => openPanel('timeline')} title="Navegar por período"><TimelineIcon size={20} /></button>
            <div className="menu-container">
              <button onClick={() => setMenuOpen(!menuOpen)} title="Menu"><MenuIcon size={20} /></button>
              {menuOpen && (
                <div className="dropdown-menu show">
                  <button className="menu-item" onClick={() => { setMenuOpen(false); handleTogglePin(); }}>
                    <PinIcon size={16} /> {chat.is_pinned ? 'Desfixar chat' : 'Fixar chat'}
                  </button>
                  <button className="menu-item" onClick={() => { setMenuOpen(false); openPanel('timeline'); }}>
                    <TimelineIcon size={16} /> Navegar por período
                  </button>
                  <button className="menu-item" onClick={() => { setMenuOpen(false); openPanel('starred'); }}>
                    <StarFilledIcon size={16} /> Mensagens favoritas
                  </button>
                  <button className="menu-item" onClick={() => { setMenuOpen(false); handleEditMyName(); }}>
                    <EditIcon size={16} /> Meu nome no chat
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
              <button onClick={handleClearSearch}><BackIcon size={18} /></button>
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

        {timeline.activePeriodLabel && (
          <div className="period-filter-banner">
            <span>Periodo: {timeline.activePeriodLabel}</span>
            <button onClick={timeline.clearPeriodFilter}>Limpar</button>
          </div>
        )}

        <MessageList
          messages={messages}
          chatId={chat.id}
          hasOlder={hasOlder}
          loading={loading}
          onLoadOlder={() => loadOlder(search)}
          onImageClick={openLightbox}
          onVideoExpand={setVideoLightboxSrc}
          onToggleStar={handleToggleStar}
          jumpToTopSignal={jumpToTopSignal}
          searchQuery={search.length >= 2 ? search : undefined}
          highlightSortOrder={highlightSortOrder}
        />

        {lightboxSrc && (
          <Lightbox
            src={lightboxSrc}
            onClose={closeLightbox}
            images={allImageUrls}
            onNavigate={openLightbox}
          />
        )}

        {videoLightboxSrc && (
          <VideoLightbox
            src={videoLightboxSrc}
            onClose={() => setVideoLightboxSrc(null)}
          />
        )}
      </main>

      {activePanel === 'media' && (
        <MediaPanel
          chatId={chat.id}
          onClose={closePanel}
          onImageClick={openLightbox}
          onGoToMessage={handleGoToMessage}
        />
      )}

      {activePanel === 'starred' && (
        <StarredPanel
          chatId={chat.id}
          refreshKey={starredRefreshKey}
          onClose={closePanel}
          onImageClick={openLightbox}
          onToggleStar={handleToggleStar}
        />
      )}

      {activePanel === 'timeline' && (
        <TimeNavigatorPanel
          activeLabel={timeline.activePeriodLabel}
          loading={timeline.loading}
          months={timeline.months}
          years={timeline.years}
          days={timeline.days}
          onClose={closePanel}
          onSelectMonth={timeline.selectMonth}
          onSelectYear={timeline.selectYear}
          onSelectDay={timeline.selectDay}
          onClearFilter={timeline.clearPeriodFilter}
        />
      )}
    </div>
  );
}
