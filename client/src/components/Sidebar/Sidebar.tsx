import { UploadPanel } from './UploadPanel';
import { ChatList } from './ChatList';
import { ChatListSkeleton } from '../Skeletons';
import { useChatStore } from '../../store/chatStore';
import type { ChatSummary } from '../../api/client';
import { ChatIcon } from '../Icons';

interface Props {
  chats: ChatSummary[];
  activeChatId: number | null;
  onSelectChat: (id: number) => void;
  onUploaded: (chatId: number) => void;
  open: boolean;
  onClose: () => void;
}

export function Sidebar({ chats, activeChatId, onSelectChat, onUploaded, open, onClose }: Props) {
  const { loading } = useChatStore();

  return (
    <>
      <aside className={`sidebar${open ? ' active' : ''}`}>
        <header className="sidebar-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 500, fontSize: 18 }}>
            <ChatIcon size={20} />
            Chats
          </div>
        </header>
        <div className="sidebar-content">
          <UploadPanel onUploaded={onUploaded} />
          {loading && chats.length === 0
            ? <ChatListSkeleton />
            : <ChatList chats={chats} activeChatId={activeChatId} onSelect={(id) => { onSelectChat(id); onClose(); }} />
          }
        </div>
      </aside>
      <button
        className={`sidebar-backdrop${open ? ' active' : ''}`}
        onClick={onClose}
        aria-label="Fechar sidebar"
      />
    </>
  );
}
