import { useEffect, useCallback } from 'react';
import { useChatStore } from '../store/chatStore';
import { Sidebar } from './Sidebar/Sidebar';
import { ChatView } from './Chat/ChatView';
import { ErrorBoundary } from './ErrorBoundary';

export function Layout() {
  const {
    chats,
    activeChat,
    sidebarOpen,
    refreshChats,
    setActiveChat,
    clearActiveChat,
    setSidebarOpen,
    toggleSidebar,
  } = useChatStore();

  useEffect(() => { refreshChats(); }, [refreshChats]);

  const handleUploaded = useCallback(async (chatId: number) => {
    await refreshChats();
    setActiveChat(chatId);
  }, [refreshChats, setActiveChat]);

  const handleDeleted = useCallback(async () => {
    clearActiveChat();
    await refreshChats();
  }, [clearActiveChat, refreshChats]);

  const handleChatUpdated = useCallback(async () => {
    await refreshChats();
    if (activeChat) setActiveChat(activeChat.id);
  }, [refreshChats, activeChat, setActiveChat]);

  return (
    <div className="app-layout">
      <ErrorBoundary fallbackMessage="Erro no painel lateral">
        <Sidebar
          chats={chats}
          activeChatId={activeChat?.id ?? null}
          onSelectChat={(id) => { setActiveChat(id); setSidebarOpen(false); }}
          onUploaded={handleUploaded}
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />
      </ErrorBoundary>

      {activeChat ? (
        <ErrorBoundary fallbackMessage="Erro ao exibir o chat">
          <ChatView
            key={activeChat.id}
            chat={activeChat}
            onToggleSidebar={toggleSidebar}
            onDeleted={handleDeleted}
            onChatUpdated={handleChatUpdated}
          />
        </ErrorBoundary>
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
