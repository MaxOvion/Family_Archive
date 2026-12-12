export interface PrivacySettings {
  hide_avatar?: boolean;
  hide_birth_date?: boolean;
  hide_biography?: boolean;
  hide_photos?: boolean;
}

export interface Profile {
  id: string;
  full_name: string;
  birth_date: string;
  avatar_url: string;
  biography?: string;
  city?: string;
  last_seen?: string;
  public_id?: string;
  family_owner_id?: string;
  privacy?: PrivacySettings;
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
  is_me?: boolean;
  linked_user_id?: string;
  privacy?: PrivacySettings; // <--- ДОБАВЛЕНО СЮДА, ЧТОБЫ TYPESCRIPT НЕ ПУТАЛ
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
  is_liked_by_me?: boolean;
  comments_count?: number;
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

export type FriendshipStatus = 'none' | 'pending_outgoing' | 'pending_incoming' | 'friends';

export interface ChatUser {
  id: string;
  full_name: string;
  avatar_url: string;
  last_seen?: string;
  public_id?: string;
  friendship_status?: FriendshipStatus;
}

export interface Friendship {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: 'pending' | 'accepted' | 'declined' | 'blocked';
  created_at: string;
  updated_at: string;
}

export type Page = 'tree' | 'timeline' | 'feed' | 'messages';