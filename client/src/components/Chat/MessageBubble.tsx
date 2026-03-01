import type { MessageRow } from '../../api/client';
import { MediaContent } from '../Media/MediaRenderers';
import { StarIcon, StarFilledIcon, DoubleCheckIcon } from '../Icons';
import { getColorForName } from '../Avatar';

interface Props {
  msg: MessageRow;
  isFirst: boolean;
  chatId: number;
  onImageClick: (src: string) => void;
  onVideoExpand: (src: string) => void;
  onToggleStar: (messageId: number, nextStarred: boolean) => Promise<boolean> | void;
  searchQuery?: string;
}

function formatTime(timestamp: string): string {
  try {
    const d = new Date(timestamp);
    return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function escapeHtml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function formatContent(text: string, searchQuery?: string): string {
  let html = escapeHtml(text);
  // Links
  html = html.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
  // Bold
  html = html.replace(/\*(.*?)\*/g, '<strong>$1</strong>');
  // Italic
  html = html.replace(/_(.*?)_/g, '<em>$1</em>');

  // Highlight search
  if (searchQuery) {
    const escaped = searchQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    html = html.replace(new RegExp(`(${escaped})`, 'gi'), '<span class="hl">$1</span>');
  }

  return html;
}

export function MessageBubble({ msg, isFirst, chatId, onImageClick, onVideoExpand, onToggleStar, searchQuery }: Props) {
  if (msg.is_system) {
    return <div className="system-msg">{msg.content}</div>;
  }

  const isMe = !!msg.is_from_me;
  const isStarred = !!msg.is_starred;
  const tailClass = isFirst ? (isMe ? 'tail-out' : 'tail-in') : '';
  const rowClass = `msg-row ${isMe ? 'sent' : 'received'} ${isFirst ? 'tail' : ''} ${tailClass}`;

  const hasMedia = msg.media_id && msg.media_filename && msg.media_type;
  const isSticker = msg.media_type === 'sticker';

  const senderColor = msg.sender ? getColorForName(msg.sender) : '#f39c12';

  return (
    <div className={rowClass}>
      <div className={`bubble${isSticker ? ' sticker-bubble' : ''}`}>
        {!isMe && isFirst && msg.sender && (
          <div className="sender" style={{ color: senderColor }}>{msg.sender}</div>
        )}
        {hasMedia && (
          <MediaContent
            chatId={chatId}
            filename={msg.media_filename!}
            mediaType={msg.media_type!}
            onImageClick={onImageClick}
            onVideoExpand={onVideoExpand}
          />
        )}
        {/* Don't show text content for pure media attachment markers */}
        {(!hasMedia || !msg.content.includes('<anexado:')) && (
          <span
            className="msg-text"
            dangerouslySetInnerHTML={{ __html: formatContent(msg.content, searchQuery) }}
          />
        )}
        <div className={`bubble-actions${isStarred ? ' starred' : ''}`}>
          <button
            className={`star-toggle${isStarred ? ' active' : ''}`}
            title={isStarred ? 'Remover dos favoritos' : 'Favoritar mensagem'}
            aria-label={isStarred ? 'Remover dos favoritos' : 'Favoritar mensagem'}
            onClick={(e) => {
              e.stopPropagation();
              void onToggleStar(msg.id, !isStarred);
            }}
          >
            {isStarred ? <StarFilledIcon size={14} /> : <StarIcon size={14} />}
          </button>
        </div>
        <div className="meta">
          <span>{formatTime(msg.timestamp)}</span>
          {isStarred ? <span className="star-indicator"><StarFilledIcon size={11} /></span> : null}
          {msg.has_edited_marker ? <span style={{ fontSize: 10, opacity: 0.7, marginRight: 2 }}>editada</span> : null}
          {isMe && <span style={{ color: '#53bdeb' }}><DoubleCheckIcon size={16} /></span>}
        </div>
      </div>
    </div>
  );
}
