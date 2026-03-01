import { useState, useCallback } from 'react';
import { useChats } from '../hooks/useChats';
import { getChat, type ChatSummary } from '../api/client';
import { Sidebar } from './Sidebar/Sidebar';
import { ChatView } from './Chat/ChatView';

export function Layout() {
  const { chats, refresh } = useChats();
  const [activeChat, setActiveChat] = useState<ChatSummary | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleSelectChat = useCallback(async (id: number) => {
    try {
      const chat = await getChat(id);
      setActiveChat(chat);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const handleUploaded = useCallback(async (chatId: number) => {
    await refresh();
    handleSelectChat(chatId);
  }, [refresh, handleSelectChat]);

  const handleDeleted = useCallback(async () => {
    setActiveChat(null);
    await refresh();
  }, [refresh]);

  return (
    <div className="app-layout">
      <Sidebar
        chats={chats}
        activeChatId={activeChat?.id ?? null}
        onSelectChat={handleSelectChat}
        onUploaded={handleUploaded}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {activeChat ? (
        <ChatView
          key={activeChat.id}
          chat={activeChat}
          onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          onDeleted={handleDeleted}
          onChatUpdated={async () => {
            await refresh();
            const updated = await getChat(activeChat.id);
            setActiveChat(updated);
          }}
        />
      ) : (
        <main className="chat-interface">
          <div className="chat-bg" />
          <div className="empty-placeholder">
            <div className="illustration" style={{ fontSize: 80, opacity: 0.3 }}>💬</div>
            <h1>WhatsApp Chat Viewer</h1>
            <p>Importe um arquivo ZIP de chat exportado do WhatsApp para começar.</p>
            <button
              className="mobile-menu"
              style={{ display: 'block', marginTop: 20, fontSize: 16 }}
              onClick={() => setSidebarOpen(true)}
            >
              Abrir painel
            </button>
          </div>
        </main>
      )}
    </div>
  );
}
