import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { supabase } from './supabaseClient';
import { LEGAL_VERSION, consentItems } from './i18n/legal';
import { ageFromBirthdate } from './utils';
import type {
  Person, Post, Profile, TimelineEvent, Photo, Message, ChatUser,
  MessageReaction, Friendship, FriendshipStatus, FamilyMembership,
} from './types';

export interface ConsentRecord {
  id: string;
  accepted_at: string;
  version: string;
  user_id?: string;
  revoked_at?: string;
}

export interface FavoriteItem {
  id: string;
  user_id: string;
  type: 'contact' | 'message';
  target_user_id?: string;
  target_id?: number;
  other_user_id?: string;
  label?: string;
  created_at: string;
}

export interface MessageOptions {
  message_type?: Message['message_type'];
  attachment_path?: string;
  attachment_name?: string;
  attachment_type?: string;
  reply_to_id?: number;
  forwarded_from_name?: string;
}

const signMessageAttachment = async (message: Message): Promise<Message> => {
  if (!message.attachment_path) return message;
  const { data, error } = await supabase.storage.from('chat-media')
    .createSignedUrl(message.attachment_path, 60 * 60);
  if (error) return message;
  return { ...message, attachment_url: data.signedUrl };
};

const isPasswordRecoveryUrl = () => {
  const query = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  return query.get('reset-password') === '1' || hash.get('type') === 'recovery';
};

const clearPasswordRecoveryUrl = () => {
  const url = new URL(window.location.href);
  url.searchParams.delete('reset-password');
  url.hash = '';
  window.history.replaceState({}, '', `${url.pathname}${url.search}`);
};

const extensionForFile = (file: File) => {
  const fileExtension = file.name.includes('.') ? file.name.split('.').pop()?.toLowerCase() : '';
  const mimeExtension = file.type.split('/')[1]?.split('+')[0]?.toLowerCase();
  const extension = fileExtension && /^[a-z0-9]{1,8}$/.test(fileExtension) ? fileExtension : mimeExtension;
  return extension && /^[a-z0-9]{1,8}$/.test(extension) ? extension : 'bin';
};

interface AppState {
  currentUser: Profile | null;
  persons: Person[];
  events: TimelineEvent[];
  posts: Post[];
  photos: Photo[];
  onlineUsers: string[];
  loading: boolean;
  passwordRecoveryPending: boolean;
  familyMemberships: FamilyMembership[];
  activeFamilyId: string | null;
  setActiveFamily: (familyId: string) => Promise<void>;
  getFamilyMembers: (familyId?: string) => Promise<Profile[]>;
  addFriendToFamily: (friendId: string, familyId?: string) => Promise<void>;

  // Auth
  signUp: (
    email: string,
    password: string,
    profile: { full_name: string; birth_date: string; avatar_url: string },
    invitedBy?: string,
    consents?: Record<string, boolean>,
  ) => Promise<{ needsEmailConfirm: boolean }>;
  requestPasswordReset: (email: string) => Promise<void>;
  resendSignupConfirmation: (email: string) => Promise<void>;
  completePasswordRecovery: (newPassword: string) => Promise<void>;
  cancelPasswordRecovery: () => void;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;

  // Profile & tree
  updateProfile: (patch: Partial<Profile>) => Promise<void>;
  updatePerson: (id: number, patch: Partial<Person>) => Promise<void>;
  deletePerson: (id: number) => Promise<void>;
  addPerson: (person: Omit<Person, 'id' | 'user_id'>) => Promise<Person>;

  // Events, posts, photos
  addEvent: (event: Omit<TimelineEvent, 'id' | 'user_id'>) => Promise<void>;
  addPost: (post: { caption: string; image_url?: string; is_public: boolean }) => Promise<void>;
  addPhoto: (photo: Omit<Photo, 'id' | 'user_id' | 'created_at'>) => Promise<void>;
  deletePhoto: (id: number) => Promise<void>;
  uploadAvatar: (file: File) => Promise<string>;
  uploadPhoto: (file: File, folder?: string) => Promise<string>;

  // Messages
  sendMessage: (receiverId: string, text: string, options?: MessageOptions) => Promise<Message>;
  getMessages: (otherUserId: string) => Promise<Message[]>;
  clearChatForMe: (peerId: string) => Promise<void>;
  getAllUsers: () => Promise<ChatUser[]>;
  uploadChatAttachment: (file: File) => Promise<string>;
  getSignedChatAttachment: (path: string) => Promise<string>;
  deleteChatAttachment: (path: string) => Promise<void>;
  getMessageReactions: (messageIds: number[]) => Promise<MessageReaction[]>;
  toggleMessageReaction: (messageId: number, emoji: string) => Promise<MessageReaction | null>;
  markMessagesAsRead: (senderId: string) => Promise<void>;
  searchUserByPublicId: (publicId: string) => Promise<ChatUser | null>;
  updateMessage: (id: number, text: string) => Promise<void>;
  deleteMessage: (id: number) => Promise<void>;

  // Legal / consents
  recordConsents: (consents: Record<string, { version: string; date: string }>) => Promise<void>;
  revokeConsent: (consentId: string) => Promise<void>;
  getMyConsents: () => Promise<ConsentRecord[]>;
  exportMyData: () => Promise<Blob>;

  // Favorites
  getFavorites: () => Promise<FavoriteItem[]>;
  pinContact: (targetUserId: string) => Promise<void>;
  unpinContact: (targetUserId: string) => Promise<void>;
  pinMessage: (targetId: number, otherUserId: string, label?: string) => Promise<void>;
  unpinMessage: (targetId: number) => Promise<void>;

  // Friends
  sendFriendRequest: (targetUserId: string) => Promise<void>;
  acceptFriendRequest: (friendshipId: string) => Promise<void>;
  declineFriendRequest: (friendshipId: string) => Promise<void>;
  removeFriend: (friendId: string) => Promise<void>;
  getFriends: (profileId?: string) => Promise<Profile[]>;
  getFriendRequests: () => Promise<Friendship[]>;
  getFriendshipStatus: (targetUserId: string) => Promise<FriendshipStatus>;
  chatRequest: ChatUser | null;
  openChat: (user: ChatUser) => void;
  clearChatRequest: () => void;

  // Likes & comments
  toggleLike: (postId: number) => Promise<{ liked: boolean; likes: number }>;
  getCommentsCount: (postId: number) => Promise<number>;
}

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [persons, setPersons] = useState<Person[]>([]);
  const [events, setEvents] = useState<TimelineEvent[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [onlineUsers, setOnlineUsers] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [passwordRecoveryPending, setPasswordRecoveryPending] = useState(false);
  const passwordRecoveryPendingRef = useRef(false);
  const [familyMemberships, setFamilyMemberships] = useState<FamilyMembership[]>([]);
  const [activeFamilyId, setActiveFamilyId] = useState<string | null>(null);
  const [chatRequest, setChatRequest] = useState<ChatUser | null>(null);

  const openChat = useCallback((user: ChatUser) => setChatRequest(user), []);
  const clearChatRequest = useCallback(() => setChatRequest(null), []);

  const loadFamilyData = useCallback(async (familyId: string) => {
    const [personsResult, eventsResult, photosResult] = await Promise.all([
      supabase.from('persons').select('*').eq('user_id', familyId).order('birth_date', { ascending: true }),
      supabase.from('events').select('*').eq('user_id', familyId).order('date', { ascending: true }),
      supabase.from('photos').select('*').eq('user_id', familyId).order('year', { ascending: false }),
    ]);
    if (personsResult.error) throw personsResult.error;
    if (eventsResult.error) throw eventsResult.error;
    if (photosResult.error) throw photosResult.error;
    setPersons((personsResult.data as Person[]) ?? []);
    setEvents((eventsResult.data as TimelineEvent[]) ?? []);
    setPhotos((photosResult.data as Photo[]) ?? []);
  }, []);

  const loadUserData = useCallback(async (userId: string) => {
    const { data: profile, error: profileError } = await supabase.from('profiles')
      .select('*').eq('id', userId).maybeSingle();
    if (profileError) throw profileError;
    if (!profile) throw new Error('Profile not found');

    const { data: memberships, error: membershipsError } = await supabase.from('family_members')
      .select('family_id, role').eq('member_id', userId);
    if (membershipsError) throw membershipsError;
    const familyIds = Array.from(new Set((memberships ?? []).map((membership) => membership.family_id)));
    const ownerProfilesResult = familyIds.length
      ? await supabase.from('profiles').select('id, full_name').in('id', familyIds)
      : { data: [], error: null };
    if (ownerProfilesResult.error) throw ownerProfilesResult.error;

    const ownerNames = new Map((ownerProfilesResult.data ?? []).map((owner) => [owner.id, owner.full_name]));
    const loadedFamilies: FamilyMembership[] = (memberships ?? []).map((membership) => ({
      family_id: membership.family_id,
      name: ownerNames.get(membership.family_id) || 'Family',
      role: membership.role,
    }));
    const preferredFamilyId = profile.active_family_id || profile.family_owner_id || userId;
    const nextActiveFamilyId = loadedFamilies.some((family) => family.family_id === preferredFamilyId)
      ? preferredFamilyId
      : loadedFamilies.find((family) => family.role === 'owner')?.family_id ?? loadedFamilies[0]?.family_id ?? userId;

    setFamilyMemberships(loadedFamilies);
    setActiveFamilyId(nextActiveFamilyId);
    setCurrentUser({ ...(profile as Profile), active_family_id: nextActiveFamilyId });
    await loadFamilyData(nextActiveFamilyId);

    const { data: postsData, error: postsError } = await supabase.from('posts')
      .select('*').order('created_at', { ascending: false });
    if (postsError) throw postsError;
    setPosts((postsData as Post[]) ?? []);
  }, [loadFamilyData]);

  useEffect(() => {
    const initSession = async () => {
      try {
        if (isPasswordRecoveryUrl()) {
          passwordRecoveryPendingRef.current = true;
          setPasswordRecoveryPending(true);
        }
        const { data: { session }, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (session?.user && !passwordRecoveryPendingRef.current) {
          await new Promise((resolve) => setTimeout(resolve, 100));
          await loadUserData(session.user.id);
        }
      } catch (error: unknown) {
        console.error('Failed to load account and family data:', error);
      } finally {
        setLoading(false);
      }
    };
    initSession();

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        passwordRecoveryPendingRef.current = false;
        setPasswordRecoveryPending(false);
        setCurrentUser(null);
        setPersons([]);
        setEvents([]);
        setPosts([]);
        setPhotos([]);
        setOnlineUsers([]);
        setFamilyMemberships([]);
        setActiveFamilyId(null);
        return;
      }

      if (event === 'PASSWORD_RECOVERY' || isPasswordRecoveryUrl()) {
        passwordRecoveryPendingRef.current = true;
        setPasswordRecoveryPending(true);
        setCurrentUser(null);
        return;
      }

      if (session?.user) {
        if (passwordRecoveryPendingRef.current) return;
        void loadUserData(session.user.id).catch((error: unknown) => {
          console.error('Failed to load account and family data:', error);
        });
      }
      else {
        passwordRecoveryPendingRef.current = false;
        setPasswordRecoveryPending(false);
        setCurrentUser(null);
        setPersons([]);
        setEvents([]);
        setPosts([]);
        setPhotos([]);
        setOnlineUsers([]);
        setFamilyMemberships([]);
        setActiveFamilyId(null);
      }
    });

    return () => listener.subscription.unsubscribe();
  }, [loadUserData]);

  useEffect(() => {
    if (!currentUser?.id) return;
    const refreshFamilyOnFocus = () => {
      void loadUserData(currentUser.id).catch((error: unknown) => {
        console.error('Failed to refresh family data:', error);
      });
    };
    window.addEventListener('focus', refreshFamilyOnFocus);
    return () => window.removeEventListener('focus', refreshFamilyOnFocus);
  }, [currentUser?.id, loadUserData]);

  useEffect(() => {
    if (!currentUser) return;
    const channel = supabase.channel('online-users', { config: { presence: { key: currentUser.id } } });
    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState();
        const ids: string[] = [];
        Object.values(state).forEach((presences: any) => {
          presences.forEach((p: any) => { if (p.user_id) ids.push(p.user_id); });
        });
        setOnlineUsers(Array.from(new Set(ids)));
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') await channel.track({ user_id: currentUser.id });
      });
    return () => { supabase.removeChannel(channel); };
  }, [currentUser?.id]);

  useEffect(() => {
    if (!currentUser) return;
    const updateSeen = async () => {
      await supabase.from('profiles').update({ last_seen: new Date().toISOString() }).eq('id', currentUser.id);
    };
    updateSeen();
    const interval = setInterval(updateSeen, 30000);
    return () => clearInterval(interval);
  }, [currentUser?.id]);

  // ===================== AUTH =====================

  const signUp = async (
    email: string,
    password: string,
    profile: { full_name: string; birth_date: string; avatar_url: string },
    invitedBy?: string,
    consents?: Record<string, boolean>,
  ) => {
    const age = ageFromBirthdate(profile.birth_date);
    if (age === null) throw new Error('auth.birthInvalid');
    if (age < 16) throw new Error('auth.ageUnder16');
    if (consents?.pd_processing !== true) throw new Error('auth.needPdConsent');
    const missingConsent = consentItems.find((item) => !consents?.[item.id]);
    if (missingConsent) throw new Error('auth.needAllConsents');
    const consentIds = Object.entries(consents ?? {}).filter(([, v]) => v).map(([k]) => k);
    const consentAt = new Date().toISOString();

    const { data: authData, error: authError } = await supabase.auth.signUp({
      email, password,
      options: {
        data: {
          full_name: profile.full_name,
          birth_date: profile.birth_date,
          avatar_url: profile.avatar_url,
          invited_by: invitedBy || null,
          consent_ids: consentIds,
          consent_at: consentAt,
          consent_version: LEGAL_VERSION,
        },
      },
    });
    if (authError) throw authError;

    if (authData.session && consentIds.length) {
      await recordConsents(
        Object.fromEntries(consentIds.map((id) => [id, { version: LEGAL_VERSION, date: consentAt }])),
      );
    }

    return { needsEmailConfirm: !authData.session };
  };

  const requestPasswordReset = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}${window.location.pathname}?reset-password=1`,
    });
    if (error) throw error;
  };

  const resendSignupConfirmation = async (email: string) => {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim().toLowerCase(),
    });
    if (error) throw error;
  };

  const completePasswordRecovery = async (newPassword: string) => {
    const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
    if (updateError) throw updateError;

    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError) throw userError;
    if (!user) throw new Error('auth.notSignedIn');
    await loadUserData(user.id);
    passwordRecoveryPendingRef.current = false;
    setPasswordRecoveryPending(false);
    clearPasswordRecoveryUrl();
  };

  const cancelPasswordRecovery = () => {
    passwordRecoveryPendingRef.current = false;
    setPasswordRecoveryPending(false);
    clearPasswordRecoveryUrl();
  };

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  };

  const signOut = async () => {
    if (currentUser) await supabase.from('profiles').update({ last_seen: new Date().toISOString() }).eq('id', currentUser.id);
    await supabase.auth.signOut();
  };

  const deleteAccount = async () => {
    const { error } = await supabase.rpc('delete_own_account');
    if (error) throw error;
    await supabase.auth.signOut();
  };

  // ===================== PROFILE & TREE =====================

  const updateProfile = async (patch: Partial<Profile>) => {
    if (!currentUser) return;
    const { error } = await supabase.from('profiles').update(patch).eq('id', currentUser.id);
    if (error) throw error;
    setCurrentUser({ ...currentUser, ...patch });
  };

  const setActiveFamily = useCallback(async (familyId: string): Promise<void> => {
    if (!currentUser?.id || !familyMemberships.some((family) => family.family_id === familyId)) {
      throw new Error('You are not a member of this family');
    }
    const { error } = await supabase.rpc('switch_active_family', { target_family: familyId });
    if (error) throw error;
    setActiveFamilyId(familyId);
    setCurrentUser((profile) => profile ? { ...profile, active_family_id: familyId } : profile);
    setPersons([]);
    setEvents([]);
    setPhotos([]);
    await loadFamilyData(familyId);
  }, [currentUser?.id, familyMemberships, loadFamilyData]);

  const updatePerson = async (id: number, patch: Partial<Person>) => {
    const payload = Object.fromEntries(
      Object.entries(patch).map(([k, v]) => [k, v === undefined ? null : v]),
    );
    const { error } = await supabase.from('persons').update(payload).eq('id', id);
    if (error) throw error;
    setPersons((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const deletePerson = async (id: number) => {
    const { error } = await supabase.from('persons').delete().eq('id', id);
    if (error) throw error;

    const orphans = persons.filter((p) => p.id !== id && (p.parent_ids?.includes(id) || p.spouse_id === id));
    await Promise.all(
      orphans.map((p) =>
        supabase.from('persons').update({
          parent_ids: (p.parent_ids ?? []).filter((x) => x !== id),
          spouse_id: p.spouse_id === id ? null : p.spouse_id,
        }).eq('id', p.id),
      ),
    );

    setPersons((prev) =>
      prev.filter((p) => p.id !== id).map((p) => ({
        ...p,
        parent_ids: (p.parent_ids ?? []).filter((x) => x !== id),
        spouse_id: p.spouse_id === id ? undefined : p.spouse_id,
      })),
    );
  };

  const addPerson = async (person: Omit<Person, 'id' | 'user_id'>): Promise<Person> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Не авторизован');
    const ownerId = activeFamilyId || currentUser?.active_family_id || user.id;
    const { data, error } = await supabase.from('persons').insert({ ...person, user_id: ownerId }).select().single();
    if (error) throw error;
    setPersons((prev) => [...prev, data as Person]);
    return data as Person;
  };

  // ===================== EVENTS, POSTS, PHOTOS =====================

  const addEvent = async (event: Omit<TimelineEvent, 'id' | 'user_id'>) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Не авторизован');
    const ownerId = activeFamilyId || currentUser?.active_family_id || user.id;
    const { data, error } = await supabase.from('events').insert({ ...event, user_id: ownerId }).select().single();
    if (error) throw error;
    setEvents((prev) => [...prev, data as TimelineEvent]);
  };

  const addPost = async (post: { caption: string; image_url?: string; is_public: boolean }) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Не авторизован');
    const { data, error } = await supabase.from('posts').insert({
      user_id: user.id, author_name: currentUser?.full_name ?? 'Без имени',
      avatar_url: currentUser?.avatar_url ?? '', caption: post.caption,
      image_url: post.image_url, is_public: post.is_public,
    }).select().single();
    if (error) throw error;
    setPosts((prev) => [data as Post, ...prev]);
  };

  const addPhoto = async (photo: Omit<Photo, 'id' | 'user_id' | 'created_at'>) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Не авторизован');
    const ownerId = activeFamilyId || currentUser?.active_family_id || user.id;
    const { data, error } = await supabase.from('photos').insert({ ...photo, user_id: ownerId }).select().single();
    if (error) throw error;
    setPhotos((prev) => [data as Photo, ...prev]);
  };

  const deletePhoto = async (id: number) => {
    const { error } = await supabase.from('photos').delete().eq('id', id);
    if (error) throw error;
    setPhotos((prev) => prev.filter((p) => p.id !== id));
  };

  const uploadAvatar = async (file: File): Promise<string> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Не авторизован');
    const fileName = `${user.id}/avatar-${Date.now()}.${extensionForFile(file)}`;
    const { error } = await supabase.storage.from('avatars').upload(fileName, file, { upsert: true, contentType: file.type || 'application/octet-stream' });
    if (error) throw error;
    const { data } = supabase.storage.from('avatars').getPublicUrl(fileName);
    return data.publicUrl;
  };

  const uploadPhoto = async (file: File, folder = 'photos'): Promise<string> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Не авторизован');
    const fileName = `${user.id}/${folder}/media-${Date.now()}.${extensionForFile(file)}`;
    const { error } = await supabase.storage.from('avatars').upload(fileName, file, { contentType: file.type || 'application/octet-stream' });
    if (error) throw error;
    const { data } = supabase.storage.from('avatars').getPublicUrl(fileName);
    return data.publicUrl;
  };

  // ===================== MESSAGES =====================

  const sendMessage = useCallback(async (
    receiverId: string,
    text: string,
    options: MessageOptions = {},
  ): Promise<Message> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Не авторизован');
    const { data, error } = await supabase.from('messages').insert({
      sender_id: user.id, receiver_id: receiverId, text: text.trim(),
      message_type: options.message_type ?? 'text',
      attachment_path: options.attachment_path ?? null,
      attachment_name: options.attachment_name ?? null,
      attachment_type: options.attachment_type ?? null,
      reply_to_id: options.reply_to_id ?? null,
      forwarded_from_name: options.forwarded_from_name ?? null,
    }).select('*').single();
    if (error) throw error;
    return signMessageAttachment(data as Message);
  }, []);

  const getMessages = useCallback(async (otherUserId: string): Promise<Message[]> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Не авторизован');
    const [messagesResult, clearResult] = await Promise.all([
      supabase.from('messages').select('*')
        .or(`and(sender_id.eq.${user.id},receiver_id.eq.${otherUserId}),and(sender_id.eq.${otherUserId},receiver_id.eq.${user.id})`)
        .order('created_at', { ascending: true }),
      supabase.from('chat_clears').select('cleared_through_id')
        .eq('user_id', user.id).eq('peer_id', otherUserId).maybeSingle(),
    ]);
    if (messagesResult.error) throw messagesResult.error;
    if (clearResult.error) throw clearResult.error;
    const cutoff = Number(clearResult.data?.cleared_through_id ?? 0);
    const visibleMessages = ((messagesResult.data as Message[]) ?? [])
      .filter((message) => message.id > cutoff);
    return Promise.all(visibleMessages.map(signMessageAttachment));
  }, []);

  const clearChatForMe = useCallback(async (peerId: string): Promise<void> => {
    const { error } = await supabase.rpc('clear_chat_for_me', { target_peer: peerId });
    if (error) throw error;
  }, []);

  const uploadChatAttachment = async (file: File): Promise<string> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('auth.notSignedIn');
    if (file.size > 25 * 1024 * 1024) throw new Error('chat.attachmentTooLarge');
    const path = `${user.id}/${crypto.randomUUID()}.${extensionForFile(file)}`;
    const { error } = await supabase.storage.from('chat-media').upload(path, file, {
      contentType: file.type || 'application/octet-stream',
    });
    if (error) throw error;
    return path;
  };

  const getSignedChatAttachment = useCallback(async (path: string): Promise<string> => {
    const { data, error } = await supabase.storage.from('chat-media').createSignedUrl(path, 60 * 60);
    if (error) throw error;
    return data.signedUrl;
  }, []);

  const deleteChatAttachment = async (path: string): Promise<void> => {
    const { error } = await supabase.storage.from('chat-media').remove([path]);
    if (error) throw error;
  };

  const getMessageReactions = useCallback(async (messageIds: number[]): Promise<MessageReaction[]> => {
    if (messageIds.length === 0) return [];
    const { data, error } = await supabase.from('message_reactions')
      .select('*').in('message_id', messageIds);
    if (error) throw error;
    return (data as MessageReaction[]) ?? [];
  }, []);

  const toggleMessageReaction = useCallback(async (
    messageId: number,
    emoji: string,
  ): Promise<MessageReaction | null> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('auth.notSignedIn');
    const { data: existing, error: readError } = await supabase.from('message_reactions')
      .select('*').eq('message_id', messageId).eq('user_id', user.id).eq('emoji', emoji).maybeSingle();
    if (readError) throw readError;
    if (existing) {
      const { error } = await supabase.from('message_reactions').delete()
        .eq('id', existing.id).eq('user_id', user.id);
      if (error) throw error;
      return null;
    }
    const { data, error } = await supabase.from('message_reactions')
      .insert({ message_id: messageId, user_id: user.id, emoji }).select('*').single();
    if (error) throw error;
    return data as MessageReaction;
  }, []);

  const getAllUsers = useCallback(async (): Promise<ChatUser[]> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];
    const familyId = activeFamilyId || currentUser?.active_family_id || user.id;
    const [familyResult, messageResult, favoritesResult, clearsResult] = await Promise.all([
      supabase.from('family_members').select('member_id')
        .eq('family_id', familyId).neq('member_id', user.id),
      supabase.from('messages').select('id, sender_id, receiver_id, created_at, text, is_read, message_type, attachment_name')
        .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`),
      supabase.from('favorites').select('target_user_id')
        .eq('user_id', user.id).eq('type', 'contact').not('target_user_id', 'is', null),
      supabase.from('chat_clears').select('peer_id, cleared_through_id')
        .eq('user_id', user.id),
    ]);
    if (familyResult.error) throw familyResult.error;
    if (messageResult.error) throw messageResult.error;
    if (favoritesResult.error) throw favoritesResult.error;
    if (clearsResult.error) throw clearsResult.error;

    const ids = new Set<string>();
    const lastMessageAt = new Map<string, string>();
    const lastMessageText = new Map<string, string>();
    const unreadCounts = new Map<string, number>();
    const clearedThroughByPeer = new Map((clearsResult.data ?? []).map((clear) => [
      clear.peer_id,
      Number(clear.cleared_through_id),
    ]));
    const peersWithVisibleMessages = new Set<string>();
    (messageResult.data ?? []).forEach((message) => {
      const peerId = message.sender_id === user.id ? message.receiver_id : message.sender_id;
      if (message.id > (clearedThroughByPeer.get(peerId) ?? 0)) {
        peersWithVisibleMessages.add(peerId);
      }
    });
    (familyResult.data ?? []).forEach((member) => {
      const wasCleared = clearedThroughByPeer.has(member.member_id);
      if (!wasCleared || peersWithVisibleMessages.has(member.member_id)) ids.add(member.member_id);
    });
    (messageResult.data ?? []).forEach((message) => {
      const peerId = message.sender_id === user.id ? message.receiver_id : message.sender_id;
      if (peerId !== user.id && message.id > (clearedThroughByPeer.get(peerId) ?? 0)) {
        ids.add(peerId);
        const previous = lastMessageAt.get(peerId);
        if (!previous || Date.parse(message.created_at) > Date.parse(previous)) {
          lastMessageAt.set(peerId, message.created_at);
          lastMessageText.set(
            peerId,
            message.text || (message.message_type === 'voice' ? '🎤' : message.attachment_name ? `📎 ${message.attachment_name}` : '📎'),
          );
        }
        if (message.receiver_id === user.id && !message.is_read) {
          unreadCounts.set(peerId, (unreadCounts.get(peerId) ?? 0) + 1);
        }
      }
    });
    (favoritesResult.data ?? []).forEach((favorite) => {
      if (favorite.target_user_id) ids.add(favorite.target_user_id);
    });
    ids.delete(user.id);
    if (!ids.size) return [];

    const { data, error } = await supabase.from('profiles')
      .select('id, full_name, avatar_url, last_seen, public_id')
      .in('id', Array.from(ids));
    if (error) throw error;
    return ((data as ChatUser[]) ?? [])
      .map((chatUser) => ({
        ...chatUser,
        last_message_at: lastMessageAt.get(chatUser.id),
        last_message: lastMessageText.get(chatUser.id),
        unread_count: unreadCounts.get(chatUser.id) ?? 0,
      }))
      .sort((a, b) => {
        if (a.last_message_at && b.last_message_at) {
          return Date.parse(b.last_message_at) - Date.parse(a.last_message_at);
        }
        if (a.last_message_at) return -1;
        if (b.last_message_at) return 1;
        return a.full_name.localeCompare(b.full_name);
      });
  }, [activeFamilyId, currentUser?.active_family_id, currentUser?.id]);

  const markMessagesAsRead = useCallback(async (senderId: string) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { error } = await supabase.from('messages').update({ is_read: true })
      .eq('receiver_id', user.id).eq('sender_id', senderId).eq('is_read', false);
    if (error) throw error;
  }, []);

  const searchUserByPublicId = async (publicId: string): Promise<ChatUser | null> => {
    const normalizedPublicId = publicId.trim().toUpperCase();
    if (!normalizedPublicId) return null;
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, avatar_url, last_seen, public_id')
      .eq('public_id', normalizedPublicId)
      .maybeSingle();
    if (error) throw error;
    return (data as ChatUser) || null;
  };

  const updateMessage = async (id: number, text: string) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('auth.notSignedIn');
    const { error } = await supabase.from('messages')
      .update({ text: text.trim() }).eq('id', id).eq('sender_id', user.id);
    if (error) throw error;
  };

  const deleteMessage = async (id: number) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('auth.notSignedIn');
    const { error } = await supabase.from('messages').delete().eq('id', id).eq('sender_id', user.id);
    if (error) throw error;
  };

  // ===================== CONSENTS =====================

  const recordConsents = async (consents: Record<string, { version: string; date: string }>) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('auth.notSignedIn');
    const rows = Object.entries(consents).map(([id, meta]) => ({
      user_id: user.id, consent_id: id, version: meta.version,
      lang: localStorage.getItem('fa.lang') || 'ru',
      accepted_at: meta.date,
      user_agent: navigator.userAgent.slice(0, 256),
    }));
    if (!rows.length) return;
    const { error } = await supabase.from('user_consents').insert(rows);
    if (error) throw error;
  };

  const revokeConsent = async (consentId: string) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { error } = await supabase.from('user_consents')
      .update({ revoked_at: new Date().toISOString() })
      .eq('user_id', user.id).eq('consent_id', consentId).is('revoked_at', null);
    if (error) throw error;
  };

  const getMyConsents = async (): Promise<ConsentRecord[]> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];
    const { data, error } = await supabase.from('user_consents')
      .select('consent_id, version, accepted_at, revoked_at')
      .eq('user_id', user.id).order('accepted_at', { ascending: true });
    if (error) return [];
    const rows = (data as Array<{ consent_id: string; version: string; accepted_at: string; revoked_at: string | null }> | null) ?? [];
    return rows.map((r) => ({
      id: r.consent_id, version: r.version,
      accepted_at: r.accepted_at, revoked_at: r.revoked_at ?? undefined,
    }));
  };

  const exportMyData = async (): Promise<Blob> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('auth.notSignedIn');
    const ownerId = activeFamilyId || currentUser?.active_family_id || user.id;

    const [profile, personsRes, eventsRes, photosRes, postsRes, messagesRes, consentsRes, chatClearsRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      supabase.from('persons').select('*').eq('user_id', ownerId),
      supabase.from('events').select('*').eq('user_id', ownerId),
      supabase.from('photos').select('*').eq('user_id', ownerId),
      supabase.from('posts').select('*').eq('user_id', user.id),
      supabase.from('messages').select('*').or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`),
      supabase.from('user_consents').select('*').eq('user_id', user.id),
      supabase.from('chat_clears').select('peer_id, cleared_through_id').eq('user_id', user.id),
    ]);
    if (chatClearsRes.error) throw chatClearsRes.error;

    const packet = {
      exported_at: new Date().toISOString(),
      format_version: 1,
      note: 'Машинночитаемая копия ваших данных (GDPR Art. 20 / 152-ФЗ ст. 18)',
      account: { id: user.id, email: user.email, profile: profile.data },
      persons: personsRes.data ?? [],
      events: eventsRes.data ?? [],
      photos: photosRes.data ?? [],
      posts: postsRes.data ?? [],
      messages: messagesRes.data ?? [],
      consents: consentsRes.data ?? [],
      chat_clears: chatClearsRes.data ?? [],
    };
    return new Blob([JSON.stringify(packet, null, 2)], { type: 'application/json' });
  };

  // ===================== FAVORITES =====================

  const getFavorites = useCallback(async (): Promise<FavoriteItem[]> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];
    const { data, error } = await supabase.from('favorites')
      .select('*').eq('user_id', user.id).order('created_at', { ascending: false });
    if (error) throw error;
    return (data as FavoriteItem[]) ?? [];
  }, []);

  const pinContact = async (targetUserId: string) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('auth.notSignedIn');
    if (targetUserId === user.id) throw new Error('favorites.cannotSaveSelf');
    const { error } = await supabase.from('favorites').upsert(
      { user_id: user.id, type: 'contact', target_user_id: targetUserId },
      { onConflict: 'user_id,type,target_user_id' },
    );
    if (error) throw error;
  };

  const unpinContact = async (targetUserId: string) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('auth.notSignedIn');
    const { error } = await supabase.from('favorites')
      .delete().eq('user_id', user.id).eq('type', 'contact').eq('target_user_id', targetUserId);
    if (error) throw error;
  };

  const pinMessage = async (targetId: number, otherUserId: string, label?: string) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('auth.notSignedIn');
    const { error } = await supabase.from('favorites').upsert(
      { user_id: user.id, type: 'message', target_id: targetId, other_user_id: otherUserId, label: label ?? null },
      { onConflict: 'user_id,type,target_id' },
    );
    if (error) throw error;
  };

  const unpinMessage = async (targetId: number) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { error } = await supabase.from('favorites')
      .delete().eq('user_id', user.id).eq('type', 'message').eq('target_id', targetId);
    if (error) throw error;
  };

  // ===================== FRIENDS =====================

  const sendFriendRequest = async (targetUserId: string) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('auth.notSignedIn');
    if (user.id === targetUserId) throw new Error('friends.self');
    const { error } = await supabase.from('friendships').insert({
      requester_id: user.id, addressee_id: targetUserId, status: 'pending',
    });
    if (error) throw error;
  };

  const acceptFriendRequest = async (friendshipId: string) => {
    const { error } = await supabase.from('friendships')
      .update({ status: 'accepted', updated_at: new Date().toISOString() }).eq('id', friendshipId);
    if (error) throw error;
  };

  const declineFriendRequest = async (friendshipId: string) => {
    const { error } = await supabase.from('friendships')
      .update({ status: 'declined', updated_at: new Date().toISOString() }).eq('id', friendshipId);
    if (error) throw error;
  };

  const removeFriend = async (friendId: string) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('auth.notSignedIn');
    const { error } = await supabase.from('friendships')
      .delete()
      .or(`and(requester_id.eq.${user.id},addressee_id.eq.${friendId}),and(requester_id.eq.${friendId},addressee_id.eq.${user.id})`);
    if (error) throw error;
  };

  const getFriends = useCallback(async (profileId?: string): Promise<Profile[]> => {
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError) throw authError;
    if (!user) throw new Error('auth.notSignedIn');
    const targetId = profileId ?? user.id;
    const { data: friendships, error } = await supabase.from('friendships')
      .select('requester_id, addressee_id').eq('status', 'accepted')
      .or(`requester_id.eq.${targetId},addressee_id.eq.${targetId}`);
    if (error) throw error;
    if (!friendships) return [];
    const ids = Array.from(new Set(friendships.map((f) =>
      f.requester_id === targetId ? f.addressee_id : f.requester_id,
    )));
    if (ids.length === 0) return [];
    const { data: profiles, error: profilesError } = await supabase.from('profiles')
      .select('*').in('id', ids).order('full_name', { ascending: true });
    if (profilesError) throw profilesError;
    return (profiles as Profile[]) ?? [];
  }, []);

  const getFamilyMembers = useCallback(async (familyId?: string): Promise<Profile[]> => {
    const targetFamilyId = familyId || activeFamilyId || currentUser?.active_family_id;
    if (!targetFamilyId) return [];
    const { data: memberships, error } = await supabase.from('family_members')
      .select('member_id').eq('family_id', targetFamilyId);
    if (error) throw error;
    const memberIds = (memberships ?? []).map((membership) => membership.member_id);
    if (!memberIds.length) return [];
    const { data: profiles, error: profilesError } = await supabase.from('profiles')
      .select('*').in('id', memberIds).order('full_name', { ascending: true });
    if (profilesError) throw profilesError;
    return (profiles as Profile[]) ?? [];
  }, [activeFamilyId, currentUser?.active_family_id]);

  const addFriendToFamily = useCallback(async (friendId: string, familyId?: string): Promise<void> => {
    const targetFamilyId = familyId || activeFamilyId || currentUser?.active_family_id;
    if (!targetFamilyId) throw new Error('No active family selected');
    const { error } = await supabase.rpc('add_friend_to_family', {
      target_family: targetFamilyId,
      target_member: friendId,
    });
    if (error) throw error;
  }, [activeFamilyId, currentUser?.active_family_id]);

  const getFriendRequests = async (): Promise<Friendship[]> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];
    const { data, error } = await supabase.from('friendships')
      .select('*').eq('addressee_id', user.id).eq('status', 'pending');
    if (error) return [];
    return (data as Friendship[]) ?? [];
  };

  const getFriendshipStatus = async (targetUserId: string): Promise<FriendshipStatus> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return 'none';
    const { data, error } = await supabase.from('friendships')
      .select('requester_id, addressee_id, status')
      .or(`and(requester_id.eq.${user.id},addressee_id.eq.${targetUserId}),and(requester_id.eq.${targetUserId},addressee_id.eq.${user.id})`)
      .maybeSingle();
    if (error) throw error;
    if (!data) return 'none';
    if (data.status === 'accepted') return 'friends';
    if (data.status === 'pending') {
      return data.requester_id === user.id ? 'pending_outgoing' : 'pending_incoming';
    }
    return 'none';
  };

  // ===================== LIKES =====================

  const toggleLike = async (postId: number): Promise<{ liked: boolean; likes: number }> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('auth.notSignedIn');

    const { data: existing, error: existingError } = await supabase.from('post_likes')
      .select('id').eq('post_id', postId).eq('user_id', user.id).maybeSingle();
    if (existingError) throw existingError;

    if (existing) {
      const { error } = await supabase.from('post_likes').delete().eq('id', existing.id);
      if (error) throw error;
    } else {
      const { error } = await supabase.from('post_likes').insert({ post_id: postId, user_id: user.id });
      if (error) throw error;
    }

    const { count, error: countError } = await supabase.from('post_likes')
      .select('*', { count: 'exact', head: true }).eq('post_id', postId);
    if (countError) throw countError;

    const likes = count ?? 0;
    return { liked: !existing, likes };
  };

  const getCommentsCount = async (postId: number): Promise<number> => {
    const { count } = await supabase.from('comments')
      .select('*', { count: 'exact', head: true }).eq('post_id', postId);
    return count ?? 0;
  };

  // ===================== VALUE =====================

  return (
    <Ctx.Provider value={{
      currentUser, persons, events, posts, photos, onlineUsers, loading, passwordRecoveryPending,
      familyMemberships, activeFamilyId, setActiveFamily, getFamilyMembers, addFriendToFamily,
      chatRequest, openChat, clearChatRequest,
      signUp, signIn, signOut, deleteAccount, requestPasswordReset, resendSignupConfirmation,
      completePasswordRecovery, cancelPasswordRecovery, updateProfile,
      updatePerson, deletePerson, addPerson,
      addEvent, addPost, addPhoto, deletePhoto, uploadAvatar, uploadPhoto,
      sendMessage, getMessages, clearChatForMe, getAllUsers, markMessagesAsRead, searchUserByPublicId,
      uploadChatAttachment, getSignedChatAttachment, deleteChatAttachment,
      getMessageReactions, toggleMessageReaction,
      updateMessage, deleteMessage,
      recordConsents, revokeConsent, getMyConsents, exportMyData,
      getFavorites, pinContact, unpinContact, pinMessage, unpinMessage,
      sendFriendRequest, acceptFriendRequest, declineFriendRequest, removeFriend,
      getFriends, getFriendRequests, getFriendshipStatus,
      toggleLike, getCommentsCount,
    }}>
      {children}
    </Ctx.Provider>
  );
}

export function useApp(): AppState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useApp должен использоваться внутри AppProvider');
  return ctx;
}