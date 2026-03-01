import { useEffect, useState } from 'react';
import { getStarredMessages, type MessageRow } from '../../api/client';
import { MediaContent } from '../Media/MediaRenderers';
import { CloseIcon, StarFilledIcon } from '../Icons';

interface Props {
  chatId: number;
  refreshKey: number;
  onClose: () => void;
  onImageClick: (src: string) => void;
  onToggleStar: (messageId: number, nextStarred: boolean) => Promise<boolean> | void;
}

function formatDateTime(value: string): string {
  try {
    const date = new Date(value);
    return date.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return value;
  }
}

function messagePreview(msg: MessageRow): string {
  const attachmentOnly = /<(?:anexado|attached|adjunto):\s*[^>]+>/i.test(msg.content.trim());
  if (attachmentOnly) {
    return '[midia]';
  }
  return msg.content || '[mensagem sem texto]';
}

function senderLabel(msg: MessageRow): string {
  if (msg.is_system) return 'Sistema';
  if (msg.is_from_me) return 'Voce';
  return msg.sender || 'Contato';
}

export function StarredPanel({ chatId, refreshKey, onClose, onImageClick, onToggleStar }: Props) {
  const [items, setItems] = useState<MessageRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [removingId, setRemovingId] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;

    getStarredMessages(chatId, 0, 500)
      .then((data) => {
        if (!cancelled) {
          setItems(data.messages);
        }
      })
      .catch((err) => {
        console.error('Failed to load starred messages:', err);
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [chatId, refreshKey]);

  const handleUnstar = async (messageId: number) => {
    setRemovingId(messageId);
    try {
      const result = await onToggleStar(messageId, false);
      if (result === false) {
        return;
      }
      setItems((prev) => prev.filter((item) => item.id !== messageId));
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <aside className="starred-panel">
      <div className="starred-panel-header">
        <button onClick={onClose} title="Fechar"><CloseIcon size={20} /></button>
        <h3>Mensagens favoritas</h3>
      </div>

      <div className="starred-panel-content">
        {loading && <div className="starred-empty">Carregando...</div>}
        {!loading && items.length === 0 && <div className="starred-empty">Nenhuma mensagem favoritada</div>}

        {!loading && items.length > 0 && (
          <div className="starred-list">
            {items.map((msg) => {
              const hasMedia = !!(msg.media_id && msg.media_filename && msg.media_type);
              return (
                <article key={msg.id} className="starred-item">
                  <div className="starred-item-top">
                    <strong>{senderLabel(msg)}</strong>
                    <span>{formatDateTime(msg.timestamp)}</span>
                    <button
                      className="starred-unstar"
                      onClick={() => handleUnstar(msg.id)}
                      disabled={removingId === msg.id}
                      title="Remover dos favoritos"
                    >
                      <StarFilledIcon size={16} />
                    </button>
                  </div>

                  {hasMedia && (
                    <div className="starred-item-media">
                      <MediaContent
                        chatId={chatId}
                        filename={msg.media_filename!}
                        mediaType={msg.media_type!}
                        onImageClick={onImageClick}
                      />
                    </div>
                  )}

                  <p className="starred-item-text">{messagePreview(msg)}</p>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
