export interface Chat {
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
}

export interface Message {
  id: number;
  chat_id: number;
  sender: string | null;
  content: string;
  timestamp: string;
  is_from_me: number;
  media_id: number | null;
  is_system: number;
  has_edited_marker: number;
  is_starred: number;
  starred_at: string | null;
  sort_order: number;
}

export interface Media {
  id: number;
  chat_id: number;
  original_filename: string;
  media_type: string;
  mime_type: string;
  file_size: number | null;
  file_path: string;
}

export interface ParsedMessage {
  sender: string | null;
  content: string;
  timestamp: string;
  isFromMe: boolean;
  isSystem: boolean;
  hasEditedMarker: boolean;
  mediaFilename: string | null;
}
