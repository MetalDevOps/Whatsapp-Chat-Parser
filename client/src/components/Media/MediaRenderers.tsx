import { useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { mediaUrl } from '../../api/client';
import { AudioPlayerCustom } from './AudioPlayerCustom';
import { VideoPlayerCustom } from './VideoPlayerCustom';
import { CloseIcon } from '../Icons';

interface MediaProps {
  chatId: number;
  filename: string;
  mediaType: string;
  onImageClick?: (src: string) => void;
  onVideoExpand?: (src: string) => void;
}

export function MediaContent({ chatId, filename, mediaType, onImageClick, onVideoExpand }: MediaProps) {
  const src = mediaUrl(chatId, filename);

  if (mediaType === 'sticker') {
    return <StickerViewer src={src} />;
  }
  if (mediaType === 'photo' || mediaType === 'gif') {
    return <ImageViewer src={src} onClick={() => onImageClick?.(src)} />;
  }
  if (mediaType === 'video') {
    return <VideoPlayerCustom src={src} onExpand={onVideoExpand} />;
  }
  if (mediaType === 'audio') {
    return <AudioPlayerCustom src={src} />;
  }

  return <div className="media-fallback">{filename}</div>;
}

function ImageViewer({ src, onClick }: { src: string; onClick?: () => void }) {
  return (
    <img
      src={src}
      className="media-image"
      loading="lazy"
      onClick={onClick}
      style={{ cursor: 'pointer', maxWidth: '100%', borderRadius: 6, marginBottom: 4 }}
    />
  );
}

function StickerViewer({ src }: { src: string }) {
  return (
    <img
      src={src}
      className="media-sticker"
      loading="lazy"
      style={{ maxWidth: 180, maxHeight: 180, background: 'transparent' }}
    />
  );
}

/* ── Image Lightbox ── */

interface LightboxProps {
  src: string;
  onClose: () => void;
  images?: string[];
  onNavigate?: (src: string) => void;
}

export function Lightbox({ src, onClose, images, onNavigate }: LightboxProps) {
  const currentIndex = images ? images.indexOf(src) : -1;
  const hasPrev = currentIndex > 0;
  const hasNext = images ? currentIndex < images.length - 1 : false;

  const goPrev = useCallback(() => {
    if (hasPrev && images && onNavigate) {
      onNavigate(images[currentIndex - 1]);
    }
  }, [hasPrev, images, onNavigate, currentIndex]);

  const goNext = useCallback(() => {
    if (hasNext && images && onNavigate) {
      onNavigate(images[currentIndex + 1]);
    }
  }, [hasNext, images, onNavigate, currentIndex]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') goPrev();
      if (e.key === 'ArrowRight') goNext();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose, goPrev, goNext]);

  const counter = images && images.length > 1
    ? `${currentIndex + 1} / ${images.length}`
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

      <img src={src} className="lightbox-image" onClick={e => e.stopPropagation()} />

      {hasNext && (
        <button
          className="lightbox-nav lightbox-nav-next"
          onClick={e => { e.stopPropagation(); goNext(); }}
          title="Proxima"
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

/* ── Video Lightbox ── */

interface VideoLightboxProps {
  src: string;
  onClose: () => void;
}

export function VideoLightbox({ src, onClose }: VideoLightboxProps) {
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  return createPortal(
    <div className="lightbox-overlay" onClick={onClose}>
      <div className="lightbox-topbar" onClick={e => e.stopPropagation()}>
        <button className="lightbox-close" onClick={onClose} title="Fechar (Esc)">
          <CloseIcon size={24} />
        </button>
      </div>

      <div className="video-lightbox-content" onClick={e => e.stopPropagation()}>
        <VideoPlayerCustom key={src} src={src} />
      </div>
    </div>,
    document.body,
  );
}
