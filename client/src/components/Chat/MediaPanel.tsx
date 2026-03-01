import { useEffect, useState, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { getChatMedia, mediaUrl, type MediaItem } from '../../api/client';
import { CloseIcon, GoToMessageIcon, PlayIcon } from '../Icons';
import { AudioPlayerCustom } from '../Media/AudioPlayerCustom';
import { VideoPlayerCustom } from '../Media/VideoPlayerCustom';

interface Props {
  chatId: number;
  onClose: () => void;
  onImageClick: (src: string) => void;
  onGoToMessage: (sortOrder: number) => void;
}

type TabType = 'photo' | 'video' | 'sticker' | 'audio';

const TABS: { key: TabType; label: string }[] = [
  { key: 'photo', label: 'Fotos' },
  { key: 'video', label: 'Videos' },
  { key: 'sticker', label: 'Stickers' },
  { key: 'audio', label: 'Audios' },
];

const PAGE_SIZE = 50;

export function MediaPanel({ chatId, onClose, onImageClick, onGoToMessage }: Props) {
  const [activeTab, setActiveTab] = useState<TabType>('photo');
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [expandedVideo, setExpandedVideo] = useState<string | null>(null);
  const offsetRef = useRef(0);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const loadPage = useCallback(async (tab: TabType, offset: number, append: boolean) => {
    setLoading(true);
    try {
      const res = await getChatMedia(chatId, tab, offset, PAGE_SIZE);
      setItems(prev => append ? [...prev, ...res.media] : res.media);
      setHasMore(res.hasMore);
      offsetRef.current = offset + res.media.length;
    } catch (err) {
      console.error('Failed to load media:', err);
    } finally {
      setLoading(false);
    }
  }, [chatId]);

  // Reset on tab change
  useEffect(() => {
    offsetRef.current = 0;
    loadPage(activeTab, 0, false);
  }, [chatId, activeTab, loadPage]);

  // Infinite scroll via IntersectionObserver
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && hasMore && !loading) {
          loadPage(activeTab, offsetRef.current, true);
        }
      },
      { rootMargin: '200px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loading, activeTab, loadPage]);

  const handleGoTo = (item: MediaItem) => {
    if (item.message_sort_order != null) {
      onGoToMessage(item.message_sort_order);
    }
  };

  const renderGrid = () => {
    if (loading && items.length === 0) return <div className="media-panel-empty">Carregando...</div>;
    if (items.length === 0) return <div className="media-panel-empty">Nenhuma midia encontrada</div>;

    if (activeTab === 'photo' || activeTab === 'sticker') {
      return (
        <div className="media-grid">
          {items.map(item => (
            <div key={item.id} className="media-grid-item">
              <img
                src={mediaUrl(chatId, item.original_filename)}
                alt={item.original_filename}
                loading="lazy"
                onClick={() => onImageClick(mediaUrl(chatId, item.original_filename))}
              />
              {item.message_sort_order != null && (
                <button
                  className="media-goto-btn"
                  title="Ir ate a mensagem"
                  onClick={(e) => { e.stopPropagation(); handleGoTo(item); }}
                >
                  <GoToMessageIcon size={14} />
                </button>
              )}
            </div>
          ))}
        </div>
      );
    }

    if (activeTab === 'video') {
      return (
        <div className="media-video-grid">
          {items.map(item => (
            <VideoGridItem
              key={item.id}
              src={mediaUrl(chatId, item.original_filename)}
              onOpen={setExpandedVideo}
              onGoTo={item.message_sort_order != null ? () => handleGoTo(item) : undefined}
            />
          ))}
        </div>
      );
    }

    if (activeTab === 'audio') {
      return (
        <div>
          {items.map(item => (
            <div key={item.id} className="media-audio-player">
              <AudioPlayerCustom src={mediaUrl(chatId, item.original_filename)} />
              <div className="media-audio-info">
                <p>{item.original_filename}</p>
                {item.message_sort_order != null && (
                  <button
                    className="media-goto-btn"
                    title="Ir ate a mensagem"
                    onClick={() => handleGoTo(item)}
                  >
                    <GoToMessageIcon size={14} /> Ir ate a mensagem
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      );
    }

    return null;
  };

  return (
    <div className="media-panel">
      <div className="media-panel-header">
        <button onClick={onClose} title="Fechar"><CloseIcon size={20} /></button>
        <h3>Midia</h3>
      </div>

      <div className="media-panel-tabs">
        {TABS.map(tab => (
          <button
            key={tab.key}
            className={activeTab === tab.key ? 'active' : ''}
            onClick={() => setActiveTab(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="media-panel-content">
        {renderGrid()}
        <div ref={sentinelRef} style={{ height: 1 }} />
        {loading && items.length > 0 && (
          <div className="media-panel-empty">Carregando mais...</div>
        )}
      </div>

      {expandedVideo && (
        <VideoLightbox
          src={expandedVideo}
          videos={items.map(i => mediaUrl(chatId, i.original_filename))}
          onNavigate={setExpandedVideo}
          onClose={() => setExpandedVideo(null)}
        />
      )}
    </div>
  );
}

function VideoGridItem({ src, onOpen, onGoTo }: { src: string; onOpen: (src: string) => void; onGoTo?: () => void }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [visible, setVisible] = useState(false);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setVisible(true); observer.disconnect(); } },
      { rootMargin: '200px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const formatDur = (s: number) => {
    if (!isFinite(s) || s < 0) return '0:00';
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, '0')}`;
  };

  return (
    <div ref={containerRef} className="media-video-grid-item" onClick={() => onOpen(src)}>
      {visible && (
        <video
          ref={videoRef}
          src={src}
          preload="metadata"
          muted
          onLoadedMetadata={() => {
            if (videoRef.current) setDuration(videoRef.current.duration);
          }}
        />
      )}
      <div className="video-thumb-overlay">
        <PlayIcon size={32} />
      </div>
      {duration > 0 && (
        <span className="video-duration-badge">{formatDur(duration)}</span>
      )}
      {onGoTo && (
        <button
          className="media-goto-btn"
          title="Ir ate a mensagem"
          onClick={(e) => { e.stopPropagation(); onGoTo(); }}
        >
          <GoToMessageIcon size={14} />
        </button>
      )}
    </div>
  );
}

function VideoLightbox({ src, videos, onNavigate, onClose }: {
  src: string;
  videos?: string[];
  onNavigate?: (src: string) => void;
  onClose: () => void;
}) {
  const currentIndex = videos ? videos.indexOf(src) : -1;
  const hasPrev = currentIndex > 0;
  const hasNext = videos ? currentIndex < videos.length - 1 : false;

  const goPrev = useCallback(() => {
    if (hasPrev && videos && onNavigate) onNavigate(videos[currentIndex - 1]);
  }, [hasPrev, videos, onNavigate, currentIndex]);

  const goNext = useCallback(() => {
    if (hasNext && videos && onNavigate) onNavigate(videos[currentIndex + 1]);
  }, [hasNext, videos, onNavigate, currentIndex]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') goPrev();
      if (e.key === 'ArrowRight') goNext();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose, goPrev, goNext]);

  const counter = videos && videos.length > 1
    ? `${currentIndex + 1} / ${videos.length}`
    : null;

  return createPortal(
    <div className="lightbox-overlay" onClick={onClose}>
      <div className="lightbox-topbar" onClick={e => e.stopPropagation()}>
        {counter && <span className="lightbox-counter">{counter}</span>}
        <button className="lightbox-close" onClick={onClose} title="Fechar (Esc)">
          <CloseIcon size={24} />
        </button>
      </div>

      {hasPrev && (
        <button
          className="lightbox-nav lightbox-nav-prev"
          onClick={e => { e.stopPropagation(); goPrev(); }}
          title="Anterior"
        >
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
      )}

      <div className="video-lightbox-content" onClick={e => e.stopPropagation()}>
        <VideoPlayerCustom key={src} src={src} />
      </div>

      {hasNext && (
        <button
          className="lightbox-nav lightbox-nav-next"
          onClick={e => { e.stopPropagation(); goNext(); }}
          title="Proximo"
        >
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      )}
    </div>,
    document.body,
  );
}
