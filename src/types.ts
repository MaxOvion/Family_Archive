export interface PrivacySettings {
  hide_avatar?: boolean;
  hide_birth_date?: boolean;
  hide_biography?: boolean;
  hide_photos?: boolean;
  hide_posts?: boolean;
}

export interface Profile {
  id: string;
  full_name: string;
  birth_date: string;
  avatar_url: string;
  created_at?: string;
  biography?: string;
  city?: string;
  last_seen?: string;
  public_id?: string;        // Короткий ID для поиска (напр. "ID-A3K7M9")
  family_owner_id?: string;  // ID того, кто создал семью (если пользователь приглашён)
  active_family_id?: string | null;
  privacy?: PrivacySettings;
}

export interface Person {
  id: number;
  // Owner ID is the family album, not the person represented by this card.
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
  media?: PersonMedia[];
  pos_x: number;
  pos_y: number;
  is_me?: boolean;
  linked_user_id?: string;
  privacy?: PrivacySettings;
}

export interface PersonMedia {
  url: string;
  type: 'image' | 'video';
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

export type FriendshipStatus = 'none' | 'pending_outgoing' | 'pending_incoming' | 'friends';

export interface Friendship {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: 'pending' | 'accepted' | 'declined' | 'blocked';
  created_at: string;
  updated_at: string;
}

export interface FamilyMembership {
  family_id: string;
  name: string;
  role: 'owner' | 'member';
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
  message_type?: 'text' | 'image' | 'file' | 'voice';
  attachment_path?: string | null;
  attachment_name?: string | null;
  attachment_type?: string | null;
  attachment_url?: string;
  reply_to_id?: number | null;
  forwarded_from_name?: string | null;
}

export interface MessageReaction {
  id: number;
  message_id: number;
  user_id: string;
  emoji: string;
  created_at: string;
}

export interface ChatUser {
  id: string;
  full_name: string;
  avatar_url: string;
  last_seen?: string;
  public_id?: string;        // Короткий ID для поиска
  friendship_status?: FriendshipStatus;
  last_message_at?: string;
  last_message?: string;
  unread_count?: number;
}

export type Page = 'tree' | 'timeline' | 'feed' | 'messages';