import { create } from 'zustand';
import { getChats, getChat, type ChatSummary } from '../api/client';

interface ChatStore {
  chats: ChatSummary[];
  activeChat: ChatSummary | null;
  loading: boolean;
  sidebarOpen: boolean;

  refreshChats: () => Promise<void>;
  setActiveChat: (id: number) => Promise<void>;
  clearActiveChat: () => void;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
}

export const useChatStore = create<ChatStore>((set, get) => ({
  chats: [],
  activeChat: null,
  loading: true,
  sidebarOpen: false,

  refreshChats: async () => {
    set({ loading: true });
    try {
      const data = await getChats();
      set({ chats: data });
    } catch (err) {
      console.error('Failed to load chats:', err);
    } finally {
      set({ loading: false });
    }
  },

  setActiveChat: async (id: number) => {
    try {
      const chat = await getChat(id);
      set({ activeChat: chat });
    } catch (err) {
      console.error('Failed to load chat:', err);
    }
  },

  clearActiveChat: () => set({ activeChat: null }),
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
}));
