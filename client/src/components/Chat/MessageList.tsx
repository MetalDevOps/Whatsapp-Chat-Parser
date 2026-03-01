import { useEffect, useRef, useCallback } from 'react';
import type { MessageRow } from '../../api/client';
import { MessageBubble } from './MessageBubble';
import { DateSeparator } from './DateSeparator';

interface Props {
  messages: MessageRow[];
  chatId: number;
  hasOlder: boolean;
  loading: boolean;
  onLoadOlder: () => void;
  onImageClick: (src: string) => void;
  onVideoExpand: (src: string) => void;
  onToggleStar: (messageId: number, nextStarred: boolean) => Promise<boolean> | void;
  jumpToTopSignal: number;
  searchQuery?: string;
  highlightSortOrder?: number | null;
}

function getDateKey(timestamp: string): string {
  return timestamp.split('T')[0] || '';
}

export function MessageList({
  messages,
  chatId,
  hasOlder,
  loading,
  onLoadOlder,
  onImageClick,
  onVideoExpand,
  onToggleStar,
  jumpToTopSignal,
  searchQuery,
  highlightSortOrder,
}: Props) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const isInitialLoad = useRef(true);
  const prevScrollHeightRef = useRef(0);
  const isLoadingOlder = useRef(false);

  // Scroll to bottom on initial load.
  // Uses ResizeObserver to keep at bottom while lazy images load and change height.
  useEffect(() => {
    if (isInitialLoad.current && messages.length > 0) {
      isInitialLoad.current = false;
      const el = viewportRef.current;
      if (!el) return;

      el.scrollTop = el.scrollHeight;

      const listEl = el.querySelector('.message-list');
      if (!listEl) return;

      const observer = new ResizeObserver(() => {
        el.scrollTop = el.scrollHeight;
      });
      observer.observe(listEl);

      // Stop after content has settled
      const timeout = setTimeout(() => observer.disconnect(), 1500);

      return () => {
        observer.disconnect();
        clearTimeout(timeout);
      };
    }
  }, [messages]);

  // Preserve scroll position when older messages are prepended
  useEffect(() => {
    if (isLoadingOlder.current && viewportRef.current) {
      const el = viewportRef.current;
      const newScrollHeight = el.scrollHeight;
      const diff = newScrollHeight - prevScrollHeightRef.current;
      el.scrollTop += diff;
      isLoadingOlder.current = false;
    }
  }, [messages]);

  // Reset on chat change
  useEffect(() => {
    isInitialLoad.current = true;
  }, [chatId]);

  // Jump to the beginning of conversation when requested by parent.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || jumpToTopSignal === 0) return;

    const raf = requestAnimationFrame(() => {
      el.scrollTop = 0;
      isInitialLoad.current = false;
    });

    return () => cancelAnimationFrame(raf);
  }, [jumpToTopSignal]);

  // Scroll to highlighted message (from "go to message" in media panel)
  useEffect(() => {
    if (highlightSortOrder == null || messages.length === 0) return;

    const raf = requestAnimationFrame(() => {
      const el = viewportRef.current;
      if (!el) return;
      const target = el.querySelector(`[data-sort-order="${highlightSortOrder}"]`);
      if (target) {
        target.scrollIntoView({ block: 'center', behavior: 'smooth' });
        target.classList.add('message-highlight');
        setTimeout(() => target.classList.remove('message-highlight'), 3000);
      }
    });

    return () => cancelAnimationFrame(raf);
  }, [highlightSortOrder, messages]);

  const handleScroll = useCallback(() => {
    const el = viewportRef.current;
    if (!el || loading || !hasOlder) return;

    // Load older when near top
    if (el.scrollTop < 200) {
      prevScrollHeightRef.current = el.scrollHeight;
      isLoadingOlder.current = true;
      onLoadOlder();
    }
  }, [loading, hasOlder, onLoadOlder]);

  let lastDate = '';
  let lastSender: string | null = null;

  return (
    <div className="messages-viewport" ref={viewportRef} onScroll={handleScroll}>
      <div className="message-list">
        {loading && hasOlder && (
          <div style={{ textAlign: 'center', padding: 16, color: 'var(--text-secondary)' }}>
            Carregando...
          </div>
        )}
        {messages.map((msg) => {
          const dateKey = getDateKey(msg.timestamp);
          const showDate = dateKey !== lastDate;
          if (showDate) lastDate = dateKey;

          const isFirst = msg.sender !== lastSender || showDate || msg.is_system;
          lastSender = msg.is_system ? null : msg.sender;

          return (
            <div key={msg.id} data-sort-order={msg.sort_order}>
              {showDate && <DateSeparator date={msg.timestamp} />}
              <MessageBubble
                msg={msg}
                isFirst={!!isFirst}
                chatId={chatId}
                onImageClick={onImageClick}
                onVideoExpand={onVideoExpand}
                onToggleStar={onToggleStar}
                searchQuery={searchQuery}
              />
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
