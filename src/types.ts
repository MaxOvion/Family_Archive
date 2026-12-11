export interface Profile {
  id: string;
  full_name: string;
  birth_date: string;
  avatar_url: string;
  biography?: string;
  city?: string;
  last_seen?: string;
  public_id?: string;        // Короткий ID для поиска (напр. "ID-A3K7M9")
  family_owner_id?: string;  // ID того, кто создал семью (если пользователь приглашён)
}

export interface Person {
  id: number;
  user_id: string;
  full_name: string;
  birth_date: string;
  birth_place?: string;
  death_date?: string;
  avatar_url: string;
  biography?: string;
  parent_ids: number[];
  spouse_id?: number;
  city?: string;
  gender?: 'male' | 'female';
  photos: string[];
  pos_x: number;
  pos_y: number;
  is_me?: boolean;           // Флаг «Это я» (создаётся автоматически при регистрации)
  linked_user_id?: string;   // id аккаунта Supabase, привязанного к этой записи
}

export interface TimelineEvent {
  id: number;
  user_id: string;
  date: string;
  title: string;
  description: string;
  person_ids: number[];
  photo_url?: string;
}

export interface Post {
  id: number;
  user_id: string;
  author_name: string;
  avatar_url: string;
  caption: string;
  image_url?: string;
  likes: number;
  views: number;
  is_public: boolean;
  created_at: string;
}

export interface Photo {
  id: number;
  user_id: string;
  title: string;
  description: string;
  image_url: string;
  year: number;
  created_at: string;
}

export interface Message {
  id: number;
  sender_id: string;
  receiver_id: string;
  text: string;
  is_read: boolean;
  created_at: string;
}

export interface ChatUser {
  id: string;
  full_name: string;
  avatar_url: string;
  last_seen?: string;
  public_id?: string;        // Короткий ID для поиска
}

export type Page = 'tree' | 'timeline' | 'feed' | 'messages';