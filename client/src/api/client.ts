const BASE = '/api';

export async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${url}`, {
    ...init,
    signal: init?.signal,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed: ${res.status}`);
  }
  return res.json();
}

export interface ChatSummary {
  id: number;
  name: string;
  contact_name: string;
  my_name: string;
  message_count: number;
  media_count: number;
  first_message_at: string | null;
  last_message_at: string | null;
  created_at: string;
  zip_filename: string | null;
  last_message_preview: string | null;
  is_pinned: number;
  pinned_at: string | null;
}

export interface MessageRow {
  id: number;
  chat_id: number;
  sender: string | null;
  content: string;
  timestamp: string;
  is_from_me: number;
  media_id: number | null;
  is_system: number;
  has_edited_marker: number;
  sort_order: number;
  media_filename: string | null;
  media_type: string | null;
  mime_type: string | null;
  is_starred: number;
  starred_at: string | null;
}

export interface MessagesResponse {
  messages: MessageRow[];
  total: number;
  offset: number;
  limit: number;
  hasMore: boolean;
}

export interface StarMessageResponse {
  messageId: number;
  is_starred: number;
  starred_at: string | null;
}

export interface DateFilter {
  startDate?: string;
  endDate?: string;
}

export interface TimelineMonthBucket {
  month: string; // YYYY-MM
  count: number;
  first_timestamp: string;
  last_timestamp: string;
}

export interface TimelineYearBucket {
  year: string; // YYYY
  count: number;
  first_timestamp: string;
  last_timestamp: string;
}

export interface TimelineDayBucket {
  day: string; // YYYY-MM-DD
  count: number;
  first_timestamp: string;
  last_timestamp: string;
}

export interface TimelineResponse {
  months: TimelineMonthBucket[];
  years: TimelineYearBucket[];
  days: TimelineDayBucket[];
}

export function getChats() {
  return fetchJson<ChatSummary[]>('/chats');
}

export function getChat(id: number) {
  return fetchJson<ChatSummary>(`/chats/${id}`);
}

export function deleteChat(id: number) {
  return fetchJson<{ message: string }>(`/chats/${id}`, { method: 'DELETE' });
}

export function setChatMyName(chatId: number, myName: string) {
  return fetchJson<{ chatId: number; my_name: string }>(
    `/chats/${chatId}/my-name`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ myName }),
    },
  );
}

export function setChatPin(chatId: number, pinned: boolean) {
  return fetchJson<{ chatId: number; is_pinned: number; pinned_at: string | null }>(
    `/chats/${chatId}/pin`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pinned }),
    },
  );
}

export function getMessages(
  chatId: number,
  offset = 0,
  limit = 50,
  search = '',
  dateFilter?: DateFilter,
  signal?: AbortSignal,
) {
  const params = new URLSearchParams({
    offset: String(offset),
    limit: String(limit),
    ...(search ? { search } : {}),
    ...(dateFilter?.startDate ? { startDate: dateFilter.startDate } : {}),
    ...(dateFilter?.endDate ? { endDate: dateFilter.endDate } : {}),
  });
  return fetchJson<MessagesResponse>(`/chats/${chatId}/messages?${params}`, { signal });
}

export function getStarredMessages(chatId: number, offset = 0, limit = 100) {
  const params = new URLSearchParams({
    offset: String(offset),
    limit: String(limit),
  });
  return fetchJson<MessagesResponse>(`/chats/${chatId}/starred-messages?${params}`);
}

export function getChatTimeline(chatId: number) {
  return fetchJson<TimelineResponse>(`/chats/${chatId}/timeline`);
}

export function setMessageStar(chatId: number, messageId: number, starred: boolean) {
  return fetchJson<StarMessageResponse>(`/chats/${chatId}/messages/${messageId}/star`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ starred }),
  });
}

export interface MediaItem {
  id: number;
  original_filename: string;
  media_type: string;
  mime_type: string;
  file_size: number;
  message_id: number | null;
  message_sort_order: number | null;
}

export interface MediaResponse {
  media: MediaItem[];
  total: number;
  offset: number;
  limit: number;
  hasMore: boolean;
}

export function getChatMedia(chatId: number, type?: string, offset = 0, limit = 50) {
  const params = new URLSearchParams({
    offset: String(offset),
    limit: String(limit),
    ...(type ? { type } : {}),
  });
  return fetchJson<MediaResponse>(`/chats/${chatId}/media?${params}`);
}

export interface CheckUploadResult {
  exists: boolean;
  chatName: string;
  existingMessageCount: number;
  newMessageCount: number;
  uploadToken: string;
}

export function checkUpload(file: File, myName: string, onProgress?: (pct: number) => void): Promise<CheckUploadResult> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${BASE}/upload/check`);

    if (onProgress) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
      };
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(JSON.parse(xhr.responseText));
      } else {
        try {
          const err = JSON.parse(xhr.responseText);
          reject(new Error(err.error || 'Check failed'));
        } catch {
          reject(new Error('Check failed'));
        }
      }
    };

    xhr.onerror = () => reject(new Error('Network error'));

    const fd = new FormData();
    fd.append('file', file);
    fd.append('myName', myName);
    xhr.send(fd);
  });
}

export function confirmUpload(uploadToken: string, myName: string): Promise<{ chatId: number }> {
  return fetchJson('/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uploadToken, myName }),
  });
}

export function cancelUploadCheck(uploadToken: string): Promise<void> {
  return fetchJson(`/upload/check/${encodeURIComponent(uploadToken)}`, { method: 'DELETE' });
}

export function uploadZip(file: File, myName: string, onProgress?: (pct: number) => void): Promise<{ chatId: number }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${BASE}/upload`);

    if (onProgress) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
      };
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(JSON.parse(xhr.responseText));
      } else {
        try {
          const err = JSON.parse(xhr.responseText);
          reject(new Error(err.error || 'Upload failed'));
        } catch {
          reject(new Error('Upload failed'));
        }
      }
    };

    xhr.onerror = () => reject(new Error('Network error'));

    const fd = new FormData();
    fd.append('file', file);
    fd.append('myName', myName);
    xhr.send(fd);
  });
}

export function mediaUrl(chatId: number, filename: string) {
  return `${BASE}/media/${chatId}/${encodeURIComponent(filename)}`;
}
