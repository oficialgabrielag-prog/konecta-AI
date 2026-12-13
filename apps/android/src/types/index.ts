export interface KonectaProfile {
  user_id: string;
  username?: string | null;
  display_name?: string | null;
  avatar_url?: string | null;
  bio?: string | null;
  province?: string | null;
  municipality?: string | null;
  is_verified?: boolean | null;
}

export interface KonectaPost {
  id: string;
  user_id: string;
  content?: string | null;
  body?: string | null;
  image_url?: string | null;
  audio_url?: string | null;
  status?: string | null;
  created_at: string;
  likes_count?: number | null;
  comments_count?: number | null;
  profiles?: KonectaProfile | null;
}