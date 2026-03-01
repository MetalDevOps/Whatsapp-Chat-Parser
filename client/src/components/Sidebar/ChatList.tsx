import { useRef, useCallback, type KeyboardEvent } from 'react';
import type { ChatSummary } from '../../api/client';
import { Avatar } from '../Avatar';
import { PinIcon } from '../Icons';

interface Props {
  chats: ChatSummary[];
  activeChatId: number | null;
  onSelect: (id: number) => void;
}

function formatTimestamp(value: string | null): string {
  if (!value) return '';
  try {
    const d = new Date(value);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays === 0) {
      return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    }
    if (diffDays === 1) return 'Ontem';
    if (diffDays < 7) {
      return d.toLocaleDateString('pt-BR', { weekday: 'short' });
    }
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  } catch {
    return '';
  }
}

function truncatePreview(text: string | null): string {
  if (!text) return '';
  const cleaned = text.replace(/<(?:anexado|attached|adjunto):\s*[^>]+>/gi, '[midia]').trim();
  return cleaned.length > 80 ? cleaned.slice(0, 80) + '...' : cleaned;
}

export function ChatList({ chats, activeChatId, onSelect }: Props) {
  const listRef = useRef<HTMLDivElement>(null);

  const handleKeyDown = useCallback((e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter') return;

    const items = listRef.current?.querySelectorAll<HTMLElement>('[role="option"]');
    if (!items || items.length === 0) return;

    const currentIndex = Array.from(items).findIndex(
      (el) => el === document.activeElement
    );

    if (e.key === 'Enter') {
      if (currentIndex >= 0) {
        items[currentIndex].click();
      }
      return;
    }

    e.preventDefault();
    let nextIndex: number;
    if (e.key === 'ArrowDown') {
      nextIndex = currentIndex < items.length - 1 ? currentIndex + 1 : 0;
    } else {
      nextIndex = currentIndex > 0 ? currentIndex - 1 : items.length - 1;
    }
    items[nextIndex].focus();
  }, []);

  if (chats.length === 0) {
    return <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-secondary)' }}>Nenhum chat importado</div>;
  }

  const pinned = chats.filter(c => c.is_pinned);
  const unpinned = chats.filter(c => !c.is_pinned);

  const renderItem = (chat: ChatSummary) => (
    <div
      key={chat.id}
      role="option"
      aria-selected={chat.id === activeChatId}
      tabIndex={0}
      className={`chat-item${chat.id === activeChatId ? ' active' : ''}`}
      onClick={() => onSelect(chat.id)}
    >
      <Avatar name={chat.contact_name} size={50} />
      <div className="chat-item-info">
        <div className="chat-item-top-row">
          <h4>
            {chat.is_pinned ? <PinIcon size={14} className="pin-indicator" /> : null}
            {chat.name}
          </h4>
          <span className="chat-item-time">{formatTimestamp(chat.last_message_at)}</span>
        </div>
        <span className="chat-item-preview">{truncatePreview(chat.last_message_preview) || `${chat.message_count.toLocaleString()} mensagens`}</span>
      </div>
    </div>
  );

  return (
    <div
      ref={listRef}
      className="chat-list"
      role="listbox"
      onKeyDown={handleKeyDown}
    >
      {pinned.length > 0 && (
        <>
          <div className="chat-list-section-label">Fixados</div>
          {pinned.map(renderItem)}
          {unpinned.length > 0 && <div className="chat-list-divider" />}
        </>
      )}
      {unpinned.map(renderItem)}
    </div>
  );
}
