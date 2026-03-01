import { useState, useEffect, useCallback, useMemo } from 'react';
import { getChatMedia, mediaUrl, type MessageRow } from '../api/client';

/**
 * Manages lightbox state with a complete list of all photo/gif URLs
 * for the chat, so prev/next navigation works across the entire chat.
 *
 * Uses loaded messages as an immediate fallback while the full list
 * is being fetched from the media API.
 */
export function useLightbox(chatId: number, messages: MessageRow[]) {
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [fetchedUrls, setFetchedUrls] = useState<string[]>([]);

  // Immediate fallback: URLs from currently loaded messages
  const messageImageUrls = useMemo(() => {
    return messages
      .filter(m => m.media_filename && (m.media_type === 'photo' || m.media_type === 'gif'))
      .map(m => mediaUrl(chatId, m.media_filename!));
  }, [messages, chatId]);

  // Eagerly fetch all photo/gif URLs when chat loads; reset on chat change
  useEffect(() => {
    setFetchedUrls([]);
    setLightboxSrc(null);

    let cancelled = false;

    async function fetchAll() {
      const urls: string[] = [];
      const limit = 200;

      for (const type of ['photo', 'gif'] as const) {
        let offset = 0;
        let hasMore = true;
        while (hasMore) {
          const res = await getChatMedia(chatId, type, offset, limit);
          for (const item of res.media) {
            urls.push(mediaUrl(chatId, item.original_filename));
          }
          hasMore = res.hasMore;
          offset += res.media.length;
        }
      }

      if (!cancelled) {
        setFetchedUrls(urls);
      }
    }

    fetchAll().catch((err) => {
      if (!cancelled) {
        console.error('Failed to fetch all media for lightbox:', err);
      }
    });

    return () => { cancelled = true; };
  }, [chatId]);

  // Use fetched URLs if available, otherwise fallback to message-derived URLs
  const allImageUrls = fetchedUrls.length > 0 ? fetchedUrls : messageImageUrls;

  const openLightbox = useCallback((src: string) => {
    setLightboxSrc(src);
  }, []);

  const closeLightbox = useCallback(() => {
    setLightboxSrc(null);
  }, []);

  return {
    lightboxSrc,
    allImageUrls,
    openLightbox,
    closeLightbox,
  };
}
