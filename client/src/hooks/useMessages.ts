import { useState, useCallback, useRef } from 'react';
import { getMessages, type DateFilter, type MessageRow } from '../api/client';

const PAGE_SIZE = 80;

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}

export function useMessages(chatId: number | null) {
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [hasOlder, setHasOlder] = useState(false);
  const offsetRef = useRef(0);
  const activeDateFilterRef = useRef<DateFilter | undefined>(undefined);
  const abortRef = useRef<AbortController | null>(null);

  const loadInitial = useCallback(async (
    id: number,
    search = '',
    dateFilter?: DateFilter | null,
    position: 'recent' | 'start' = 'recent',
  ) => {
    // Abort previous request
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const { signal } = controller;

    const effectiveDateFilter = dateFilter === undefined
      ? activeDateFilterRef.current
      : dateFilter ?? undefined;

    if (dateFilter !== undefined) {
      activeDateFilterRef.current = dateFilter ?? undefined;
    }

    setLoading(true);
    try {
      const probe = await getMessages(id, 0, 1, search, effectiveDateFilter, signal);
      const t = probe.total;
      setTotal(t);

      const startOffset = position === 'start' ? 0 : Math.max(0, t - PAGE_SIZE);
      const res = await getMessages(id, startOffset, PAGE_SIZE, search, effectiveDateFilter, signal);
      setMessages(res.messages);
      offsetRef.current = startOffset;
      setHasOlder(startOffset > 0);
    } catch (err) {
      if (isAbortError(err)) return;
      console.error('Failed to load messages:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadOlder = useCallback(async (search = '') => {
    if (!chatId || loading || !hasOlder) return;
    setLoading(true);
    try {
      const newOffset = Math.max(0, offsetRef.current - PAGE_SIZE);
      const limit = offsetRef.current - newOffset;
      if (limit <= 0) {
        setHasOlder(false);
        setLoading(false);
        return;
      }
      const res = await getMessages(
        chatId,
        newOffset,
        limit,
        search,
        activeDateFilterRef.current,
        abortRef.current?.signal,
      );
      setMessages(prev => [...res.messages, ...prev]);
      offsetRef.current = newOffset;
      setHasOlder(newOffset > 0);
    } catch (err) {
      if (isAbortError(err)) return;
      console.error('Failed to load older messages:', err);
    } finally {
      setLoading(false);
    }
  }, [chatId, loading, hasOlder]);

  const updateStarState = useCallback((messageId: number, isStarred: boolean, starredAt: string | null) => {
    setMessages((prev) => prev.map((message) => (
      message.id === messageId
        ? { ...message, is_starred: isStarred ? 1 : 0, starred_at: starredAt }
        : message
    )));
  }, []);

  const jumpToConversationStart = useCallback(async (search = '') => {
    if (!chatId || loading) return false;
    if (offsetRef.current <= 0) return true;

    setLoading(true);
    try {
      let currentOffset = offsetRef.current;
      let allMessages = messages;
      const signal = abortRef.current?.signal;

      while (currentOffset > 0) {
        const newOffset = Math.max(0, currentOffset - PAGE_SIZE);
        const limit = currentOffset - newOffset;
        const res = await getMessages(
          chatId,
          newOffset,
          limit,
          search,
          activeDateFilterRef.current,
          signal,
        );
        allMessages = [...res.messages, ...allMessages];
        currentOffset = newOffset;
      }

      setMessages(allMessages);
      offsetRef.current = 0;
      setHasOlder(false);
      return true;
    } catch (err) {
      if (isAbortError(err)) return false;
      console.error('Failed to jump to conversation start:', err);
      return false;
    } finally {
      setLoading(false);
    }
  }, [chatId, loading, messages]);

  const loadPeriodFromStart = useCallback(async (
    id: number,
    dateFilter: DateFilter,
    search = '',
  ) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const { signal } = controller;

    activeDateFilterRef.current = dateFilter;
    setLoading(true);

    try {
      const probe = await getMessages(id, 0, 1, search, dateFilter, signal);
      const totalInRange = probe.total;
      setTotal(totalInRange);

      if (totalInRange === 0) {
        setMessages([]);
        offsetRef.current = 0;
        setHasOlder(false);
        return true;
      }

      let currentOffset = Math.max(0, totalInRange - PAGE_SIZE);
      let allMessages = (
        await getMessages(id, currentOffset, PAGE_SIZE, search, dateFilter, signal)
      ).messages;

      while (currentOffset > 0) {
        const newOffset = Math.max(0, currentOffset - PAGE_SIZE);
        const limit = currentOffset - newOffset;
        const res = await getMessages(id, newOffset, limit, search, dateFilter, signal);
        allMessages = [...res.messages, ...allMessages];
        currentOffset = newOffset;
      }

      setMessages(allMessages);
      offsetRef.current = 0;
      setHasOlder(false);
      return true;
    } catch (err) {
      if (isAbortError(err)) return false;
      console.error('Failed to load messages by period:', err);
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  const jumpToSortOrder = useCallback(async (id: number, sortOrder: number) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const { signal } = controller;

    setLoading(true);
    activeDateFilterRef.current = undefined;

    try {
      const probe = await getMessages(id, 0, 1, '', undefined, signal);
      const t = probe.total;
      setTotal(t);

      const halfPage = Math.floor(PAGE_SIZE / 2);
      const startOffset = Math.max(0, sortOrder - halfPage);

      const res = await getMessages(id, startOffset, PAGE_SIZE, '', undefined, signal);
      setMessages(res.messages);
      offsetRef.current = startOffset;
      setHasOlder(startOffset > 0);
      return true;
    } catch (err) {
      if (isAbortError(err)) return false;
      console.error('Failed to jump to sort order:', err);
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  return {
    messages,
    total,
    loading,
    hasOlder,
    loadInitial,
    loadOlder,
    updateStarState,
    jumpToConversationStart,
    loadPeriodFromStart,
    jumpToSortOrder,
  };
}
