import { UploadPanel } from './UploadPanel';
import { ChatList } from './ChatList';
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
          <ChatList chats={chats} activeChatId={activeChatId} onSelect={(id) => { onSelectChat(id); onClose(); }} />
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
